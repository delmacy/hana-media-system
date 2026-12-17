import { randomUUID } from "node:crypto";
import { parseHanaId } from "@hana/contracts";
import type { Pool } from "pg";

export const SESSION_POLICY = {
  consumerIdleMs: 90 * 24 * 60 * 60_000,
  consumerMaxMs: 180 * 24 * 60 * 60_000,
  adminMaxMs: 8 * 60 * 60_000,
} as const;

export type CreateAuthSessionInput = {
  readonly id?: string;
  readonly accountId: string;
  readonly deviceId?: string | null;
  /** Store only a cryptographic digest of the opaque session token. */
  readonly tokenDigest: Uint8Array;
  /** Duration policy belongs to the identity service and is intentionally injected. */
  readonly expiresAt: Date;
};

export type AuthSessionReference = {
  readonly id: string;
  readonly accountId: string;
  readonly deviceId: string | null;
  readonly kind: "consumer" | "admin";
};

function digestBuffer(value: Uint8Array): Buffer {
  if (!(value instanceof Uint8Array) || value.byteLength === 0 || value.byteLength > 1024) throw new TypeError("Session digest is invalid");
  return Buffer.from(value);
}

function validInstant(value: Date, name: string): void {
  if (!(value instanceof Date) || !Number.isFinite(value.getTime())) throw new TypeError(`${name} is invalid`);
}

export async function createAuthSession(pool: Pool, input: CreateAuthSessionInput): Promise<string> {
  const id = input.id ?? randomUUID();
  parseHanaId(id);
  parseHanaId(input.accountId);
  if (input.deviceId) parseHanaId(input.deviceId);
  const tokenDigest = digestBuffer(input.tokenDigest);
  validInstant(input.expiresAt, "Session expiry");
  await pool.query(
    "INSERT INTO identity.sessions(id, account_id, device_id, token_digest, expires_at) VALUES ($1, $2, $3, $4, $5)",
    [id, input.accountId, input.deviceId ?? null, tokenDigest, input.expiresAt],
  );
  return id;
}

export async function getActiveAuthSession(pool: Pool, tokenDigestInput: Uint8Array, now = new Date()): Promise<AuthSessionReference | null> {
  const tokenDigest = digestBuffer(tokenDigestInput);
  validInstant(now, "Session lookup time");
  const result = await pool.query<AuthSessionReference>(
    `UPDATE identity.sessions s SET last_seen_at = GREATEST(COALESCE(s.last_seen_at, s.created_at), $2)
     FROM identity.accounts a
     WHERE s.token_digest = $1 AND a.id = s.account_id AND a.status = 'active'
       AND s.revoked_at IS NULL AND s.expires_at > $2 AND date_trunc('milliseconds', s.created_at) <= $2
       AND ((s.session_kind = 'consumer' AND s.created_at + $3::bigint * interval '1 millisecond' > $2
             AND COALESCE(s.last_seen_at, s.created_at) + $4::bigint * interval '1 millisecond' > $2)
         OR (s.session_kind = 'admin' AND s.created_at + $5::bigint * interval '1 millisecond' > $2))
     RETURNING s.id, s.account_id AS "accountId", s.device_id AS "deviceId", s.session_kind AS kind`,
    [tokenDigest, now, SESSION_POLICY.consumerMaxMs, SESSION_POLICY.consumerIdleMs, SESSION_POLICY.adminMaxMs],
  );
  return result.rows[0] ?? null;
}

export async function revokeAuthSession(pool: Pool, accountId: string, sessionId: string, revokedAt = new Date()): Promise<boolean> {
  parseHanaId(accountId);
  parseHanaId(sessionId);
  validInstant(revokedAt, "Session revocation time");
  const result = await pool.query(
    "UPDATE identity.sessions SET revoked_at = $3 WHERE id = $1 AND account_id = $2 AND revoked_at IS NULL RETURNING id",
    [sessionId, accountId, revokedAt],
  );
  return result.rowCount === 1;
}

export async function revokeAllAuthSessions(pool: Pool, accountId: string, revokedAt = new Date()): Promise<number> {
  parseHanaId(accountId);
  validInstant(revokedAt, "Session revocation time");
  const result = await pool.query(
    "UPDATE identity.sessions SET revoked_at = $2 WHERE account_id = $1 AND revoked_at IS NULL RETURNING id",
    [accountId, revokedAt],
  );
  return result.rowCount ?? 0;
}
