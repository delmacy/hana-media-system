import { randomUUID, timingSafeEqual } from "node:crypto";
import { parseHanaId } from "@hana/contracts";
import type { Pool } from "pg";

export type CreateAuthChallengeInput = {
  readonly id?: string;
  readonly accountId?: string | null;
  readonly purpose: string;
  /** Opaque reference; callers must not place a raw phone number or secret here. */
  readonly targetRef: string;
  /** A server-keyed digest for low-entropy codes, or a cryptographic digest for high-entropy tokens. */
  readonly secretDigest: Uint8Array;
  readonly expiresAt: Date;
};

export type ConsumeAuthChallengeInput = {
  readonly id: string;
  readonly purpose: string;
  readonly secretDigest: Uint8Array;
  /** Supplied by the caller so domain policy owns its clock and attempt limit. */
  readonly now?: Date;
  readonly maxAttempts: number;
};

function validateText(value: string, field: string): void {
  if (value.trim().length === 0 || value.length > 500) throw new TypeError(`${field} is required`);
}

function validateDigest(value: Uint8Array): Buffer {
  if (!(value instanceof Uint8Array) || value.byteLength === 0 || value.byteLength > 1024) throw new TypeError("Challenge digest is invalid");
  return Buffer.from(value);
}

export async function createAuthChallenge(pool: Pool, input: CreateAuthChallengeInput): Promise<string> {
  const id = input.id ?? randomUUID();
  parseHanaId(id);
  if (input.accountId) parseHanaId(input.accountId);
  validateText(input.purpose, "Challenge purpose");
  validateText(input.targetRef, "Challenge target reference");
  const digest = validateDigest(input.secretDigest);
  if (!(input.expiresAt instanceof Date) || !Number.isFinite(input.expiresAt.getTime())) throw new TypeError("Challenge expiry is invalid");
  await pool.query(
    "INSERT INTO identity.auth_challenges(id, account_id, purpose, target_ref, secret_digest, expires_at) VALUES ($1, $2, $3, $4, $5, $6)",
    [id, input.accountId ?? null, input.purpose, input.targetRef, digest, input.expiresAt],
  );
  return id;
}

/**
 * Consumes a matching challenge once. The lock serializes competing verification
 * attempts; incorrect proofs increment the persisted attempt count atomically.
 * Every rejection uses the same result so callers cannot distinguish account state.
 */
export async function consumeAuthChallenge(pool: Pool, input: ConsumeAuthChallengeInput): Promise<boolean> {
  parseHanaId(input.id);
  validateText(input.purpose, "Challenge purpose");
  const digest = validateDigest(input.secretDigest);
  const now = input.now ?? new Date();
  if (!(now instanceof Date) || !Number.isFinite(now.getTime())) throw new TypeError("Challenge verification time is invalid");
  if (!Number.isInteger(input.maxAttempts) || input.maxAttempts < 1) throw new TypeError("Challenge attempt limit is invalid");

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await client.query<{ purpose: string; secret_digest: Buffer; expires_at: Date; attempts: number; consumed_at: Date | null }>(
      "SELECT purpose, secret_digest, expires_at, attempts, consumed_at FROM identity.auth_challenges WHERE id = $1 FOR UPDATE",
      [input.id],
    );
    const challenge = result.rows[0];
    if (!challenge || challenge.purpose !== input.purpose || challenge.consumed_at || challenge.expires_at <= now || challenge.attempts >= input.maxAttempts) {
      await client.query("COMMIT");
      return false;
    }

    if (challenge.secret_digest.byteLength !== digest.byteLength || !timingSafeEqual(challenge.secret_digest, digest)) {
      await client.query("UPDATE identity.auth_challenges SET attempts = attempts + 1 WHERE id = $1", [input.id]);
      await client.query("COMMIT");
      return false;
    }

    const consumed = await client.query(
      "UPDATE identity.auth_challenges SET consumed_at = $2 WHERE id = $1 AND consumed_at IS NULL AND expires_at > $2 AND attempts < $3 RETURNING id",
      [input.id, now, input.maxAttempts],
    );
    await client.query("COMMIT");
    return consumed.rowCount === 1;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
