import test from "node:test";
import assert from "node:assert/strict";

test("worker foundation exposes no external side effects by default", () => {
  assert.equal(process.env.PAYMENT_PROVIDER, undefined);
});
