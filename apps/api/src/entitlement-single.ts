import { isSubscriptionPeriodActive, type SubscriptionPeriod } from "./subscription-period.js";

/** Contract facts resolved before eligibility is evaluated. */
export type SinglePassContract = {
  readonly accountId: string;
  readonly offerVersionId: string;
  readonly offerVersionCandidates: readonly string[];
  readonly billingPeriod: string;
  readonly universeId: string;
  readonly eligibleUniverseIds: readonly string[];
  readonly period: SubscriptionPeriod;
};

export type SinglePassEligibilityInput = {
  readonly accountId: string;
  readonly universeId: string;
  readonly at: string;
  readonly contract: SinglePassContract;
};

/**
 * Checks commercial eligibility for the contracted Single Pass of Doramas.
 * This does not authenticate a caller, grant an entitlement, or authorize media.
 * The period is calculated upstream and uses an inclusive start/exclusive end.
 */
export function isSinglePassEligible(input: SinglePassEligibilityInput): boolean {
  const { contract } = input;
  if (input.accountId !== contract.accountId) return false;
  if (contract.billingPeriod !== "single-pass") return false;
  if (contract.offerVersionCandidates.length !== 1 ||
      contract.offerVersionCandidates[0] !== contract.offerVersionId) return false;
  if (input.universeId !== contract.universeId) return false;
  if (contract.eligibleUniverseIds.length !== 1 ||
      contract.eligibleUniverseIds[0] !== contract.universeId) return false;

  return isSubscriptionPeriodActive(contract.period, input.at);
}
