import { createHmac } from "node:crypto";
import type { Pool } from "pg";
import { consumeRateLimits, type RateLimitRule } from "@hana/database";
import type { LoginRateLimit } from "./identity-login.js";

export type LoginRateLimitDimension = { readonly limit: number; readonly windowMs: number };

export type LoginRateLimitPolicy = {
  readonly target: LoginRateLimitDimension;
  readonly context: LoginRateLimitDimension;
  readonly global: LoginRateLimitDimension;
};

function validateDimension(dimension: LoginRateLimitDimension, name: string): void {
  if (!Number.isSafeInteger(dimension.limit) || dimension.limit < 1) throw new TypeError(`${name} threshold must be configured`);
  if (!Number.isSafeInteger(dimension.windowMs) || dimension.windowMs < 1) throw new TypeError(`${name} window must be configured`);
}

export class PostgresLoginRateLimit implements LoginRateLimit {
  private readonly serverKey: Buffer;

  constructor(private readonly pool: Pool, private readonly scopeNamespace: string, serverKey: Uint8Array, private readonly policy: LoginRateLimitPolicy) {
    if (!/^[a-z0-9][a-z0-9:-]{0,119}$/.test(scopeNamespace)) throw new TypeError("Rate limit scope namespace is invalid");
    if (!(serverKey instanceof Uint8Array) || serverKey.byteLength < 32) throw new TypeError("Rate limit key must contain at least 32 bytes");
    validateDimension(policy.target, "Target rate limit");
    validateDimension(policy.context, "Context rate limit");
    validateDimension(policy.global, "Global rate limit");
    this.serverKey = Buffer.from(serverKey);
  }

  async allow(input: Parameters<LoginRateLimit["allow"]>[0]): Promise<boolean> {
    const prefix = `${this.scopeNamespace}:${input.flow}`;
    const digest = (dimension: string, value: string) => createHmac("sha256", this.serverKey)
      .update(`hana:login-rate-limit:${prefix}:${dimension}:v1\0`)
      .update(value)
      .digest();
    const globalRuleKey = digest("global", "all-requests");
    const rules: RateLimitRule[] = [
      { scope: `${prefix}:target`, keyDigest: digest("target", input.targetRef), ...this.policy.target },
      { scope: `${prefix}:context`, keyDigest: digest("context", input.requestContext), ...this.policy.context },
      { scope: `${prefix}:global`, keyDigest: globalRuleKey, ...this.policy.global },
    ];
    try {
      return await consumeRateLimits(this.pool, rules);
    } catch {
      return false;
    }
  }
}
