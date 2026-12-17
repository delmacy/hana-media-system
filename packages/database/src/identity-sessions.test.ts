import test from "node:test";
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { Pool } from "pg";
import { migratePostgres } from "./health.js";
import { SESSION_POLICY, createAuthSession, getActiveAuthSession, revokeAllAuthSessions, revokeAuthSession } from "./identity-sessions.js";

test("session lifetimes match the approved policy", () => {
  assert.equal(SESSION_POLICY.consumerIdleMs, 90 * 86_400_000);
  assert.equal(SESSION_POLICY.consumerMaxMs, 180 * 86_400_000);
  assert.equal(SESSION_POLICY.adminMaxMs, 8 * 3_600_000);
});

test("PostgreSQL enforces idle, absolute and admin limits at the exact millisecond", { skip: !process.env.DATABASE_URL }, async () => {
  await migratePostgres(process.env.DATABASE_URL!);
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const accountId = randomUUID();
  const start = new Date("2026-01-01T00:00:00Z").getTime();
  const day = 86_400_000;
  const hour = 3_600_000;
  const digest = () => createHash("sha256").update(randomUUID()).digest();
  const consumer = digest(), idle = digest(), admin = digest(), precise = digest(), beforeIdle = digest();
  const at = (offset: number) => new Date(start + offset);
  try {
    await pool.query("INSERT INTO identity.accounts(id, status) VALUES ($1, 'active')", [accountId]);
    for (const [token, kind] of [[consumer, "consumer"], [idle, "consumer"], [beforeIdle, "consumer"], [admin, "admin"]] as const) {
      await pool.query(
        "INSERT INTO identity.sessions(account_id, token_digest, session_kind, created_at, expires_at) VALUES ($1, $2, $3, $4, $5)",
        [accountId, token, kind, at(0), at(365 * day)],
      );
    }
    await pool.query(
      "INSERT INTO identity.sessions(account_id, token_digest, created_at, expires_at) VALUES ($1, $2, $3::timestamptz + interval '500 microseconds', $4)",
      [accountId, precise, at(0), at(day)],
    );
    assert.ok(await getActiveAuthSession(pool, precise, at(0)), "database microseconds do not reject a newly created session at JavaScript millisecond precision");
    assert.ok(await getActiveAuthSession(pool, consumer, at(89 * day)));
    assert.ok(await getActiveAuthSession(pool, consumer, at(178 * day)));
    assert.equal((await getActiveAuthSession(pool, consumer, at(180 * day - 1)))?.kind, "consumer");
    assert.equal(await getActiveAuthSession(pool, consumer, at(180 * day)), null);
    // A successful lookup renews last_seen_at. Probe the idle boundary with two independent sessions.
    assert.equal((await getActiveAuthSession(pool, beforeIdle, at(90 * day - 1)))?.kind, "consumer");
    assert.equal(await getActiveAuthSession(pool, idle, at(90 * day)), null);
    assert.equal((await getActiveAuthSession(pool, admin, at(7 * hour)))?.kind, "admin");
    assert.equal((await getActiveAuthSession(pool, admin, at(8 * hour - 1)))?.kind, "admin");
    assert.equal(await getActiveAuthSession(pool, admin, at(8 * hour)), null);
    await pool.query("UPDATE identity.accounts SET status = 'suspended' WHERE id = $1", [accountId]);
    assert.equal(await getActiveAuthSession(pool, consumer, at(179 * day)), null);
  } finally {
    await pool.query("DELETE FROM identity.sessions WHERE account_id = $1", [accountId]);
    await pool.query("DELETE FROM identity.accounts WHERE id = $1", [accountId]);
    await pool.end();
  }
});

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
    assert.deepEqual(await getActiveAuthSession(pool, activeDigest), { id: activeId, accountId, deviceId, kind: "consumer" });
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
