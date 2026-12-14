import type { ChannelProvider, MediaProvider, MetadataProvider, PaymentProvider } from "./contracts.js";
import { createHmac, timingSafeEqual } from "node:crypto";

export type MockFailureMode = "timeout" | "unavailable";

export class MockProviderError extends Error {
  readonly code: "MOCK_TIMEOUT" | "MOCK_UNAVAILABLE";

  constructor(readonly provider: string, mode: MockFailureMode) {
    super(`Mock ${provider} ${mode}`);
    this.name = "MockProviderError";
    this.code = mode === "timeout" ? "MOCK_TIMEOUT" : "MOCK_UNAVAILABLE";
  }
}

function throwIfConfigured(provider: string, mode?: MockFailureMode) {
  if (mode) throw new MockProviderError(provider, mode);
}

export class PaymentMock implements PaymentProvider {
  private readonly seen = new Map<string, string>();
  private readonly payments = new Map<string, { amount: number; currency: string; status: "pending" | "approved" | "rejected" }>();

  constructor(private readonly failure?: MockFailureMode, private readonly webhookSecret = "local-only-payment-mock-secret") {}

  async createIntent(idempotencyKey: string) {
    throwIfConfigured("payment", this.failure);
    const reference = this.seen.get(idempotencyKey) ?? `mock-payment-${this.seen.size + 1}`;
    this.seen.set(idempotencyKey, reference);
    if (!this.payments.has(reference)) this.payments.set(reference, { amount: 0, currency: "BRL", status: "pending" });
    return { reference, status: "pending" as const };
  }

  async createCheckout(input: { idempotencyKey: string; amount: number; currency: string; externalReference: string }) {
    if (!Number.isSafeInteger(input.amount) || input.amount < 1 || !/^[A-Z]{3}$/.test(input.currency) || !input.externalReference.trim()) throw new TypeError("Invalid mock checkout amount, currency or external reference");
    const intent = await this.createIntent(input.idempotencyKey);
    const prior = this.payments.get(intent.reference)!;
    if (prior.amount && (prior.amount !== input.amount || prior.currency !== input.currency)) throw new Error("Idempotency key reused with different checkout terms");
    this.payments.set(intent.reference, { amount: input.amount, currency: input.currency, status: "pending" });
    return { ...intent, amount: input.amount, currency: input.currency, externalReference: input.externalReference, checkoutUrl: `http://localhost/mock-checkout/${encodeURIComponent(intent.reference)}` };
  }

  /** Emits Mercado Pago's documented payment notification shape as a test fixture only; no provider is selected. */
  async emitPaymentWebhook(reference: string, outcome: "approved" | "rejected" = "approved") {
    const payment = this.payments.get(reference);
    if (!payment || !payment.amount) throw new Error("Unknown mock checkout");
    const eventId = `event-${reference}-${outcome}`;
    const body = { id: eventId, live_mode: false, type: "payment", date_created: new Date(0).toISOString(), user_id: "synthetic-seller", api_version: "v1", action: "payment.updated", data: { id: reference } };
    const signature = createHmac("sha256", this.webhookSecret).update(JSON.stringify(body)).digest("hex");
    return { body, headers: { "x-signature": `ts=0,v1=${signature}` }, signature, resource: { id: reference, status: outcome, transaction_amount: payment.amount / 100, currency_id: payment.currency, external_reference: reference } };
  }

  verifyPaymentWebhook(event: Awaited<ReturnType<PaymentMock["emitPaymentWebhook"]>>) {
    const expected = createHmac("sha256", this.webhookSecret).update(JSON.stringify(event.body)).digest();
    const received = Buffer.from(event.signature, "hex");
    if (received.length !== expected.length || !timingSafeEqual(received, expected)) return { verified: false as const };
    const payment = this.payments.get(event.resource.id);
    if (!payment || event.resource.transaction_amount !== payment.amount / 100 || event.resource.currency_id !== payment.currency) return { verified: false as const };
    if (payment.status === "pending") payment.status = event.resource.status;
    return { verified: true as const, eventId: event.body.id, status: payment.status, reference: event.resource.id };
  }
}

export type LivePixWebhook = { userId: string; clientId: string; event: "new"; resource: { id: string; reference: string; type: "payment" } };
export type LivePixPayment = { id: string; proof: string; reference: string; amount: number; currency: string; createdAt: string };

/** LivePix API v2 contract mock. It simulates HTTP payloads only and performs no network I/O. */
export class LivePixPaymentMock {
  private readonly payments = new Map<string, LivePixPayment>();
  private readonly idempotency = new Map<string, string>();
  private readonly processedEvents = new Set<string>();

  constructor(private readonly clientId = "61021c7bdabe5e001225b65c", private readonly userId = "61021c7bdabe5e001225b65b") {}

