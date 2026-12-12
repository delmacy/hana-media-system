import test from "node:test";
import assert from "node:assert/strict";
import { loadRuntimeConfig } from "./env.js";

test("development defaults to deterministic mock adapters", () => {
  const config = loadRuntimeConfig({});
  assert.equal(config.environment, "development");
  assert.deepEqual(Object.values(config.providers), ["mock", "mock", "mock", "mock"]);
});

test("production rejects missing or mock providers", () => {
  assert.throws(() => loadRuntimeConfig({ APP_ENV: "production" }), /requires a non-mock/);
  assert.throws(() => loadRuntimeConfig({ APP_ENV: "production", PAYMENT_PROVIDER: "stripe" }), /requires a non-mock/);
  assert.doesNotThrow(() => loadRuntimeConfig({ APP_ENV: "production", PAYMENT_PROVIDER: "provider", MEDIA_PROVIDER: "provider", CHANNEL_PROVIDER: "provider", METADATA_PROVIDER: "provider" }));
});

test("unknown runtime environment fails closed", () => {
  assert.throws(() => loadRuntimeConfig({ APP_ENV: "prod-ish" }), /Unsupported APP_ENV/);
});
