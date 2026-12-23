import { WhatsAppCloud } from "./whatsapp-cloud";
import { consumeTelegram,type TelegramProof } from "./telegram-login";
import { UnauthorizedException } from "@nestjs/common";
import { createHash, createHmac, randomBytes, randomInt, randomUUID, timingSafeEqual } from "node:crypto";
import type { Pool } from "pg";
import { parseHanaId } from "@hana/contracts";
import { SESSION_POLICY } from "@hana/database";
import { assertProviderAllowed, type ChannelProvider, type ProviderEnvironment } from "@hana/integrations";

export type LoginChannelIdentity = {
  readonly provider: string;
  readonly namespace: string;
  readonly subject: string;
  /** Resolve from verified server-side channel context or normalized login input; never copy an untrusted username/chat claim. */
  readonly recipient: string;
  readonly telegramLink?: TelegramProof;
  readonly register?: true;
  readonly emailProof?: "recover" | { readonly accountId: string; readonly sessionId: string };
  /** Stable opaque bucket from trusted server context; never a raw/client-controlled IP or unique request ID. */
  readonly requestContext: string;
};

export type LoginRateLimit = {
  /** requestContext is a stable opaque bucket from trusted server context, never a raw or client-controlled IP/request ID. */
  allow(input: { readonly flow: "request" | "verify"; readonly targetRef: string; readonly requestContext: string }): Promise<boolean>;
};

export type LoginChallengePolicy = {
  readonly serverKey: Uint8Array;
  readonly challengeTtlMs: number;
  /** Optional shorter lifetime for isolated tests; defaults to the approved consumer maximum. */
  readonly sessionTtlMs?: number;
  readonly maxAttempts: number;
  readonly codeDigits: number;
  readonly replacePrevious?: boolean;
  readonly previewRegistration?: boolean;
};

export type LoginChallengeAccepted = { readonly accepted: true; readonly challengeId: string };
export type LoginSession = { readonly sessionId: string; readonly accountId: string; readonly token: string; readonly expiresAt: Date };

type ChallengeRow = { account_id: string | null; purpose: string; target_ref: string; secret_digest: Buffer; expires_at: Date; attempts: number; consumed_at: Date | null };

function required(value: string, name: string): string {
  if (value.trim().length === 0 || value.length > 500) throw new TypeError(`${name} is required`);
  return value;
}

function instant(value: Date, name: string): void {
  if (!(value instanceof Date) || !Number.isFinite(value.getTime())) throw new TypeError(`${name} is invalid`);
}

function hmac(serverKey: Uint8Array, context: string, value: string): Buffer {
  return createHmac("sha256", serverKey).update(context).update("\0").update(value).digest();
}

function reference(serverKey: Uint8Array, identity: LoginChannelIdentity): string {
  const value = JSON.stringify([identity.provider, identity.namespace, identity.subject]);
  return hmac(serverKey, "hana:identity-target:v1", value).toString("hex");
}

function purposeOf(identity: LoginChannelIdentity) {
  if (identity.emailProof) return identity.emailProof === "recover" ? "email-recover" : "email-enroll";
  return identity.register ? "register" : identity.telegramLink ? "telegram-link" : "login";
}

function proofDigest(serverKey: Uint8Array, challengeId: string, code: string,identity:LoginChannelIdentity): Buffer {
  return hmac(serverKey, "hana:identity-challenge:v1", JSON.stringify([challengeId,code,identity.requestContext,identity.telegramLink?.digest.toString("hex")??purposeOf(identity),
    ...(typeof identity.emailProof==="object" ? [identity.emailProof.accountId,identity.emailProof.sessionId] : [])]));
}

function matchesDigest(stored: Buffer, provided: Buffer): boolean {
  return stored.byteLength === provided.byteLength && timingSafeEqual(stored, provided);
}

export function validPreviewEmail(value: unknown): value is string {
  return typeof value === "string" && value.length <= 254 &&
    /^[a-z0-9._%+-]{1,64}@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(value);
}

export class IdentityLoginService {
  private readonly serverKey: Buffer;

