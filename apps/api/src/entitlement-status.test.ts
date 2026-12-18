import test from "node:test";
import assert from "node:assert/strict";
import type { DoramasEntitlementStatus, EntitlementEvidence } from "@hana/database";
import { evaluateDoramasEntitlementStatus } from "./entitlement-status.js";

const accountId = "00000000-0000-4000-8000-000000000001";
const universeId = "00000000-0000-4000-8000-000000000002";
const startsAt = new Date("2027-01-31T23:59:59.999Z");
const endsAt = new Date("2027-02-28T23:59:59.999Z");

const evidence: EntitlementEvidence = {
  subscriptionId: "00000000-0000-4000-8000-000000000003",
  subscriptionAccountId: accountId,
  subscriptionUniverseId: universeId,
  subscriptionState: "active",
  subscriptionStartsAt: startsAt,
  subscriptionEndsAt: endsAt,
  entitlementId: "00000000-0000-4000-8000-000000000004",
  entitlementAccountId: accountId,
  entitlementUniverseId: universeId,
  entitlementState: "active",
  entitlementStartsAt: startsAt,
  entitlementEndsAt: endsAt,
  linked: true,
};

function snapshot(overrides: Partial<DoramasEntitlementStatus> = {}): DoramasEntitlementStatus {
  return {
    status: "active",
    active: true,
    validUntil: endsAt,
    universeId,
    universeCandidates: 1,
    evidence: [evidence],
    ...overrides,
  };
}

function evaluate(at: string, status = snapshot()) {
  return evaluateDoramasEntitlementStatus(status, new Date(at));
}

test("uses inclusive UTC start and exclusive UTC end boundaries", () => {
  assert.deepEqual(evaluate("2027-01-31T23:59:59.998Z"), { active: false, validUntil: null });
  assert.deepEqual(evaluate(startsAt.toISOString()), { active: true, validUntil: endsAt.toISOString() });
  assert.deepEqual(evaluate("2027-02-28T23:59:59.998Z"), { active: true, validUntil: endsAt.toISOString() });
  assert.deepEqual(evaluate(endsAt.toISOString()), { active: false, validUntil: null });
  assert.deepEqual(evaluate("2027-03-01T00:00:00.000Z"), { active: false, validUntil: null });
});

test("retains the UTC instant through February without recalculating the month", () => {
  assert.deepEqual(evaluate("2027-02-01T00:00:00.000Z"), { active: true, validUntil: endsAt.toISOString() });
  assert.deepEqual(evaluate("2027-02-28T23:59:59.998Z"), { active: true, validUntil: endsAt.toISOString() });
});

test("revocation of either the subscription or entitlement denies the pass", () => {
  const revokedSubscription = { ...evidence, subscriptionState: "revoked" };
  const revokedEntitlement = { ...evidence, entitlementState: "revoked" };
  assert.deepEqual(evaluate("2027-02-01T00:00:00.000Z", snapshot({
    status: "inactive", active: false, evidence: [revokedSubscription],
  })), { active: false, validUntil: null });
  assert.deepEqual(evaluate("2027-02-01T00:00:00.000Z", snapshot({
    status: "inactive", active: false, evidence: [revokedEntitlement],
  })), { active: false, validUntil: null });
});

test("fails closed for ambiguous, inconsistent, contradictory or multiply eligible evidence", () => {
  assert.deepEqual(evaluate("2027-02-01T00:00:00.000Z", snapshot({
    status: "ambiguous" as DoramasEntitlementStatus["status"], active: false,
  })), { active: false, validUntil: null });
  assert.deepEqual(evaluate("2027-02-01T00:00:00.000Z", snapshot({
    status: "inconsistent" as DoramasEntitlementStatus["status"], active: false,
  })), { active: false, validUntil: null });
  assert.deepEqual(evaluate("2027-02-01T00:00:00.000Z", snapshot({
    evidence: [{ ...evidence, linked: false }],
  })), { active: false, validUntil: null });
  assert.deepEqual(evaluate("2027-02-01T00:00:00.000Z", snapshot({
    validUntil: new Date("2027-03-01T00:00:00.000Z"),
  })), { active: false, validUntil: null });
  assert.deepEqual(evaluate("2027-02-01T00:00:00.000Z", snapshot({
    evidence: [evidence, { ...evidence, entitlementId: "00000000-0000-4000-8000-000000000005" }],
  })), { active: false, validUntil: null });
});

test("fails closed for a missing Doramas universe, invalid clock or absent evidence", () => {
  assert.deepEqual(evaluate("2027-02-01T00:00:00.000Z", snapshot({ universeCandidates: 2 })), {
    active: false, validUntil: null,
  });
  assert.deepEqual(evaluate("2027-02-01T00:00:00.000Z", snapshot({ evidence: [] })), {
    active: false, validUntil: null,
  });
  assert.deepEqual(evaluateDoramasEntitlementStatus(snapshot(), new Date(Number.NaN)), {
    active: false, validUntil: null,
  });
});
