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

function proofDigest(serverKey: Uint8Array, challengeId: string, code: string): Buffer {
  return hmac(serverKey, "hana:identity-challenge:v1", `${challengeId}\0${code}`);
}

function matchesDigest(stored: Buffer, provided: Buffer): boolean {
  return stored.byteLength === provided.byteLength && timingSafeEqual(stored, provided);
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
    if (channelName !== "mock") throw new Error("Only the mock channel adapter is enabled in this implementation slice");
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
    await this.pool.query(
      `INSERT INTO identity.auth_challenges(id, account_id, purpose, target_ref, secret_digest, expires_at)
       VALUES ($1, $2, 'login', $3, $4, $5)`,
      [challengeId, linked.rows[0]?.account_id ?? null, targetRef, proofDigest(this.serverKey, challengeId, code), expiresAt],
    );
    try {
      await this.channel.send(identity.recipient, `Código de acesso HANA: ${code}`);
    } catch {
      await this.pool.query("UPDATE identity.auth_challenges SET consumed_at = $2 WHERE id = $1 AND consumed_at IS NULL", [challengeId, now]);
    }
    return { accepted: true, challengeId };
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
      const result = await client.query<ChallengeRow>(
        "SELECT account_id, purpose, target_ref, secret_digest, expires_at, attempts, consumed_at FROM identity.auth_challenges WHERE id = $1 FOR UPDATE",
        [identity.challengeId],
      );
      const challenge = result.rows[0];
      if (!challenge || challenge.purpose !== "login" || challenge.target_ref !== targetRef || challenge.consumed_at || challenge.expires_at <= now || challenge.attempts >= this.policy.maxAttempts) {
        await client.query("COMMIT");
        return null;
      }

      const digest = proofDigest(this.serverKey, identity.challengeId, identity.code);
      if (!matchesDigest(challenge.secret_digest, digest)) {
        await client.query("UPDATE identity.auth_challenges SET attempts = attempts + 1 WHERE id = $1", [identity.challengeId]);
        await client.query("COMMIT");
        return null;
      }

      const linked = await client.query<{ account_id: string }>(
        `SELECT e.account_id FROM identity.external_identities e
         JOIN identity.accounts a ON a.id = e.account_id
         WHERE e.provider = $1 AND e.provider_namespace = $2 AND e.subject = $3
           AND e.status = 'active' AND e.verified_at IS NOT NULL AND a.status = 'active'
         FOR SHARE OF e, a`,
        [identity.provider, identity.namespace, identity.subject],
      );
      if (!linked.rows[0] || linked.rows[0].account_id !== challenge.account_id) {
        await client.query("UPDATE identity.auth_challenges SET consumed_at = $2 WHERE id = $1", [identity.challengeId, now]);
        await client.query("COMMIT");
        return null;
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
    required(identity.provider, "Identity provider");
    required(identity.namespace, "Identity namespace");
    required(identity.subject, "Identity subject");
    required(identity.recipient, "Identity recipient");
    required(identity.requestContext, "Request context");
  }
}