  constructor(
    private readonly pool: Pool,
    private readonly channel: ChannelProvider,
    private readonly channelName: string,
    environment: ProviderEnvironment,
    private readonly rateLimit: LoginRateLimit,
    private readonly policy: LoginChallengePolicy,
  ) {
    assertProviderAllowed(environment, channelName);
    if (policy.previewRegistration && (channelName !== "mock" || environment === "production" || process.env.APP_ENV === "production")) {
      throw new Error("Registration requires an isolated preview");
    }
    if (channelName !== "mock" && !(channelName==="whatsapp-cloud" && channel instanceof WhatsAppCloud)) throw new Error("Only the mock channel adapter or the official WhatsApp adapter may be used");
    if (!(policy.serverKey instanceof Uint8Array) || policy.serverKey.byteLength < 32) throw new TypeError("Identity server key must contain at least 32 bytes");
    if (!Number.isSafeInteger(policy.challengeTtlMs) || policy.challengeTtlMs <= 0) throw new TypeError("Challenge lifetime must be configured");
    if (policy.sessionTtlMs !== undefined && (!Number.isSafeInteger(policy.sessionTtlMs) || policy.sessionTtlMs <= 0)) throw new TypeError("Session lifetime must be configured");
    if (!Number.isSafeInteger(policy.maxAttempts) || policy.maxAttempts <= 0) throw new TypeError("Challenge attempt limit must be configured");
    if (!Number.isSafeInteger(policy.codeDigits) || policy.codeDigits < 6 || policy.codeDigits > 9) throw new TypeError("Challenge code length must be configured");
    this.serverKey = Buffer.from(policy.serverKey);
  }

