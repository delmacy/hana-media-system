import test from "node:test";
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { Pool } from "pg";
import { migratePostgres } from "./health.js";
import { authorizeAdminAction } from "./admin-access.js";

test("admin authorization rejects malformed permissions before storage", async () => {
  await assert.rejects(authorizeAdminAction({} as Pool, Buffer.alloc(32), "*", null), /Invalid/);
});

test("PostgreSQL admin authorization requires current MFA session and scoped permission", { skip: !process.env.DATABASE_URL }, async () => {
  await migratePostgres(process.env.DATABASE_URL!);
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const account = randomUUID(), role = randomUUID(), resource = randomUUID();
  const digest = createHash("sha256").update(randomUUID()).digest();
  const consumer = createHash("sha256").update(randomUUID()).digest();
  try {
    await pool.query("INSERT INTO identity.accounts(id,status) VALUES ($1,'active')", [account]);
    await pool.query("INSERT INTO identity.admin_roles(id,role_key) VALUES ($1,$2)", [role, "test." + role]);
    await pool.query("INSERT INTO identity.admin_role_permissions(role_id,permission) VALUES ($1,'media.edit')", [role]);
    await pool.query("INSERT INTO identity.admin_role_assignments(account_id,role_id,resource_id) VALUES ($1,$2,$3)", [account, role, resource]);
    await pool.query(`INSERT INTO identity.sessions(account_id,token_digest,session_kind,created_at,expires_at)
      VALUES ($1,$2,'admin',now(),now()+interval '1 hour'),($1,$3,'consumer',now(),now()+interval '1 hour')`, [account, digest, consumer]);
    const now = new Date(Date.now() + 1000);
    assert.equal(await authorizeAdminAction(pool, digest, "media.edit", resource, now), null, "no MFA");
    await pool.query("UPDATE identity.sessions SET admin_mfa_verified_at = clock_timestamp() WHERE token_digest = $1", [digest]);
    assert.equal(await authorizeAdminAction(pool, digest, "media.edit", resource, now), account);
    assert.equal(await authorizeAdminAction(pool, digest, "media.edit", randomUUID(), now), null);
    assert.equal(await authorizeAdminAction(pool, digest, "media.edit", null, now), null);
    assert.equal(await authorizeAdminAction(pool, consumer, "media.edit", resource, now), null);
    assert.equal(await authorizeAdminAction(pool, digest, "offer.edit", resource, now), null);
    await pool.query("UPDATE identity.admin_role_assignments SET revoked_at = now() WHERE account_id = $1", [account]);
    assert.equal(await authorizeAdminAction(pool, digest, "media.edit", resource, now), null);
  } finally {
    await pool.query("DELETE FROM identity.sessions WHERE account_id = $1", [account]);
    await pool.query("DELETE FROM identity.admin_role_assignments WHERE account_id = $1", [account]);
    await pool.query("DELETE FROM identity.admin_role_permissions WHERE role_id = $1", [role]);
    await pool.query("DELETE FROM identity.admin_roles WHERE id = $1", [role]);
    await pool.query("DELETE FROM identity.accounts WHERE id = $1", [account]);
    await pool.end();
  }
});
