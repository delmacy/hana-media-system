import { getCheckoutIntent, recordPendingPayment } from "@hana/database";
import { verifyMockPaymentWebhook, type MockPaymentWebhook } from "@hana/integrations";
import type { Pool } from "pg";
import { assertTestPaymentsAllowed, type TestPrincipal } from "./checkout-intent.js";
import { calculateSubscriptionPeriod } from "./subscription-period.js";

export type TestPaymentReceipt = {
  readonly accepted: true;
  readonly state: "pending";
  readonly paymentId: string;
};

// Synthetic credential is owned by this internal test service; it is never accepted from a caller.
const TEST_WEBHOOK_SECRET = "local-only-payment-mock-secret";

/** Verifies a synthetic notification against the durable order before recording its pending inbox row. */
export async function receiveTestPayment(
  pool: Pool,
  principal: TestPrincipal,
  checkoutIntentId: string,
  notification: MockPaymentWebhook,
): Promise<TestPaymentReceipt> {
  assertTestPaymentsAllowed();
  if (!principal || principal.authenticated !== true || typeof principal.accountId !== "string" || !principal.accountId.trim()) {
    throw new Error("An authenticated test identity is required");
  }
  const intent = await getCheckoutIntent(pool, checkoutIntentId);
  if (!intent || intent.accountId !== principal.accountId) throw new Error("Unknown test checkout for authenticated account");
  if (intent.status !== "pending" || intent.provider !== "mock" || intent.providerContext !== "ci:hana-s003-s3-03" ||
      !intent.orderKey.startsWith("synthetic-order-") || intent.amountMinor !== "990" || intent.currency !== "BRL") {
    throw new Error("Checkout is not an eligible internal Doramas Single Pass order");
  }

  const verified = verifyMockPaymentWebhook(notification, intent, TEST_WEBHOOK_SECRET);
  if (!verified || !verified.verified || verified.status !== "confirmed" || !verified.confirmedAt ||
      verified.checkoutIntentId !== intent.id || verified.orderKey !== intent.orderKey ||
      verified.provider !== intent.provider || verified.providerContext !== intent.providerContext ||
      verified.amountMinor !== intent.amountMinor || verified.currency !== intent.currency) {
    throw new Error("Synthetic payment does not match the persisted checkout");
  }

  // The catalog projection is the trusted source for the canonical universe identity.
  // Never accept a universe id or period from the notification or caller.
  const trustedOffer = await pool.query<{ accountStatus: string; billingPeriod: string; state: string; amountMinor: string; currency: string; universeId: string | null; available: boolean | null; universeCode: string | null; eligibleUniverseIds: string[] }>(
    `SELECT account.status AS "accountStatus", offer.billing_period AS "billingPeriod", offer.state,
       offer.amount_minor AS "amountMinor", offer.currency,
       eligibility.universe_id AS "universeId", eligibility.available,
       universe.code AS "universeCode",
       ARRAY(SELECT eligible.universe_id::text FROM commercial.offer_universe_eligibility eligible
         WHERE eligible.offer_version_id = offer.id AND eligible.available ORDER BY eligible.universe_id) AS "eligibleUniverseIds"
     FROM identity.accounts account
     JOIN commercial.offer_version offer ON offer.id = $2
     LEFT JOIN commercial.offer_universe_eligibility eligibility ON eligibility.offer_version_id = offer.id
     LEFT JOIN catalog_universe universe ON universe.id = eligibility.universe_id
     WHERE account.id = $1 AND universe.code = 'doramas'
       AND offer.effective_from <= $3::timestamptz
       AND (offer.effective_to IS NULL OR offer.effective_to > $3::timestamptz)`,
    [principal.accountId, intent.offerVersionId, verified.confirmedAt],
  );
  const offer = trustedOffer.rows[0];
  if (!offer || offer.accountStatus !== "active" || offer.state !== "test" || offer.billingPeriod !== "single-pass" ||
      offer.amountMinor !== intent.amountMinor || offer.amountMinor !== "990" || offer.currency !== intent.currency || offer.currency !== "BRL" ||
      offer.universeCode !== "doramas" || !offer.universeId || offer.available !== true ||
      offer.eligibleUniverseIds.length !== 1 || offer.eligibleUniverseIds[0] !== offer.universeId) {
    throw new Error("Checkout offer is not the trusted, eligible Doramas Single Pass offer");
  }

  const period = calculateSubscriptionPeriod(verified.confirmedAt, "America/Sao_Paulo");

  // The helper resolves only after COMMIT; its proof binds the signed event to the
  // durable inbox row and order. Callers may acknowledge only after this point.
  const payment = await recordPendingPayment(pool, {
    checkoutIntentId: intent.id,
    provider: verified.provider,
    providerContext: verified.providerContext,
    eventKey: verified.eventKey,
    providerPaymentRef: verified.providerPaymentRef,
    proof: {
      confirmedAt: verified.confirmedAt,
      universeId: offer.universeId,
      periodStartsAt: period.startsAt,
      periodEndsAt: period.endsAt,
    },
  });
  return { accepted: true, state: "pending", paymentId: payment.id };
}
