import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import type { PaymentCheckoutIntent } from "./contracts.js";

export const MOCK_PAYMENT_ORIGIN = "https://payments.mock.local";

export type MockPaymentStatus = "pending" | "approved" | "rejected";

export type MockPaymentResource = {
  readonly id: string;
  readonly checkoutReference: string;
  readonly checkoutIntentId: string;
  readonly accountId: string;
  readonly offerVersionId: string;
  readonly orderKey: string;
  readonly provider: string;
  readonly providerContext: string;
  readonly amountMinor: string;
  readonly currency: string;
  readonly status: MockPaymentStatus;
  /** Confirmation time supplied by the simulator and signed with the event; null until approved. */
  readonly confirmedAt: string | null;
};

export type MockPaymentWebhookBody = MockPaymentResource & {
  readonly eventId: string;
};

/** A mock notification plus the separately queried resource returned by the simulator. */
export type MockPaymentWebhook = {
  readonly origin: string;
  readonly body: MockPaymentWebhookBody;
  readonly headers: { readonly "x-signature": string };
  readonly resource: MockPaymentResource;
};

export type VerifiedPaymentWebhook = {
  readonly verified: true;
  readonly eventKey: string;
  readonly providerPaymentRef: string;
  readonly checkoutIntentId: string;
  readonly orderKey: string;
  readonly provider: string;
  readonly providerContext: string;
  readonly amountMinor: string;
  readonly currency: string;
  readonly status: "pending" | "confirmed" | "failed";
  /** Verified provider confirmation time. Non-confirming states have no confirmation proof. */
  readonly confirmedAt: string | null;
};

function canonical(value: unknown): string {
  return JSON.stringify(value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isPaymentStatus(value: unknown): value is MockPaymentStatus {
  return value === "pending" || value === "approved" || value === "rejected";
}

function isConfirmedAt(value: unknown): value is string | null {
  if (value === null) return true;
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value)) return false;
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) && new Date(timestamp).toISOString() === value;
}

function isResource(value: unknown): value is MockPaymentResource {
  if (!isRecord(value)) return false;
  return typeof value.id === "string" && value.id.trim().length > 0 &&
    typeof value.checkoutReference === "string" && value.checkoutReference.trim().length > 0 &&
    typeof value.checkoutIntentId === "string" && value.checkoutIntentId.trim().length > 0 &&
    typeof value.accountId === "string" && value.accountId.trim().length > 0 &&
    typeof value.offerVersionId === "string" && value.offerVersionId.trim().length > 0 &&
    typeof value.orderKey === "string" && value.orderKey.trim().length > 0 &&
    typeof value.provider === "string" && value.provider.trim().length > 0 &&
    typeof value.providerContext === "string" && value.providerContext.trim().length > 0 &&
    typeof value.amountMinor === "string" && /^[1-9]\d*$/.test(value.amountMinor) &&
    typeof value.currency === "string" && /^[A-Z]{3}$/.test(value.currency) &&
    isPaymentStatus(value.status) && isConfirmedAt(value.confirmedAt);
}

function isIntent(value: unknown): value is PaymentCheckoutIntent {
  if (!isRecord(value)) return false;
  return typeof value.id === "string" && value.id.trim().length > 0 &&
    typeof value.accountId === "string" && value.accountId.trim().length > 0 &&
    typeof value.offerVersionId === "string" && value.offerVersionId.trim().length > 0 &&
    typeof value.amountMinor === "string" && /^[1-9]\d*$/.test(value.amountMinor) &&
    typeof value.currency === "string" && /^[A-Z]{3}$/.test(value.currency) &&
    typeof value.orderKey === "string" && value.orderKey.trim().length > 0 &&
    typeof value.provider === "string" && value.provider.trim().length > 0 &&
    typeof value.providerContext === "string" && value.providerContext.trim().length > 0 &&
    (value.providerIntentRef === null || (typeof value.providerIntentRef === "string" && value.providerIntentRef.trim().length > 0)) &&
    (value.status === "pending" || value.status === "paid" || value.status === "failed" || value.status === "cancelled");
}

