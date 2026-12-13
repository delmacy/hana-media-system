import type { Pool } from "pg";

export type RateLimitRule = {
  readonly scope: string;
  /** Stable, server-keyed digest; raw IPs, contacts, and account identifiers do not belong here. */
  readonly keyDigest: Uint8Array;
  readonly limit: number;
  readonly windowMs: number;
};

function validateRule(rule: RateLimitRule): Buffer {
  if (rule.scope.trim().length === 0 || rule.scope.length > 120) throw new TypeError("Rate limit scope is invalid");
  if (!Number.isSafeInteger(rule.limit) || rule.limit < 1) throw new TypeError("Rate limit threshold must be configured");
  if (!Number.isSafeInteger(rule.windowMs) || rule.windowMs < 1) throw new TypeError("Rate limit window must be configured");
  if (!(rule.keyDigest instanceof Uint8Array) || rule.keyDigest.byteLength < 16 || rule.keyDigest.byteLength > 128) throw new TypeError("Rate limit key digest is invalid");
  return Buffer.from(rule.keyDigest);
}

/** Atomically consumes each configured window; policy thresholds are always supplied by the caller. */
export async function consumeRateLimits(pool: Pool, rules: readonly RateLimitRule[], now = new Date()): Promise<boolean> {
  if (rules.length === 0) throw new TypeError("At least one rate limit rule is required");
  if (!(now instanceof Date) || !Number.isFinite(now.getTime())) throw new TypeError("Rate limit instant is invalid");

  const prepared = rules.map((rule) => ({ rule, digest: validateRule(rule) }));
  const unique = new Set(prepared.map(({ rule, digest }) => `${rule.scope}\0${digest.toString("hex")}`));
  if (unique.size !== prepared.length) throw new TypeError("Rate limit rules must use unique scope/key pairs");
  prepared.sort((left, right) => left.rule.scope.localeCompare(right.rule.scope) || left.digest.toString("hex").localeCompare(right.digest.toString("hex")));

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    let allowed = true;
    for (const { rule, digest } of prepared) {
      const result = await client.query<{ allowed: boolean }>(
        `INSERT INTO identity.rate_limits(scope, key_digest, window_started_at, hit_count, updated_at)
         VALUES ($1, $2, $5, 1, $5)
         ON CONFLICT (scope, key_digest) DO UPDATE SET
           window_started_at = CASE
             WHEN identity.rate_limits.window_started_at + ($4::double precision * INTERVAL '1 millisecond') <= $5::timestamptz
             THEN EXCLUDED.window_started_at ELSE identity.rate_limits.window_started_at END,
           hit_count = CASE
             WHEN identity.rate_limits.window_started_at + ($4::double precision * INTERVAL '1 millisecond') <= $5::timestamptz
             THEN 1 ELSE identity.rate_limits.hit_count + 1 END,
           updated_at = EXCLUDED.updated_at
         RETURNING hit_count <= $3::bigint AS allowed`,
        [rule.scope, digest, rule.limit, rule.windowMs, now],
      );
      allowed = result.rows[0]?.allowed === true && allowed;
    }
    await client.query("COMMIT");
    return allowed;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
