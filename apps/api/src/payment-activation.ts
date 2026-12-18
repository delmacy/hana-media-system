import { applyVerifiedPayment, getCheckoutIntent, getPendingPayment } from "@hana/database";
import type { PaymentActivationContract } from "@hana/database";
import type { Pool } from "pg";
import { assertTestPaymentsAllowed, type TestPrincipal } from "./checkout-intent.js";
import { isSinglePassEligible } from "./entitlement-single.js";
import { calculateSubscriptionPeriod } from "./subscription-period.js";

const TEST_PROVIDER = "mock";
const TEST_CONTEXT = "ci:hana-s003-s3-03";

/** PostgreSQL returns timestamptz at microsecond precision; the approved rule is millisecond based. */
function millisecondUtc(value: string | null): string | null {
  if (value === null) return null;
  const match = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})\.(\d{3})(\d{3})Z$/.exec(value);
  if (!match || match[3] !== "000") return null;
  const normalized = `${match[1]}.${match[2]}Z`;
  const parsed = new Date(normalized);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString() === normalized ? normalized : null;
}

/** Pure, synchronous API rule passed into the database transaction contract. */
function validateActivationContract(
  contract: Readonly<PaymentActivationContract>,
  expected: { accountId: string; orderKey: string; offerVersionId: string; amountMinor: string; currency: string },
): boolean {
  const confirmedAt = millisecondUtc(contract.confirmedAt);
  const eventConfirmedAt = millisecondUtc(contract.eventConfirmedAt);
  const periodStartsAt = millisecondUtc(contract.periodStartsAt);
  const periodEndsAt = millisecondUtc(contract.periodEndsAt);
  if (!confirmedAt || !eventConfirmedAt || !periodStartsAt || !periodEndsAt || !contract.universeId) {
    throw new Error("Payment evidence is legacy or has no complete verified contract");
  }
  if (contract.accountId !== expected.accountId || contract.orderKey !== expected.orderKey ||
      contract.offerVersionId !== expected.offerVersionId || contract.orderAmountMinor !== expected.amountMinor ||
      contract.orderCurrency !== expected.currency || contract.accountStatus !== "active" ||
      contract.orderStatus !== "pending" || contract.eventState !== "pending" ||
      !contract.orderKey.startsWith("synthetic-order-") || contract.orderProvider !== TEST_PROVIDER ||
      contract.orderContext !== TEST_CONTEXT || contract.eventProvider !== TEST_PROVIDER ||
      contract.eventContext !== TEST_CONTEXT || contract.orderAmountMinor !== "990" || contract.amountMinor !== "990" ||
      contract.orderAmountMinor !== contract.amountMinor || contract.orderCurrency !== "BRL" ||
      contract.currency !== "BRL" || contract.orderCurrency !== contract.currency || contract.offerState !== "test" ||
      contract.universeCode !== "doramas" || confirmedAt !== eventConfirmedAt || periodStartsAt !== confirmedAt) {
    throw new Error("Durable payment contract is no longer an unambiguous eligible Doramas Single Pass offer");
  }
  const expectedPeriod = calculateSubscriptionPeriod(confirmedAt, "America/Sao_Paulo");
  if (periodEndsAt !== expectedPeriod.endsAt) {
    throw new Error("Durable payment contract does not match the São Paulo monthly period");
  }
  if (!isSinglePassEligible({
    accountId: contract.accountId,
    universeId: contract.universeId,
    at: eventConfirmedAt,
    contract: {
      accountId: contract.accountId,
      offerVersionId: contract.offerVersionId,
      offerVersionCandidates: contract.offerVersionCandidates,
      billingPeriod: contract.billingPeriod,
      universeId: contract.universeId,
      eligibleUniverseIds: contract.eligibleUniverseIds,
      period: { startsAt: periodStartsAt, endsAt: periodEndsAt },
    },
  })) {
    throw new Error("Durable payment contract is no longer an unambiguous eligible Doramas Single Pass offer");
  }
  return true;
}

/** Activates only proof already committed to the inbox and linked to this authenticated order. */
export async function activateTestPayment(
  pool: Pool,
  principal: TestPrincipal,
  checkoutIntentId: string,
  inboxEventId: string,
) {
  assertTestPaymentsAllowed();
  if (!principal || principal.authenticated !== true || typeof principal.accountId !== "string" || !principal.accountId.trim()) {
    throw new Error("An authenticated test identity is required");
  }
  const [intent, event] = await Promise.all([
    getCheckoutIntent(pool, checkoutIntentId),
    getPendingPayment(pool, inboxEventId),
  ]);
  if (!intent || intent.accountId !== principal.accountId) throw new Error("Unknown test checkout for authenticated account");
  if (!event || event.checkoutIntentId !== intent.id || event.provider !== intent.provider ||
      event.providerContext !== intent.providerContext || (event.state !== "pending" && event.state !== "processed")) {
    throw new Error("Durable payment evidence does not belong to this checkout");
  }
  if (intent.provider !== TEST_PROVIDER || intent.providerContext !== TEST_CONTEXT ||
      !intent.orderKey.startsWith("synthetic-order-")) {
    throw new Error("Checkout is outside the internal payment activation flow");
  }

  return applyVerifiedPayment(pool, { checkoutIntentId: intent.id, inboxEventId: event.id },
    (contract) => validateActivationContract(contract, {
      accountId: principal.accountId, orderKey: intent.orderKey, offerVersionId: intent.offerVersionId,
      amountMinor: intent.amountMinor, currency: intent.currency,
    }));
}
