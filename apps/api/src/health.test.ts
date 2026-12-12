import test from "node:test";
import assert from "node:assert/strict";
import { healthStatus } from "./health";

test("health response is stable", () => {
  assert.deepEqual(healthStatus(), { status: "ok" });
});
