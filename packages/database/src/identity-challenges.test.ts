import test from "node:test";
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { Pool } from "pg";
import { migratePostgres } from "./health.js";
import { consumeAuthChallenge, createAuthChallenge } from "./identity-challenges.js";

test("PostgreSQL auth challenges are purpose-bound, expiring, attempt-limited, and single-use under concurrency", { skip: !process.env.DATABASE_URL }, async (t) => {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const accountId = randomUUID();
  const challengeIds: string[] = [];
  const proof = createHash("sha256").update("synthetic-proof").digest();
  const wrongProof = createHash("sha256").update("wrong-proof").digest();
  await migratePostgres(process.env.DATABASE_URL!);
  try {
    await pool.query("INSERT INTO identity.accounts(id, status) VALUES ($1, 'active')", [accountId]);
    const makeChallenge = async (expiresAt = new Date(Date.now() + 60_000)) => {
      const id = await createAuthChallenge(pool, { accountId, purpose: "login", targetRef: "opaque-test-ref", secretDigest: proof, expiresAt });
      challengeIds.push(id);
      return id;
    };

    const concurrentId = await makeChallenge();
    const concurrentResults = await Promise.all([
      consumeAuthChallenge(pool, { id: concurrentId, purpose: "login", secretDigest: proof, maxAttempts: 3 }),
      consumeAuthChallenge(pool, { id: concurrentId, purpose: "login", secretDigest: proof, maxAttempts: 3 }),
    ]);
    assert.equal(concurrentResults.filter(Boolean).length, 1, "only one concurrent verifier may consume a challenge");
    assert.equal(await consumeAuthChallenge(pool, { id: concurrentId, purpose: "login", secretDigest: proof, maxAttempts: 3 }), false, "consumed challenge cannot be replayed");

    const purposeId = await makeChallenge();
    assert.equal(await consumeAuthChallenge(pool, { id: purposeId, purpose: "identity-link", secretDigest: proof, maxAttempts: 3 }), false);
    assert.equal(await consumeAuthChallenge(pool, { id: purposeId, purpose: "login", secretDigest: proof, maxAttempts: 3 }), true, "purpose mismatch does not consume a valid challenge");

    const attemptsId = await makeChallenge();
    assert.equal(await consumeAuthChallenge(pool, { id: attemptsId, purpose: "login", secretDigest: wrongProof, maxAttempts: 1 }), false);
    assert.equal(await consumeAuthChallenge(pool, { id: attemptsId, purpose: "login", secretDigest: proof, maxAttempts: 1 }), false, "incorrect proof exhausts the configured attempt budget");
    const attemptCount = await pool.query("SELECT attempts FROM identity.auth_challenges WHERE id = $1", [attemptsId]);
    assert.equal(attemptCount.rows[0].attempts, 1);

    const expiry = new Date(Date.now() + 30_000);
    const expiredId = await makeChallenge(expiry);
    assert.equal(await consumeAuthChallenge(pool, { id: expiredId, purpose: "login", secretDigest: proof, maxAttempts: 3, now: new Date(expiry.getTime() + 1) }), false);

    assert.equal(await consumeAuthChallenge(pool, { id: randomUUID(), purpose: "login", secretDigest: proof, maxAttempts: 3 }), false, "missing challenge has neutral rejection result");
    t.diagnostic("single-use concurrency, purpose binding, persisted attempt limit, expiry, and neutral missing-ID result exercised against PostgreSQL");
  } finally {
    await pool.query("DELETE FROM identity.auth_challenges WHERE id = ANY($1::uuid[])", [challengeIds]);
    await pool.query("DELETE FROM identity.accounts WHERE id = $1", [accountId]);
    await pool.end();
  }
});
