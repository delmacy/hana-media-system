import { randomUUID } from "node:crypto";
import { parseHanaId } from "@hana/contracts";
import type { Pool } from "pg";

export type ApplyVerifiedPaymentInput = {
  readonly checkoutIntentId: string;
  readonly inboxEventId: string;
};

export type AppliedPayment = {
  readonly checkoutIntentId: string;
  readonly paymentTransactionId: string;
  readonly subscriptionId: string;
  readonly entitlementId: string;
  readonly alreadyApplied: boolean;
};

/** PostgreSQL facts supplied to the API's pure payment eligibility rule. */
export type PaymentActivationContract = {
  readonly accountId: string;
  readonly accountStatus: string;
  readonly orderKey: string;
  readonly orderProvider: string;
  readonly orderContext: string;
  readonly orderAmountMinor: string;
  readonly orderCurrency: string;
  readonly orderStatus: string;
  readonly offerVersionId: string;
  readonly amountMinor: string;
  readonly currency: string;
  readonly billingPeriod: string;
  readonly offerState: string;
  readonly universeId: string | null;
  readonly universeCode: string | null;
  readonly eligibleUniverseIds: readonly string[];
  readonly offerVersionCandidates: readonly string[];
  readonly confirmedAt: string | null;
  readonly periodStartsAt: string | null;
  readonly periodEndsAt: string | null;
  readonly eventConfirmedAt: string | null;
  readonly eventProvider: string;
  readonly eventContext: string;
  readonly eventState: string;
};

/** Must be synchronous and side-effect free; false vetoes activation inside the SQL transaction. */
export type PaymentActivationRule = (contract: Readonly<PaymentActivationContract>) => boolean;

