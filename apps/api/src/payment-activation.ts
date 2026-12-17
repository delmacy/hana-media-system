import { applyVerifiedPayment, getCheckoutIntent, getPendingPayment } from "@hana/database";
import type { Pool, PoolClient } from "pg";
import type { TestPrincipal } from "./checkout-intent.js";
import { isSinglePassEligible } from "./entitlement-single.js";

/** Activates only proof already committed to the inbox and linked to this authenticated order. */
export async function activateTestPayment(
  pool: Pool,
  principal: TestPrincipal,
  checkoutIntentId: string,
  inboxEventId: string,
) {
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
  if (intent.provider !== "mock" || intent.providerContext !== "ci:hana-s003-s3-03" ||
      !intent.orderKey.startsWith("synthetic-order-")) {
    throw new Error("Checkout is outside the internal payment activation flow");
  }
  if (intent.status === "paid" && event.state === "processed") {
    return applyVerifiedPayment(pool, { checkoutIntentId: intent.id, inboxEventId: event.id });
  }

  const client = await pool.connect();
  let contractVerified = false;
  const verifyCurrentContract = async (): Promise<void> => {
    const currentState = await client.query<{ orderStatus: string; eventState: string }>(
      `SELECT ci.status AS "orderStatus", event.state AS "eventState"
       FROM commercial.checkout_intent ci
       JOIN identity.accounts account ON account.id = ci.account_id
       JOIN commercial.payment_inbox event ON event.checkout_intent_id = ci.id
       WHERE ci.id = $1 AND event.id = $2
       FOR UPDATE OF ci, event, account`, [intent.id, event.id],
    );
    if (!currentState.rows[0]) throw new Error("Payment evidence is not linked to this checkout");
    if (currentState.rows[0].orderStatus === "paid" && currentState.rows[0].eventState === "processed") {
      contractVerified = true;
      return;
    }
    if (currentState.rows[0].orderStatus !== "pending" || currentState.rows[0].eventState !== "pending") {
      throw new Error("Checkout or payment evidence is not pending");
    }
    const trusted = await client.query<{
      accountId: string; accountStatus: string; orderKey: string; orderProvider: string; orderContext: string;
      orderAmountMinor: string; orderCurrency: string; orderStatus: string; offerVersionId: string;
      amountMinor: string; currency: string; billingPeriod: string; offerState: string;
      universeId: string; universeCode: string; eligibleUniverseIds: string[]; offerVersionCandidates: string[];
      confirmedAt: string; periodStartsAt: string; periodEndsAt: string; eventConfirmedAt: string;
      eventProvider: string; eventContext: string; eventState: string;
    }>(
      `SELECT ci.account_id AS "accountId", account.status AS "accountStatus", ci.order_key AS "orderKey",
         ci.provider AS "orderProvider", ci.provider_context AS "orderContext", ci.amount_minor AS "orderAmountMinor",
         ci.currency AS "orderCurrency", ci.status AS "orderStatus", offer.id AS "offerVersionId",
         offer.amount_minor AS "amountMinor", offer.currency, offer.billing_period AS "billingPeriod", offer.state AS "offerState",
         universe.id AS "universeId", universe.code AS "universeCode",
         ARRAY(SELECT eligibility.universe_id::text FROM commercial.offer_universe_eligibility eligibility
           WHERE eligibility.offer_version_id = offer.id AND eligibility.available ORDER BY eligibility.universe_id) AS "eligibleUniverseIds",
         ARRAY(SELECT candidate.id::text FROM commercial.offer_version candidate
           JOIN commercial.offer_universe_eligibility candidate_eligibility ON candidate_eligibility.offer_version_id = candidate.id AND candidate_eligibility.available
           JOIN catalog_universe candidate_universe ON candidate_universe.id = candidate_eligibility.universe_id AND candidate_universe.code = 'doramas'
           WHERE candidate.pass_group_id = offer.pass_group_id AND candidate.state = 'test' AND candidate.billing_period = 'single-pass'
             AND candidate.amount_minor = 990 AND candidate.currency = 'BRL'
             AND candidate.effective_from <= ci.confirmed_at AND (candidate.effective_to IS NULL OR candidate.effective_to > ci.confirmed_at)
           ORDER BY candidate.id) AS "offerVersionCandidates",
         to_char(ci.confirmed_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "confirmedAt",
         to_char(ci.period_starts_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "periodStartsAt",
         to_char(ci.period_ends_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "periodEndsAt",
         to_char(event.confirmed_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "eventConfirmedAt",
         event.provider AS "eventProvider", event.provider_context AS "eventContext", event.state AS "eventState"
       FROM commercial.checkout_intent ci
       JOIN identity.accounts account ON account.id = ci.account_id
       JOIN commercial.offer_version offer ON offer.id = ci.offer_version_id
       JOIN catalog_universe universe ON universe.id = ci.universe_id AND universe.code = 'doramas'
       JOIN commercial.offer_universe_eligibility eligibility
         ON eligibility.offer_version_id = offer.id AND eligibility.universe_id = universe.id AND eligibility.available
       JOIN commercial.payment_inbox event ON event.id = $2 AND event.checkout_intent_id = ci.id
       WHERE ci.id = $1`, [intent.id, event.id],
    );
    const row = trusted.rows[0];
    if (!row) throw new Error("Payment evidence is legacy or its trusted universe/period is incomplete");
    if (row.accountId !== principal.accountId || row.accountStatus !== "active" || row.orderKey !== intent.orderKey ||
        row.orderProvider !== "mock" || row.orderContext !== "ci:hana-s003-s3-03" || row.orderStatus !== "pending" ||
        row.orderAmountMinor !== row.amountMinor || row.orderAmountMinor !== "990" || row.orderCurrency !== row.currency ||
        row.orderCurrency !== "BRL" || row.offerState !== "test" || row.universeCode !== "doramas" ||
        row.offerVersionId !== intent.offerVersionId || row.eventProvider !== row.orderProvider ||
        row.eventContext !== row.orderContext || row.eventState !== "pending" ||
        !row.confirmedAt || row.eventConfirmedAt !== row.confirmedAt || row.periodStartsAt !== row.confirmedAt ||
        !isSinglePassEligible({
          accountId: row.accountId,
          universeId: row.universeId,
          at: row.eventConfirmedAt,
          contract: {
            accountId: row.accountId,
            offerVersionId: row.offerVersionId,
            offerVersionCandidates: row.offerVersionCandidates,
            billingPeriod: row.billingPeriod,
            universeId: row.universeId,
            eligibleUniverseIds: row.eligibleUniverseIds,
            period: { startsAt: row.periodStartsAt, endsAt: row.periodEndsAt },
          },
        })) {
      throw new Error("Durable payment contract is no longer an unambiguous eligible Doramas Single Pass offer");
    }
  };

  // Reuse the operation's own transaction connection. Locking the trusted
  // commerce source before its read closes the offer-edit race without needing
  // a second pooled connection, including when the pool has max=1.
  const operationClient = new Proxy(client, {
    get(target, property, receiver) {
      if (property === "query") {
        return async (sql: string, values?: unknown[]) => {
          if (sql === "BEGIN") {
            const result = await target.query(sql);
            await target.query("LOCK TABLE commercial.offer_version, commercial.offer_universe_eligibility, catalog_universe IN SHARE MODE");
            await verifyCurrentContract();
            contractVerified = true;
            return result;
          }
          return target.query(sql, values as never);
        };
      }
      if (property === "release") return () => undefined;
      return Reflect.get(target, property, receiver);
    },
  });
  const operationPool = { connect: async () => operationClient } as unknown as Pool;
  try {
    const result = await applyVerifiedPayment(operationPool, { checkoutIntentId: intent.id, inboxEventId: event.id });
    if (!contractVerified) throw new Error("Payment activation did not validate its persisted contract");
    return result;
  } finally {
    client.release();
  }
}
