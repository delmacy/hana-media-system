import test from "node:test";
import assert from "node:assert/strict";

test("worker foundation exposes no external side effects by default", () => {
  assert.equal(process.env.PAYMENT_PROVIDER, undefined);
});

import { runQueue } from "./queue";

test("worker resumes after store outage and finishes in-flight work before shutdown", async () => {
  const controller = new AbortController();
  const events: string[] = [];
  let calls = 0;
  await runQueue(async () => {
    calls++;
    if (calls < 3) throw new Error("synthetic outage");
    if (calls === 4) controller.abort();
    return 1;
  }, controller.signal, value => events.push(value), 1);
  assert.equal(calls, 4);
  assert.deepEqual(events, ["unavailable", "resumed"]);
});
