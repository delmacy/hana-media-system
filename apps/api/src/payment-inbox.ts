import { getCheckoutIntent, recordPendingPayment } from "@hana/database";
import { verifyMockPaymentWebhook, type MockPaymentWebhook } from "@hana/integrations";
import type { Pool } from "pg";
import type { TestPrincipal } from "./checkout-intent.js";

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
  if (!principal || principal.authenticated !== true || typeof principal.accountId !== "string" || !principal.accountId.trim()) {
    throw new Error("An authenticated test identity is required");
  }
  const intent = await getCheckoutIntent(pool, checkoutIntentId);
  if (!intent || intent.accountId !== principal.accountId) throw new Error("Unknown test checkout for authenticated account");

  const verified = verifyMockPaymentWebhook(notification, intent, TEST_WEBHOOK_SECRET);
  if (!verified || !verified.verified || verified.status !== "confirmed" ||
      verified.checkoutIntentId !== intent.id || verified.orderKey !== intent.orderKey ||
      verified.provider !== intent.provider || verified.providerContext !== intent.providerContext ||
      verified.amountMinor !== intent.amountMinor || verified.currency !== intent.currency) {
    throw new Error("Synthetic payment does not match the persisted checkout");
  }

  // The helper resolves only after COMMIT; callers may acknowledge only after this point.
  const payment = await recordPendingPayment(pool, {
    checkoutIntentId: intent.id,
    provider: verified.provider,
    providerContext: verified.providerContext,
    eventKey: verified.eventKey,
    providerPaymentRef: verified.providerPaymentRef,
  });
  return { accepted: true, state: "pending", paymentId: payment.id };
}