  createPayment(input: { idempotencyKey: string; amount: number; currency: string; redirectUrl: string }) {
    if (!Number.isSafeInteger(input.amount) || input.amount < 100 || !/^[A-Z]{3}$/.test(input.currency)) throw new TypeError("LivePix requires integer cents >= 100 and an ISO currency code");
    const redirect = new URL(input.redirectUrl);
    if (redirect.protocol !== "https:" && redirect.hostname !== "localhost") throw new TypeError("LivePix redirect URL must use HTTPS");
    const prior = this.idempotency.get(input.idempotencyKey);
    if (prior) {
      const existing = this.payments.get(prior)!;
      if (existing.amount !== input.amount || existing.currency !== input.currency) throw new Error("Idempotency key reused with different LivePix payment terms");
      return { data: { reference: prior, redirectUrl: `https://checkout.livepix.gg/${prior}` } };
    }
    const reference = `61021c7bdabe5e001225b${String(this.payments.size + 1).padStart(3, "0")}`;
    this.idempotency.set(input.idempotencyKey, reference);
    this.payments.set(reference, { id: reference, proof: `SYNTHETIC-LIVEPIX-${this.payments.size}`, reference, amount: input.amount, currency: input.currency, createdAt: new Date(0).toISOString() });
    return { data: { reference, redirectUrl: `https://checkout.livepix.gg/${reference}` } };
  }

  /** Mirrors the LivePix inbound-payment webhook. Webhook delivery itself does not apply HANA entitlements. */
  emitPaymentWebhook(reference: string): LivePixWebhook {
    if (!this.payments.has(reference)) throw new Error("Unknown LivePix mock payment");
    return { userId: this.userId, clientId: this.clientId, event: "new", resource: { id: reference, reference, type: "payment" } };
  }

  getPayment(paymentId: string) {
    const payment = this.payments.get(paymentId);
    if (!payment) throw new Error("LivePix mock payment not found");
    return { data: { ...payment } };
  }

  /** Confirms the event's app/user/resource and the fetched payment amount before returning an idempotent normalized fact. */
  processPaymentWebhook(event: LivePixWebhook, expected: { clientId: string; userId: string; reference: string; amount: number; currency: string }) {
    if (event.clientId !== expected.clientId || event.userId !== expected.userId || event.event !== "new" || event.resource.type !== "payment" || event.resource.reference !== expected.reference) return { accepted: false as const, reason: "webhook_mismatch" as const };
    const payment = this.payments.get(event.resource.id);
    if (!payment || payment.reference !== expected.reference || payment.amount !== expected.amount || payment.currency !== expected.currency) return { accepted: false as const, reason: "payment_mismatch" as const };
    if (this.processedEvents.has(event.resource.id)) return { accepted: true as const, duplicate: true as const, payment };
    this.processedEvents.add(event.resource.id);
    return { accepted: true as const, duplicate: false as const, payment };
  }
}

export class MediaMock implements MediaProvider {
  private readonly assets = new Map<string, { guid: string; title: string; status: number; libraryId: number }>();

  constructor(private readonly failure?: MockFailureMode) {}

  async createAsset(externalId: string) {
    throwIfConfigured("media", this.failure);
    const prior = this.assets.get(externalId);
    if (prior) return { assetId: prior.guid, status: "registered" as const };
    const video = { guid: `00000000-0000-4000-8000-${String(this.assets.size + 1).padStart(12, "0")}`, title: externalId, status: 0, libraryId: 123456 };
    this.assets.set(externalId, video);
    return { assetId: video.guid, status: "registered" as const };
  }

  /** Produces Bunny Stream's documented webhook envelope (Status 0..8). */
  emitWebhook(assetId: string, status: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8, eventId = `bunny-event-${assetId}-${status}`) {
    const entry = [...this.assets.values()].find(asset => asset.guid === assetId);
    if (!entry) throw new Error("Unknown mock media asset");
    if (entry.status === 3 && status !== 3) throw new Error("Ready mock asset cannot return to an earlier state");
    entry.status = status;
    return { VideoLibraryId: entry.libraryId, VideoGuid: entry.guid, Status: status, EventId: eventId, Timestamp: new Date(0).toISOString(), IsLiveStreamWebhook: false };
  }

  uploadDescriptor(assetId: string, expiresAt: number) {
    const entry = [...this.assets.values()].find(asset => asset.guid === assetId);
    if (!entry || !Number.isSafeInteger(expiresAt) || expiresAt <= 0) throw new TypeError("Unknown media asset or invalid upload expiry");
    return { endpoint: "https://video.bunnycdn.com/tusupload", headers: { LibraryId: String(entry.libraryId), VideoId: entry.guid, AuthorizationExpire: String(expiresAt), AuthorizationSignature: "synthetic-not-a-real-signature" }, metadata: { filetype: "video/mp4", title: entry.title } };
  }
}

export class ChannelMock implements ChannelProvider {
  readonly messages: Array<{ recipient: string; message: string }> = [];

  constructor(private readonly failure?: MockFailureMode) {}

  async send(recipient: string, message: string) {
    throwIfConfigured("channel", this.failure);
    this.messages.push({ recipient, message });
    return { deliveryId: `mock-delivery-${this.messages.length}`, status: "queued" as const };
  }
}

export class MetadataMock implements MetadataProvider {
  constructor(private readonly fixtures: Record<string, string> = {}, private readonly failure?: MockFailureMode) {}

  async lookup(externalId: string) {
    throwIfConfigured("metadata", this.failure);
    const title = this.fixtures[externalId];
    return title ? { externalId, title } : null;
  }
}
