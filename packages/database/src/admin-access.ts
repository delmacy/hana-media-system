import { parseHanaId } from "@hana/contracts";
import type { Pool } from "pg";
import { SESSION_POLICY } from "./identity-sessions.js";

/** Evaluate current grants on every request. No roles or permissions are assigned by default.
 * The session must have been issued after independently verified MFA by the identity boundary.
 */
export async function authorizeAdminAction(pool: Pool, tokenDigest: Uint8Array, permission: string, resourceId: string | null, now = new Date()): Promise<string | null> {
  if (!(tokenDigest instanceof Uint8Array) || tokenDigest.byteLength < 16 || tokenDigest.byteLength > 1024
    || !/^[a-z][a-z0-9._-]{0,119}$/.test(permission) || !(now instanceof Date) || !Number.isFinite(now.getTime()))
    throw new TypeError("Invalid administrative authorization request");
  if (resourceId !== null) parseHanaId(resourceId);
  const result = await pool.query(`SELECT s.account_id FROM identity.sessions s
    JOIN identity.accounts a ON a.id = s.account_id AND a.status = 'active'
    JOIN identity.admin_role_assignments g ON g.account_id = a.id AND g.revoked_at IS NULL
    JOIN identity.admin_role_permissions p ON p.role_id = g.role_id AND p.permission = $2
    WHERE s.token_digest = $1 AND s.session_kind = 'admin' AND s.revoked_at IS NULL
      AND s.expires_at > $3 AND s.created_at <= $3 AND s.created_at + $5::bigint * interval '1 millisecond' > $3
      AND s.admin_mfa_verified_at >= s.created_at AND s.admin_mfa_verified_at <= $3
      AND (g.resource_id IS NULL OR g.resource_id = $4::uuid) LIMIT 1`,
  [Buffer.from(tokenDigest), permission, now, resourceId, SESSION_POLICY.adminMaxMs]);
  return result.rows[0]?.account_id ?? null;
}
