import test from "node:test";
import assert from "node:assert/strict";
import { isSinglePassEligible, type SinglePassContract } from "./entitlement-single.js";

const contract: SinglePassContract = {
  accountId: "account-a",
  offerVersionId: "offer-v1",
  offerVersionCandidates: ["offer-v1"],
  billingPeriod: "single-pass",
  universeId: "doramas",
  eligibleUniverseIds: ["doramas"],
  period: {
    startsAt: "2026-01-31T15:42:17.321Z",
    endsAt: "2026-02-28T15:42:17.321Z",
  },
};

const eligible = (overrides: Partial<Parameters<typeof isSinglePassEligible>[0]> = {}) =>
  isSinglePassEligible({
    accountId: "account-a",
    universeId: "doramas",
    at: "2026-02-28T15:42:17.320Z",
    contract,
    ...overrides,
  });

test("accepts the period start and the last millisecond before the exclusive end", () => {
  assert.equal(eligible({ at: contract.period.startsAt }), true);
  assert.equal(eligible({ at: "2026-02-28T15:42:17.320Z" }), true);
});

test("denies a different account or universe", () => {
  assert.equal(eligible({ accountId: "account-b" }), false);
  assert.equal(eligible({ universeId: "music" }), false);
});

test("denies an ambiguous or mismatched contracted offer", () => {
  assert.equal(eligible({ contract: { ...contract, offerVersionCandidates: ["offer-v1", "offer-v2"] } }), false);
  assert.equal(eligible({ contract: { ...contract, offerVersionCandidates: ["offer-v2"] } }), false);
  assert.equal(eligible({ contract: { ...contract, billingPeriod: "monthly-renewal" } }), false);
});

test("denies a contract that includes another universe or does not match its universe", () => {
  assert.equal(eligible({ contract: { ...contract, eligibleUniverseIds: ["doramas", "music"] } }), false);
  assert.equal(eligible({ contract: { ...contract, eligibleUniverseIds: ["music"] } }), false);
});

test("denies instants before the start, at the exclusive end, and after the period", () => {
  assert.equal(eligible({ at: "2026-01-31T15:42:17.320Z" }), false);
  assert.equal(eligible({ at: contract.period.endsAt }), false);
  assert.equal(eligible({ at: "2026-03-01T00:00:00.000Z" }), false);
});