function matchesResource(body: MockPaymentWebhookBody, resource: MockPaymentResource): boolean {
  return body.id === resource.id &&
    body.checkoutReference === resource.checkoutReference &&
    body.checkoutIntentId === resource.checkoutIntentId &&
    body.accountId === resource.accountId &&
    body.offerVersionId === resource.offerVersionId &&
    body.orderKey === resource.orderKey &&
    body.provider === resource.provider &&
    body.providerContext === resource.providerContext &&
    body.amountMinor === resource.amountMinor &&
    body.currency === resource.currency &&
    body.status === resource.status &&
    body.confirmedAt === resource.confirmedAt;
}

export function expectedMockPaymentReference(intent: PaymentCheckoutIntent): string {
  if (intent.providerIntentRef) return intent.providerIntentRef;
  return `mock-payment-${createHash("sha256").update(intent.orderKey).digest("hex").slice(0, 32)}`;
}

export function signMockPaymentWebhook(body: MockPaymentWebhookBody, secret: string): string {
  return createHmac("sha256", secret).update(canonical(body)).digest("hex");
}

function matchesIntent(resource: MockPaymentResource, intent: PaymentCheckoutIntent): boolean {
  return resource.checkoutIntentId === intent.id &&
    resource.accountId === intent.accountId &&
    resource.offerVersionId === intent.offerVersionId &&
    resource.orderKey === intent.orderKey &&
    resource.provider === intent.provider &&
    resource.providerContext === intent.providerContext &&
    resource.amountMinor === intent.amountMinor &&
    resource.currency === intent.currency &&
    resource.checkoutReference === expectedMockPaymentReference(intent);
}

/** Fail-closed verifier for synthetic fixtures; it does not implement any live provider's protocol. */
export function verifyMockPaymentWebhook(
  notification: MockPaymentWebhook,
  intent: PaymentCheckoutIntent,
  secret: string,
): VerifiedPaymentWebhook | null {
  if (!isRecord(notification) || !isIntent(intent)) return null;
  if (notification.origin !== MOCK_PAYMENT_ORIGIN || intent.provider !== "mock" || intent.status !== "pending") return null;
  if (!isRecord(notification.headers) || typeof notification.headers["x-signature"] !== "string" ||
      !isRecord(notification.body) || !isResource(notification.resource)) return null;

  const bodyValue = notification.body;
  if (!isResource(bodyValue) || typeof bodyValue.eventId !== "string" || !bodyValue.eventId.trim()) return null;
  const body = bodyValue as MockPaymentWebhookBody;
  const resource = notification.resource;
  const headerMatch = /^ts=0,v1=([a-f0-9]{64})$/.exec(notification.headers["x-signature"]);
  if (!headerMatch) return null;
  const expected = Buffer.from(signMockPaymentWebhook(body, secret), "hex");
  const received = Buffer.from(headerMatch[1], "hex");
  if (received.length !== expected.length || !timingSafeEqual(received, expected)) return null;

  // Compare the provider lookup to the signed event field by field, independent of key order.
  if (!matchesResource(body, resource) || body.id !== body.checkoutReference) return null;
  // Only a confirmed payment carries proof of an instant; pending/failed states must not.
  if ((body.status === "approved") !== (body.confirmedAt !== null)) return null;
  if (!matchesIntent(body, intent)) return null;

  return {
    verified: true,
    eventKey: body.eventId,
    providerPaymentRef: body.id,
    checkoutIntentId: intent.id,
    orderKey: intent.orderKey,
    provider: intent.provider,
    providerContext: intent.providerContext,
    amountMinor: intent.amountMinor,
    currency: intent.currency,
    status: body.status === "approved" ? "confirmed" : body.status === "rejected" ? "failed" : "pending",
    confirmedAt: body.confirmedAt,
  };
}
