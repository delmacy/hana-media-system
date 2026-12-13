import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { migratePostgres } from "@hana/database";
import { PostgresLoginRateLimit, type LoginRateLimitPolicy } from "./identity-rate-limit.js";

const serverKey = Buffer.alloc(32, 0x4b);
const generousPolicy: LoginRateLimitPolicy = {
  target: { limit: 100, windowMs: 60_000 },
  context: { limit: 100, windowMs: 60_000 },
  global: { limit: 100, windowMs: 60_000 },
};

test("Postgres login limiter requires explicit policies and fails closed when the store is unavailable", async () => {
  assert.throws(() => new PostgresLoginRateLimit({} as Pool, "test", serverKey, { ...generousPolicy, target: { limit: 0, windowMs: 60_000 } }), /threshold must be configured/);
  const unavailablePool = { connect: async () => { throw new Error("synthetic database outage"); } } as unknown as Pool;
  const limiter = new PostgresLoginRateLimit(unavailablePool, "test:unavailable", serverKey, generousPolicy);
  assert.equal(await limiter.allow({ flow: "request", targetRef: "target", requestContext: "context" }), false);
});

test("Postgres login limiter enforces target, trusted context, global and flow-specific buckets without raw keys", { skip: !process.env.DATABASE_URL }, async (t) => {
  await migratePostgres(process.env.DATABASE_URL!);
  const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 16 });
  const namespace = `test:${randomUUID()}`;
  const policy: LoginRateLimitPolicy = {
    target: { limit: 100, windowMs: 60_000 },
    context: { limit: 100, windowMs: 60_000 },
    global: { limit: 3, windowMs: 60_000 },
  };
  try {
    const globalLimiter = new PostgresLoginRateLimit(pool, `${namespace}:global`, serverKey, policy);
    for (let index = 0; index < 3; index++) {
      assert.equal(await globalLimiter.allow({ flow: "request", targetRef: `target-${index}`, requestContext: `context-${index}` }), true);
    }
    assert.equal(await globalLimiter.allow({ flow: "request", targetRef: "target-over-global", requestContext: "context-over-global" }), false);
    assert.equal(await globalLimiter.allow({ flow: "verify", targetRef: "verify-target", requestContext: "verify-context" }), true, "request and verify budgets use different buckets");

    const targetLimiter = new PostgresLoginRateLimit(pool, `${namespace}:target`, serverKey, {
      target: { limit: 2, windowMs: 60_000 }, context: generousPolicy.context, global: generousPolicy.global,
    });
    assert.equal(await targetLimiter.allow({ flow: "request", targetRef: "same-target", requestContext: "context-a" }), true);
    assert.equal(await targetLimiter.allow({ flow: "request", targetRef: "same-target", requestContext: "context-b" }), true);
    assert.equal(await targetLimiter.allow({ flow: "request", targetRef: "same-target", requestContext: "context-c" }), false);

    const contextLimiter = new PostgresLoginRateLimit(pool, `${namespace}:context`, serverKey, {
      target: generousPolicy.target, context: { limit: 2, windowMs: 60_000 }, global: generousPolicy.global,
    });
    assert.equal(await contextLimiter.allow({ flow: "request", targetRef: "target-a", requestContext: "same-context" }), true);
    assert.equal(await contextLimiter.allow({ flow: "request", targetRef: "target-b", requestContext: "same-context" }), true);
    assert.equal(await contextLimiter.allow({ flow: "request", targetRef: "target-c", requestContext: "same-context" }), false);

    const concurrentLimiter = new PostgresLoginRateLimit(pool, `${namespace}:concurrent`, serverKey, {
      target: { limit: 3, windowMs: 60_000 }, context: generousPolicy.context, global: generousPolicy.global,
    });
    const concurrent = await Promise.all(Array.from({ length: 12 }, () => concurrentLimiter.allow({ flow: "request", targetRef: "same", requestContext: "same" })));
    assert.equal(concurrent.filter(Boolean).length, 3, "concurrent callers cannot exceed the target bucket");

    const stored = await pool.query<{ key: string }>(
      "SELECT encode(key_digest, 'hex') AS key FROM identity.rate_limits WHERE scope = $1 LIMIT 1",
      [`${namespace}:global:request:target`],
    );
    assert.ok(stored.rows[0]?.key);
    assert.notEqual(stored.rows[0]?.key, "target-0");
    assert.equal(stored.rows[0]?.key.includes("target-0"), false, "persisted key is not a raw identifier");
    t.diagnostic("independent target/context/global dimensions, flow separation, concurrent limits, keyed digest persistence, and fail-closed store behavior exercised");
  } finally {
    await pool.query("DELETE FROM identity.rate_limits WHERE scope LIKE $1", [`${namespace}:%`]);
    await pool.end();
  }
});
