import test from "node:test";
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { Pool } from "pg";
import { migratePostgres } from "./health.js";
import { consumeRateLimits, type RateLimitRule } from "./identity-rate-limits.js";

test("PostgreSQL rate limit windows enforce configured rules atomically under concurrency", { skip: !process.env.DATABASE_URL }, async (t) => {
  await migratePostgres(process.env.DATABASE_URL!);
  const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 12 });
  const testScope = `test:${randomUUID()}`;
  const targetDigest = createHash("sha256").update(randomUUID()).digest();
  const contextDigest = createHash("sha256").update(randomUUID()).digest();
  const concurrentDigest = createHash("sha256").update(randomUUID()).digest();
  const now = new Date();
  const rules: RateLimitRule[] = [
    { scope: `${testScope}:context`, keyDigest: contextDigest, limit: 3, windowMs: 1_000 },
    { scope: `${testScope}:target`, keyDigest: targetDigest, limit: 2, windowMs: 1_000 },
  ];
  try {
    assert.equal(await consumeRateLimits(pool, rules, now), true);
    assert.equal(await consumeRateLimits(pool, rules, now), true);
    assert.equal(await consumeRateLimits(pool, rules, now), false, "the narrower configured rule denies the third request");
    const counters = await pool.query("SELECT scope, hit_count FROM identity.rate_limits WHERE scope = ANY($1::text[])", [rules.map(({ scope }) => scope)]);
    assert.equal(Number(counters.rows.find((row) => row.scope === `${testScope}:target`)?.hit_count), 3);
    assert.equal(Number(counters.rows.find((row) => row.scope === `${testScope}:context`)?.hit_count), 3, "all configured dimensions are consumed in the same transaction");

    assert.equal(await consumeRateLimits(pool, rules, new Date(now.getTime() + 1_001)), true, "expired window is reset at the supplied instant");

    const concurrentRule: RateLimitRule = { scope: `${testScope}:concurrent`, keyDigest: concurrentDigest, limit: 3, windowMs: 10_000 };
    const concurrentResults = await Promise.all(Array.from({ length: 12 }, () => consumeRateLimits(pool, [concurrentRule], now)));
    assert.equal(concurrentResults.filter(Boolean).length, concurrentRule.limit, "concurrent consumers cannot exceed the configured threshold");
    await assert.rejects(consumeRateLimits(pool, [], now), /At least one rate limit rule/);
    await assert.rejects(consumeRateLimits(pool, [{ ...concurrentRule, limit: 0 }], now), /threshold must be configured/);
    t.diagnostic("multiple fixed-window rules, expiry reset, validation and concurrent threshold enforcement exercised against PostgreSQL");
  } finally {
    await pool.query("DELETE FROM identity.rate_limits WHERE scope LIKE $1", [`${testScope}:%`]);
    await pool.end();
  }
});