  /**
   * The response shape is the same for unknown identities and denied sends.
   * The returned ID is deliberately not proof that a challenge was delivered.
   */
  async requestChallenge(identity: LoginChannelIdentity, now = new Date()): Promise<LoginChallengeAccepted> {
    this.validateIdentity(identity);
    instant(now, "Challenge request time");
    const targetRef = reference(this.serverKey, identity);
    if (!(await this.rateLimit.allow({ flow: "request", targetRef, requestContext: identity.requestContext }))) {
      return { accepted: true, challengeId: randomUUID() };
    }

    const linked = await this.pool.query<{ account_id: string }>(
      `SELECT e.account_id FROM identity.external_identities e
       JOIN identity.accounts a ON a.id = e.account_id
       WHERE e.provider = $1 AND e.provider_namespace = $2 AND e.subject = $3
         AND e.status = 'active' AND e.verified_at IS NOT NULL AND a.status = 'active'
       LIMIT 1`,
      [identity.provider, identity.namespace, identity.subject],
    );
    const challengeId = randomUUID();
    const code = randomInt(0, 10 ** this.policy.codeDigits).toString().padStart(this.policy.codeDigits, "0");
    const expiresAt = new Date(now.getTime() + this.policy.challengeTtlMs);
    const c=await this.pool.connect();
    const purpose=purposeOf(identity);
    try{
      await c.query("BEGIN");
      if(this.policy.replacePrevious){
        await c.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))",[targetRef]);
        await c.query("UPDATE identity.auth_challenges SET consumed_at=$2 WHERE target_ref=$1 AND purpose IN ('login','telegram-link','register','email-recover','email-enroll') AND consumed_at IS NULL",[targetRef,now]);
      }
      await c.query(
        `INSERT INTO identity.auth_challenges(id,account_id,purpose,target_ref,secret_digest,expires_at)
         VALUES($1,$2,$3,$4,$5,$6)`,
        [challengeId,linked.rows[0]?.account_id??null,purpose,targetRef,proofDigest(this.serverKey,challengeId,code,identity),expiresAt]);
      await c.query("COMMIT");
    }catch(err){await c.query("ROLLBACK");throw err;}finally{c.release();}
    let receipt:Buffer|null=null;
    try{
      const result=await this.channel.send(identity.recipient, `Código de acesso HANA: ${code}`);
      receipt=hmac(this.serverKey,"delivery",result.deliveryId);
    }catch{/* Failure is recorded without the provider response. */}
    await this.pool.query(`WITH receipt AS (
      INSERT INTO identity.challenge_delivery(challenge_id,state,provider_ref) VALUES($1,$2,$3)
      RETURNING challenge_id,state)
      UPDATE identity.auth_challenges SET consumed_at=$4 FROM receipt
      WHERE id=receipt.challenge_id AND receipt.state='failed' AND consumed_at IS NULL`,
      [challengeId,receipt?"accepted":"failed",receipt,now]);
    return {accepted:true,challengeId};
  }

  /** Consumes proof and creates the opaque server-side session in one SQL transaction. */
  async verifyChallenge(identity: LoginChannelIdentity & { readonly challengeId: string; readonly code: string }, now = new Date()): Promise<LoginSession | null> {
    this.validateIdentity(identity);
    parseHanaId(identity.challengeId);
    instant(now, "Challenge verification time");
    const targetRef = reference(this.serverKey, identity);
    if (!(await this.rateLimit.allow({ flow: "verify", targetRef, requestContext: identity.requestContext }))) return null;
    if (!/^[0-9]{6,9}$/.test(identity.code) || identity.code.length !== this.policy.codeDigits) return null;

    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      // Take locks in the same order as resend. Two valid proofs must never create two accounts.
      if (identity.register || identity.emailProof) {
        await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))", [targetRef]);
      }
      const result = await client.query<ChallengeRow>(
        `SELECT account_id,purpose,target_ref,secret_digest,expires_at,attempts,consumed_at
          FROM identity.auth_challenges WHERE id=$1 AND EXISTS(
            SELECT FROM identity.challenge_delivery d WHERE d.challenge_id=$1 AND d.state='accepted'
            AND NOT EXISTS(SELECT FROM identity.delivery_event ev WHERE ev.provider_ref=d.provider_ref AND ev.status='failed'))
          FOR UPDATE`,
        [identity.challengeId],
      );
      const challenge = result.rows[0];
      if (!challenge || challenge.purpose !== purposeOf(identity) || challenge.target_ref !== targetRef || challenge.consumed_at || challenge.expires_at <= now || challenge.attempts >= this.policy.maxAttempts) {
        await client.query("COMMIT");
        return null;
      }

      const digest = proofDigest(this.serverKey, identity.challengeId, identity.code,identity);
      if (!matchesDigest(challenge.secret_digest, digest)) {
        await client.query("UPDATE identity.auth_challenges SET attempts = attempts + 1 WHERE id = $1", [identity.challengeId]);
        await client.query("COMMIT");
        return null;
      }

      let accountId = challenge.account_id;
      if (identity.emailProof) {
        const proof = identity.emailProof;
        const owner = proof === "recover" ? accountId : proof.accountId;
        const eligible = await client.query(
          `SELECT a.id FROM identity.accounts a WHERE a.id=$1 AND a.status='active'
             AND NOT EXISTS (SELECT FROM operations.operators WHERE account_id=a.id)
             AND NOT EXISTS (SELECT FROM identity.catalog_editor WHERE account_id=a.id)
             AND NOT EXISTS (SELECT FROM identity.sessions WHERE account_id=a.id AND session_kind='admin')
           FOR UPDATE`, [owner]);
        if (!eligible.rowCount || (proof !== "recover" && accountId)) {
          await client.query("UPDATE identity.auth_challenges SET consumed_at=$2 WHERE id=$1", [identity.challengeId,now]);
          await client.query("COMMIT");
          return null;
        }
        if (proof !== "recover") {
          // Never replace a prior binding. A recent authenticated session and new email proof are both required.
          const bound = await client.query(
            `WITH recent AS (
              SELECT id FROM identity.sessions WHERE account_id=$1 AND id=$2 AND session_kind='consumer'
                AND revoked_at IS NULL AND expires_at>$3 AND created_at BETWEEN $3::timestamptz - interval '5 minutes' AND $3
              FOR UPDATE
            ) INSERT INTO identity.external_identities(account_id,provider,provider_namespace,subject,status,verified_at)
              SELECT $1,'email',$4,$5,'active',$3 FROM recent WHERE NOT EXISTS (
                SELECT FROM identity.external_identities WHERE provider='email'
                  AND (account_id=$1 OR (provider_namespace=$4 AND subject=$5))
              ) ON CONFLICT DO NOTHING`,
            [owner,proof.sessionId,now,identity.namespace,identity.subject]);
          if (!bound.rowCount) {
            await client.query("UPDATE identity.auth_challenges SET consumed_at=$2 WHERE id=$1",[identity.challengeId,now]);
            await client.query("COMMIT");
            return null;
          }
          accountId = owner;
          await client.query("UPDATE identity.auth_challenges SET account_id=$2 WHERE id=$1",[identity.challengeId,owner]);
        }
      }
      if (identity.register && !accountId) {
        // Retired, suspended and unverified bindings require separate recovery.
        const created = await client.query<{ id: string }>(
          `INSERT INTO identity.accounts(status, created_at, updated_at)
           SELECT 'active', $4, $4 WHERE NOT EXISTS (
             SELECT FROM identity.external_identities
             WHERE provider=$1 AND provider_namespace=$2 AND subject=$3
           ) RETURNING id`,
          [identity.provider, identity.namespace, identity.subject, now],
        );
        accountId = created.rows[0]?.id ?? null;
        if (accountId) {
          await client.query(
            `INSERT INTO identity.external_identities(account_id,provider,provider_namespace,subject,status,verified_at)
             VALUES ($1,$2,$3,$4,'active',$5)`,
            [accountId, identity.provider, identity.namespace, identity.subject, now],
          );
          await client.query("UPDATE identity.auth_challenges SET account_id=$2 WHERE id=$1", [identity.challengeId, accountId]);
        }
      } else if (identity.register) {
        accountId = null;
      }
      const linked = await client.query<{ account_id: string }>(
        `SELECT e.account_id FROM identity.external_identities e
         JOIN identity.accounts a ON a.id = e.account_id
         WHERE e.provider = $1 AND e.provider_namespace = $2 AND e.subject = $3
           AND e.status = 'active' AND e.verified_at IS NOT NULL AND a.status = 'active'
         FOR SHARE OF e, a`,
        [identity.provider, identity.namespace, identity.subject],
      );
      if (!linked.rows[0] || linked.rows[0].account_id !== accountId) {
        await client.query("UPDATE identity.auth_challenges SET consumed_at = $2 WHERE id = $1", [identity.challengeId, now]);
        await client.query("COMMIT");
        return null;
      }

      if (identity.emailProof) {
        const recovery = identity.emailProof === "recover";
        await client.query(
          `UPDATE identity.sessions SET revoked_at=$2 WHERE account_id=$1 AND session_kind='consumer'
             AND revoked_at IS NULL AND ($3::uuid IS NULL OR id=$3)`,
          [accountId,now,recovery ? null : identity.emailProof.sessionId]);
        await client.query(
          `UPDATE access.playback_session SET revoked_at=$2 WHERE revoked_at IS NULL AND consumer_session_id IN (
             SELECT id FROM identity.sessions WHERE account_id=$1 AND session_kind='consumer' AND revoked_at IS NOT NULL
           )`, [accountId,now]);
        if (recovery) await client.query(
          "UPDATE identity.auth_challenges SET consumed_at=$2 WHERE account_id=$1 AND consumed_at IS NULL", [accountId,now]);
        await client.query(
          "INSERT INTO operations.audit(actor,action,target,reason) VALUES($1,$2,$1,'verified-email-proof')",
          [accountId,purposeOf(identity)]);
      }
      if(identity.telegramLink){
        const proof=identity.telegramLink;
        await consumeTelegram(client,proof);
        await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))",["telegram:"+challenge.account_id]);
        const bound=await client.query(`INSERT INTO identity.external_identities(account_id,provider,provider_namespace,subject,status,verified_at)
          SELECT $1,'telegram',$2,$3,'active',clock_timestamp()
          WHERE NOT EXISTS(SELECT FROM identity.external_identities WHERE account_id=$1 AND provider='telegram' AND provider_namespace=$2 AND status='active')
          ON CONFLICT DO NOTHING`,[challenge.account_id,proof.namespace,proof.subject]);
        if(!bound.rowCount)throw new UnauthorizedException();
      }
      const sessionId = randomUUID();
      const token = randomBytes(32).toString("base64url");
      const tokenDigest = createHash("sha256").update(token).digest();
      const sessionTtlMs = this.policy.sessionTtlMs ?? SESSION_POLICY.consumerMaxMs;
      const expiresAt = new Date(now.getTime() + sessionTtlMs);
      instant(expiresAt, "Session expiry");
      if (sessionTtlMs > SESSION_POLICY.consumerMaxMs) throw new RangeError("Session lifetime exceeds consumer policy");
      await client.query(
        "INSERT INTO identity.sessions(id, account_id, token_digest, expires_at, created_at) VALUES ($1, $2, $3, $4, $5)",
        [sessionId, linked.rows[0].account_id, tokenDigest, expiresAt, now],
      );
      await client.query("UPDATE identity.auth_challenges SET consumed_at = $2 WHERE id = $1", [identity.challengeId, now]);
      await client.query("COMMIT");
      return { sessionId, accountId: linked.rows[0].account_id, token, expiresAt };
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }

  private validateIdentity(identity: LoginChannelIdentity): void {
    if (identity.provider === "email" || identity.emailProof) {
      if (!identity.emailProof || identity.provider !== "email" || this.channelName !== "mock" ||
          !this.policy.previewRegistration || identity.register || identity.telegramLink ||
          identity.subject !== identity.recipient || !validPreviewEmail(identity.subject)) {
        throw new TypeError("Email proof unavailable");
      }
    }
    if (identity.register && (!this.policy.previewRegistration || identity.telegramLink ||
        identity.provider !== "whatsapp" || identity.subject !== identity.recipient ||
        !/^\+[1-9]\d{7,14}$/.test(identity.subject))) {
      throw new TypeError("Registration unavailable");
    }
    required(identity.provider, "Identity provider");
    required(identity.namespace, "Identity namespace");
    required(identity.subject, "Identity subject");
    required(identity.recipient, "Identity recipient");
    required(identity.requestContext, "Request context");
  }
}
