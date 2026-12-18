import { createHash } from "node:crypto";
import type { Pool } from "pg";
import { getActiveAuthSession } from "@hana/database";

/** Principal returned to API handlers after a valid consumer session lookup. */
export type ConsumerSessionPrincipal = {
  readonly sessionId: string;
  readonly accountId: string;
  readonly deviceId: string | null;
};

/**
 * Resolve an opaque consumer token to its server-owned principal.
 * The token is never persisted or returned; only its SHA-256 digest is queried.
 * Administrative sessions are identified before calling getActiveAuthSession,
 * whose successful lookup updates last_seen_at for either session kind.
 */
export async function resolveConsumerSession(
  pool: Pool,
  token: string,
  now = new Date(),
): Promise<ConsumerSessionPrincipal | null> {
  // Login issues 32 random bytes encoded as unpadded base64url (43 characters).
  // Re-encoding rejects malformed and non-canonical representations up front.
  if (typeof token !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
  const tokenBytes = Buffer.from(token, "base64url");
  if (tokenBytes.byteLength !== 32 || tokenBytes.toString("base64url") !== token) return null;

  const tokenDigest = createHash("sha256").update(token).digest();
  const kindResult = await pool.query<{ kind: string }>(
    "SELECT session_kind AS kind FROM identity.sessions WHERE token_digest = $1 LIMIT 1",
    [tokenDigest],
  );
  if (kindResult.rows[0]?.kind !== "consumer") return null;

  // Reuse the approved active-session policy and account-status check. Its
  // consumer predicate enforces both idle and absolute expiry at the boundary.
  const session = await getActiveAuthSession(pool, tokenDigest, now);
  if (!session || session.kind !== "consumer") return null;
  return { sessionId: session.id, accountId: session.accountId, deviceId: session.deviceId };
}
