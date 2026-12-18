import { createCheckoutIntent, type CheckoutIntent } from "@hana/database";
import { loadRuntimeConfig } from "@hana/config";
import type { Pool } from "pg";

export type TestPrincipal = {
  readonly authenticated: true;
  readonly accountId: string;
};

export type TestCheckoutRequest = {
  readonly offerVersionId: string;
  /** Caller supplied idempotency key; it is persisted as the stable order key. */
  readonly orderKey: string;
};

const TEST_PROVIDER_CONTEXT = "ci:hana-s003-s3-03";

export function assertTestPaymentsAllowed(): void {
  const config = loadRuntimeConfig(process.env);
  if (config.environment === "production" || process.env.NODE_ENV === "production") {
    throw new Error("Synthetic payment flows are disabled in production");
  }
}

function requireTestIdentity(principal: TestPrincipal): void {
  if (!principal || principal.authenticated !== true || typeof principal.accountId !== "string" || !principal.accountId.trim()) {
    throw new Error("An authenticated test identity is required");
  }
}

/** Internal test-only checkout creation. All commercial terms come from PostgreSQL. */
export async function createTestCheckoutIntent(
  pool: Pool,
  principal: TestPrincipal,
  request: TestCheckoutRequest,
): Promise<CheckoutIntent> {
  assertTestPaymentsAllowed();
  requireTestIdentity(principal);
  if (!request || typeof request.orderKey !== "string" || !request.orderKey.startsWith("synthetic-order-")) {
    throw new TypeError("Invalid synthetic checkout request");
  }

  const terms = await pool.query<{ accountId: string; accountStatus: string; amountMinor: string; currency: string; billingPeriod: string }>(
    `SELECT a.id AS "accountId", a.status AS "accountStatus", o.amount_minor AS "amountMinor",
       o.currency, o.billing_period AS "billingPeriod"
     FROM identity.accounts a
     CROSS JOIN commercial.offer_version o
     WHERE a.id = $1 AND o.id = $2`,
    [principal.accountId, request.offerVersionId],
  );
  const offer = terms.rows[0];
  if (!offer || offer.accountStatus !== "active") throw new Error("Unknown or inactive test account or offer");
  if (offer.billingPeriod !== "single-pass" || !/^[1-9]\d*$/.test(String(offer.amountMinor)) || !/^[A-Z]{3}$/.test(offer.currency)) {
    throw new Error("Offer is not a valid synthetic Single Pass offer");
  }

  return createCheckoutIntent(pool, {
    accountId: principal.accountId,
    offerVersionId: request.offerVersionId,
    amountMinor: Number(offer.amountMinor),
    currency: offer.currency,
    orderKey: request.orderKey,
    provider: "mock",
    providerContext: TEST_PROVIDER_CONTEXT,
  });
}
