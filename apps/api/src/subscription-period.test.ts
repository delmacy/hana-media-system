import test from "node:test";
import assert from "node:assert/strict";
import { calculateSubscriptionPeriod, isSubscriptionPeriodActive } from "./subscription-period.js";

const ZONE = "America/Sao_Paulo";

test("uses the verified UTC confirmation instant and preserves the São Paulo wall clock", () => {
  const period = calculateSubscriptionPeriod("2026-01-31T15:42:17.321Z", ZONE);
  assert.deepEqual(period, {
    startsAt: "2026-01-31T15:42:17.321Z",
    endsAt: "2026-02-28T15:42:17.321Z",
  });
});

test("clamps January 31 to leap day in February", () => {
  assert.deepEqual(calculateSubscriptionPeriod("2024-01-31T15:42:17.321Z", ZONE), {
    startsAt: "2024-01-31T15:42:17.321Z",
    endsAt: "2024-02-29T15:42:17.321Z",
  });
});

test("advances December into January of the next year", () => {
  assert.deepEqual(calculateSubscriptionPeriod("2026-12-31T15:42:17.321Z", ZONE), {
    startsAt: "2026-12-31T15:42:17.321Z",
    endsAt: "2027-01-31T15:42:17.321Z",
  });
});

test("accepts the exact inclusive start and rejects instants at or after the exclusive end", () => {
  const period = calculateSubscriptionPeriod("2026-01-31T15:42:17.321Z", ZONE);
  assert.equal(isSubscriptionPeriodActive(period, "2026-01-31T15:42:17.321Z"), true);
  assert.equal(isSubscriptionPeriodActive(period, "2026-02-28T15:42:17.320Z"), true);
  assert.equal(isSubscriptionPeriodActive(period, "2026-02-28T15:42:17.321Z"), false);
  assert.equal(isSubscriptionPeriodActive(period, "2026-01-31T15:42:17.320Z"), false);
  assert.equal(isSubscriptionPeriodActive(period, "2026-03-01T00:00:00.000Z"), false);
});

test("requires a valid UTC confirmation and an explicit time zone", () => {
  assert.throws(() => calculateSubscriptionPeriod("2026-01-31T15:42:17.321+00:00", ZONE), /ending in Z/);
  assert.throws(() => calculateSubscriptionPeriod("2026-02-30T15:42:17Z", ZONE), /valid ISO UTC/);
  assert.throws(() => calculateSubscriptionPeriod("2026-01-31T15:42:17Z", ""), /explicit IANA/);
});

test("period calculation is deterministic for a fixed verified timestamp", () => {
  const confirmedAt = "2026-01-31T15:42:17.321Z";
  assert.deepEqual(calculateSubscriptionPeriod(confirmedAt, ZONE), calculateSubscriptionPeriod(confirmedAt, ZONE));
});