/** Applies a previously verified, durably recorded payment and all access effects atomically. */
export async function applyVerifiedPayment(
  pool: Pool,
  input: ApplyVerifiedPaymentInput,
  validateContract: PaymentActivationRule,
): Promise<AppliedPayment> {
  if (typeof validateContract !== "function") throw new TypeError("A payment activation rule is required");
  parseHanaId(input.checkoutIntentId);
  parseHanaId(input.inboxEventId);
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    // Freeze commercial facts before loading them so an offer edit cannot race validation.
    await client.query("LOCK TABLE commercial.offer_version, commercial.offer_universe_eligibility, catalog_universe IN SHARE MODE");
    const result = await client.query<{
      checkoutIntentId: string; accountId: string; offerVersionId: string; amountMinor: string; currency: string;
      offerAmountMinor: string; offerCurrency: string;
      provider: string; providerContext: string; status: string; universeId: string | null; confirmedAt: string | null;
      periodStartsAt: string | null; periodEndsAt: string | null; eventId: string; eventProvider: string;
      eventContext: string; providerPaymentRef: string; eventState: string; eventConfirmedAt: string | null;
      eligibilityAvailable: boolean | null; universeCode: string | null;
      accountStatus: string; orderKey: string; billingPeriod: string; offerState: string;
      eligibleUniverseIds: string[]; offerVersionCandidates: string[];
    }>(
      `SELECT ci.id AS "checkoutIntentId", ci.account_id AS "accountId", account.status AS "accountStatus",
         ci.order_key AS "orderKey", ci.offer_version_id AS "offerVersionId",
         ci.amount_minor AS "amountMinor", ci.currency, ci.provider, ci.provider_context AS "providerContext", ci.status,
         offer.amount_minor AS "offerAmountMinor", offer.currency AS "offerCurrency",
         offer.billing_period AS "billingPeriod", offer.state AS "offerState",
         ci.universe_id AS "universeId",
         to_char(ci.confirmed_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS "confirmedAt",
         to_char(ci.period_starts_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS "periodStartsAt",
         to_char(ci.period_ends_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS "periodEndsAt",
         pi.id AS "eventId", pi.provider AS "eventProvider",
         pi.provider_context AS "eventContext", pi.provider_payment_ref AS "providerPaymentRef", pi.state AS "eventState",
         to_char(pi.confirmed_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS "eventConfirmedAt",
         eligibility.available AS "eligibilityAvailable", universe.code AS "universeCode"
         , ARRAY(SELECT eligible.universe_id::text FROM commercial.offer_universe_eligibility eligible
           WHERE eligible.offer_version_id = offer.id AND eligible.available ORDER BY eligible.universe_id) AS "eligibleUniverseIds"
         , ARRAY(SELECT candidate.id::text FROM commercial.offer_version candidate
           JOIN commercial.offer_universe_eligibility candidate_eligibility
             ON candidate_eligibility.offer_version_id = candidate.id AND candidate_eligibility.available
           JOIN catalog_universe candidate_universe
             ON candidate_universe.id = candidate_eligibility.universe_id AND candidate_universe.code = 'doramas'
           WHERE candidate.pass_group_id = offer.pass_group_id AND candidate.state = 'test'
             AND candidate.billing_period = 'single-pass' AND candidate.amount_minor = 990 AND candidate.currency = 'BRL'
             AND candidate.effective_from <= ci.confirmed_at
             AND (candidate.effective_to IS NULL OR candidate.effective_to > ci.confirmed_at)
           ORDER BY candidate.id) AS "offerVersionCandidates"
       FROM commercial.checkout_intent ci
       JOIN commercial.payment_inbox pi ON pi.checkout_intent_id = ci.id
       JOIN identity.accounts account ON account.id = ci.account_id
       JOIN commercial.offer_version offer ON offer.id = ci.offer_version_id
       LEFT JOIN commercial.offer_universe_eligibility eligibility
         ON eligibility.offer_version_id = ci.offer_version_id AND eligibility.universe_id = ci.universe_id
       LEFT JOIN catalog_universe universe ON universe.id = ci.universe_id
       WHERE ci.id = $1 AND pi.id = $2
       FOR UPDATE OF ci, pi, account`, [input.checkoutIntentId, input.inboxEventId],
    );
    const order = result.rows[0];
    if (!order) throw new Error("Checkout intent or payment evidence was not found");
    if (order.eventProvider !== order.provider || order.eventContext !== order.providerContext) {
      throw new Error("Payment evidence provider does not match checkout");
    }
    const contract: PaymentActivationContract = {
      accountId: order.accountId,
      accountStatus: order.accountStatus,
      orderKey: order.orderKey,
      orderProvider: order.provider,
      orderContext: order.providerContext,
      orderAmountMinor: order.amountMinor,
      orderCurrency: order.currency,
      orderStatus: order.status,
      offerVersionId: order.offerVersionId,
      amountMinor: order.offerAmountMinor,
      currency: order.offerCurrency,
      billingPeriod: order.billingPeriod,
      offerState: order.offerState,
      universeId: order.universeId,
      universeCode: order.universeCode,
      eligibleUniverseIds: order.eligibleUniverseIds,
      offerVersionCandidates: order.offerVersionCandidates,
      confirmedAt: order.confirmedAt,
      periodStartsAt: order.periodStartsAt,
      periodEndsAt: order.periodEndsAt,
      eventConfirmedAt: order.eventConfirmedAt,
      eventProvider: order.eventProvider,
      eventContext: order.eventContext,
      eventState: order.eventState,
    };
    if (order.eventState === "processed" && order.status === "paid") {
      const existing = await client.query<{ paymentTransactionId: string; subscriptionId: string; entitlementId: string }>(
        `SELECT payment.id AS "paymentTransactionId", subscription.id AS "subscriptionId", entitlement.id AS "entitlementId"
         FROM commercial.payment_transaction payment
         JOIN commercial.subscription subscription ON subscription.payment_transaction_id = payment.id
         JOIN commercial.entitlement entitlement ON entitlement.subscription_id = subscription.id
         WHERE payment.checkout_intent_id = $1 AND payment.payment_inbox_id = $2`,
        [input.checkoutIntentId, input.inboxEventId],
      );
      if (!existing.rows[0]) throw new Error("Processed payment is missing its committed activation effects");
      await client.query("COMMIT");
      return { checkoutIntentId: input.checkoutIntentId, ...existing.rows[0], alreadyApplied: true };
    }
    if (order.status !== "pending" || order.eventState !== "pending") throw new Error("Checkout or payment evidence is not pending");
    if (!order.eventConfirmedAt || !order.confirmedAt || !order.universeId || !order.periodStartsAt || !order.periodEndsAt) {
      throw new Error("Payment evidence is legacy or has no complete verified contract");
    }
    if (order.eventConfirmedAt !== order.confirmedAt || order.periodStartsAt !== order.confirmedAt ||
        order.periodEndsAt <= order.periodStartsAt) {
      throw new Error("Payment evidence does not match the contracted period");
    }
    if (order.universeCode !== "doramas" || order.eligibilityAvailable !== true) {
      throw new Error("Checkout is not eligible for the contracted Doramas universe");
    }
    if (validateContract(Object.freeze(contract)) !== true) {
      throw new Error("Durable payment contract was rejected by the API activation rule");
    }

    if (order.accountStatus !== "active") throw new Error("Checkout account is not active");
    const existingSubscription = await client.query(
      `SELECT id FROM commercial.subscription WHERE checkout_intent_id = $1
       UNION ALL
       SELECT subscription.id FROM commercial.subscription subscription
       WHERE subscription.account_id = $2 AND subscription.state = 'active' AND subscription.period_ends_at > now()
       LIMIT 1`, [input.checkoutIntentId, order.accountId],
    );
    if (existingSubscription.rowCount) throw new Error("Checkout already has an activation or account has an active subscription");
    const conflictingPayment = await client.query(
      `SELECT id FROM commercial.payment_transaction
       WHERE checkout_intent_id = $1 OR (provider = $2 AND provider_context = $3 AND provider_payment_ref = $4)
       LIMIT 1`, [input.checkoutIntentId, order.provider, order.providerContext, order.providerPaymentRef],
    );
    if (conflictingPayment.rowCount) throw new Error("Payment reference already activated another checkout");

    const paymentTransactionId = randomUUID();
    const subscriptionId = randomUUID();
    const entitlementId = randomUUID();
    const eventId = randomUUID();
    const auditId = randomUUID();
    const instant = order.confirmedAt;
    const start = order.periodStartsAt;
    const end = order.periodEndsAt;
    await client.query(
      `INSERT INTO commercial.payment_transaction
         (id, checkout_intent_id, payment_inbox_id, account_id, provider, provider_context, provider_payment_ref,
          amount_minor, currency, confirmed_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
      [paymentTransactionId, input.checkoutIntentId, input.inboxEventId, order.accountId, order.provider,
        order.providerContext, order.providerPaymentRef, order.amountMinor, order.currency, instant],
    );
    await client.query(
      `INSERT INTO commercial.subscription
         (id, checkout_intent_id, payment_transaction_id, account_id, offer_version_id, universe_id, confirmed_at,
          period_starts_at, period_ends_at, state)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'active')`,
      [subscriptionId, input.checkoutIntentId, paymentTransactionId, order.accountId, order.offerVersionId,
        order.universeId, instant, start, end],
    );
    await client.query(
      `INSERT INTO commercial.entitlement
         (id, subscription_id, account_id, universe_id, period_starts_at, period_ends_at, state)
       VALUES ($1, $2, $3, $4, $5, $6, 'active')`,
      [entitlementId, subscriptionId, order.accountId, order.universeId, start, end],
    );
    await client.query(
      `INSERT INTO commercial.payment_audit (id, idempotency_key, action, target_type, target_id, details)
       VALUES ($1, $2, 'payment.applied', 'checkout', $3, $4::jsonb)`,
      [auditId, `payment-applied:${input.checkoutIntentId}`, input.checkoutIntentId,
        JSON.stringify({ paymentTransactionId, subscriptionId, entitlementId, inboxEventId: input.inboxEventId })],
    );
    await client.query(
      `INSERT INTO commercial.outbox (event_id, idempotency_key, aggregate_id, aggregate_type, event_type, schema_version, payload)
       VALUES ($1, $2, $3, 'checkout', 'payment.applied', 1, $4::jsonb)`,
      [eventId, `payment-applied:${input.checkoutIntentId}`, input.checkoutIntentId,
        JSON.stringify({ checkoutIntentId: input.checkoutIntentId, paymentTransactionId, subscriptionId, entitlementId,
          accountId: order.accountId, universeId: order.universeId, confirmedAt: instant, periodStartsAt: start, periodEndsAt: end })],
    );
    const updatedOrder = await client.query(
      `UPDATE commercial.checkout_intent SET status = 'paid', updated_at = now()
       WHERE id = $1 AND status = 'pending' AND confirmed_at = $2 AND universe_id = $3
         AND period_starts_at = $4 AND period_ends_at = $5 RETURNING id`,
      [input.checkoutIntentId, instant, order.universeId, start, end],
    );
    const updatedEvent = await client.query(
      `UPDATE commercial.payment_inbox SET state = 'processed', processed_at = now()
       WHERE id = $1 AND checkout_intent_id = $2 AND state = 'pending' AND confirmed_at = $3 RETURNING id`,
      [input.inboxEventId, input.checkoutIntentId, instant],
    );
    if (updatedOrder.rowCount !== 1 || updatedEvent.rowCount !== 1) throw new Error("Checkout or payment evidence changed during activation");
    await client.query("COMMIT");
    return { checkoutIntentId: input.checkoutIntentId, paymentTransactionId, subscriptionId, entitlementId, alreadyApplied: false };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
