import { randomUUID } from "node:crypto";
import { parseHanaId } from "@hana/contracts";
import type { Pool } from "pg";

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
    "SELECT id, account_id AS \"accountId\", device_id AS \"deviceId\" FROM identity.sessions WHERE token_digest = $1 AND revoked_at IS NULL AND expires_at > $2",
    [tokenDigest, now],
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
