import test from "node:test";
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { Pool } from "pg";
import { migratePostgres } from "./health.js";
import { createAuthSession, getActiveAuthSession, revokeAllAuthSessions, revokeAuthSession } from "./identity-sessions.js";

test("PostgreSQL sessions persist only digests, expire at lookup, and revoke within account scope", { skip: !process.env.DATABASE_URL }, async (t) => {
  await migratePostgres(process.env.DATABASE_URL!);
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const accountId = randomUUID();
  const otherAccountId = randomUUID();
  const activeDigest = createHash("sha256").update(randomUUID()).digest();
  const expiringDigest = createHash("sha256").update(randomUUID()).digest();
  try {
    await pool.query("INSERT INTO identity.accounts(id, status) VALUES ($1, 'active'), ($2, 'active')", [accountId, otherAccountId]);
    const deviceRow = await pool.query<{ device_id: string }>("INSERT INTO identity.devices(account_id, label, platform) VALUES ($1, 'synthetic browser', 'web') RETURNING device_id", [accountId]);
    const deviceId = deviceRow.rows[0].device_id;

    const activeId = await createAuthSession(pool, { accountId, deviceId, tokenDigest: activeDigest, expiresAt: new Date(Date.now() + 120_000) });
    assert.deepEqual(await getActiveAuthSession(pool, activeDigest), { id: activeId, accountId, deviceId });
    assert.equal(await getActiveAuthSession(pool, createHash("sha256").update("unknown").digest()), null);
    assert.equal(await revokeAuthSession(pool, otherAccountId, activeId), false, "another account cannot revoke this session by ID");
    assert.notEqual(await getActiveAuthSession(pool, activeDigest), null, "failed cross-account revocation has no effect");

    const expiringId = await createAuthSession(pool, { accountId, tokenDigest: expiringDigest, expiresAt: new Date(Date.now() + 60_000) });
    const later = new Date(Date.now() + 120_000);
    assert.equal(await getActiveAuthSession(pool, expiringDigest, later), null, "expiry is checked during lookup without waiting for cleanup jobs");

    assert.equal(await revokeAuthSession(pool, accountId, activeId), true);
    assert.equal(await getActiveAuthSession(pool, activeDigest), null, "revocation blocks new session lookup immediately");
    assert.equal(await revokeAuthSession(pool, accountId, activeId), false, "single-session revocation is idempotent");
    assert.equal(await revokeAllAuthSessions(pool, accountId), 1, "account-wide revocation affects only remaining sessions");
    assert.equal(await revokeAllAuthSessions(pool, accountId), 0, "repeating account-wide revocation changes nothing");
    assert.equal(await getActiveAuthSession(pool, expiringDigest), null);

    const sessionColumns = await pool.query<{ column_name: string }>("SELECT column_name FROM information_schema.columns WHERE table_schema = 'identity' AND table_name = 'sessions'");
    assert.equal(sessionColumns.rows.some(({ column_name }) => column_name === "token" || column_name === "session_token"), false);
    t.diagnostic("digest-only lookup, expiry, IDOR denial, immediate and idempotent individual/global revocation exercised against PostgreSQL");
  } finally {
    await pool.query("DELETE FROM identity.sessions WHERE account_id = ANY($1::uuid[])", [[accountId, otherAccountId]]);
    await pool.query("DELETE FROM identity.devices WHERE account_id = ANY($1::uuid[])", [[accountId, otherAccountId]]);
    await pool.query("DELETE FROM identity.accounts WHERE id = ANY($1::uuid[])", [[accountId, otherAccountId]]);
    await pool.end();
  }
});
