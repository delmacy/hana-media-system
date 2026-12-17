import type { ChannelProvider, MediaProvider, MetadataProvider, PaymentProvider } from "./contracts.js";
import type { PaymentCheckoutIntent } from "./contracts.js";
import { expectedMockPaymentReference, MOCK_PAYMENT_ORIGIN, signMockPaymentWebhook, verifyMockPaymentWebhook, type MockPaymentResource, type MockPaymentStatus, type MockPaymentWebhook } from "./payment-webhook.js";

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
  private readonly payments = new Map<string, MockPaymentResource>();
  private readonly orderReferences = new Map<string, string>();
  private readonly confirmationInstants = new Map<string, string>();

  constructor(
    private readonly failure?: MockFailureMode,
    private readonly webhookSecret = "local-only-payment-mock-secret",
    private readonly now: () => Date = () => new Date(),
  ) {}

  async createIntent(idempotencyKey: string) {
    throwIfConfigured("payment", this.failure);
    const reference = this.seen.get(idempotencyKey) ?? `mock-payment-${this.seen.size + 1}`;
    this.seen.set(idempotencyKey, reference);
    return { reference, status: "pending" as const };
  }

  /** Creates a deterministic mock checkout from the durable intent returned by getCheckoutIntent. */
  async createCheckout(intent: PaymentCheckoutIntent) {
    throwIfConfigured("payment", this.failure);
    validateCheckoutIntent(intent);
    const reference = expectedMockPaymentReference(intent);
    const orderReference = this.orderReferences.get(intent.orderKey);
    if (orderReference && orderReference !== reference) throw new Error("Idempotency key reused with different checkout terms");
    const resource: MockPaymentResource = {
      id: reference,
      checkoutReference: reference,
      checkoutIntentId: intent.id,
      accountId: intent.accountId,
      offerVersionId: intent.offerVersionId,
      orderKey: intent.orderKey,
      provider: intent.provider,
      providerContext: intent.providerContext,
      amountMinor: intent.amountMinor,
      currency: intent.currency,
      status: "pending",
      confirmedAt: null,
    };
    const prior = this.payments.get(reference);
    if (prior && JSON.stringify(prior) !== JSON.stringify(resource)) throw new Error("Idempotency key reused with different checkout terms");
    this.orderReferences.set(intent.orderKey, reference);
    this.payments.set(reference, resource);
    return {
      reference,
      status: "pending" as const,
      checkoutIntentId: intent.id,
      orderKey: intent.orderKey,
      provider: intent.provider,
      providerContext: intent.providerContext,
      amountMinor: intent.amountMinor,
      currency: intent.currency,
      externalReference: intent.id,
      checkoutUrl: `https://payments.mock.local/checkout/${encodeURIComponent(reference)}`,
    };
  }

  /** Produces a fully signed synthetic event and separately returned resource; never calls a provider. */
  async emitPaymentWebhook(reference: string, outcome: MockPaymentStatus = "approved"): Promise<MockPaymentWebhook> {
    const payment = this.payments.get(reference);
    if (!payment) throw new Error("Unknown mock checkout");
    let confirmedAt: string | null = null;
    if (outcome === "approved") {
      confirmedAt = this.confirmationInstants.get(reference) ?? this.now().toISOString();
      this.confirmationInstants.set(reference, confirmedAt);
    }
    const resource: MockPaymentResource = { ...payment, status: outcome, confirmedAt };
    const body = { ...resource, eventId: `event-${reference}-${outcome}` };
    const signature = signMockPaymentWebhook(body, this.webhookSecret);
    return { origin: MOCK_PAYMENT_ORIGIN, body, headers: { "x-signature": `ts=0,v1=${signature}` }, resource };
  }

  verifyPaymentWebhook(event: MockPaymentWebhook, intent: PaymentCheckoutIntent) {
    return verifyMockPaymentWebhook(event, intent, this.webhookSecret) ?? { verified: false as const };
  }
}

function validateCheckoutIntent(intent: PaymentCheckoutIntent): void {
  if (!intent || typeof intent.id !== "string" || !intent.id.trim() ||
      typeof intent.accountId !== "string" || !intent.accountId.trim() ||
      typeof intent.offerVersionId !== "string" || !intent.offerVersionId.trim() ||
      typeof intent.orderKey !== "string" || !intent.orderKey.trim() ||
      typeof intent.providerContext !== "string" || !intent.providerContext.trim() ||
      typeof intent.provider !== "string" || intent.provider !== "mock" || intent.status !== "pending" ||
      typeof intent.amountMinor !== "string" || !/^[1-9]\d*$/.test(intent.amountMinor) ||
      typeof intent.currency !== "string" || !/^[A-Z]{3}$/.test(intent.currency) ||
      (intent.providerIntentRef !== null && (typeof intent.providerIntentRef !== "string" || !intent.providerIntentRef.trim()))) {
    throw new TypeError("Invalid trusted mock checkout intent");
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
