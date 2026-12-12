import type { ChannelProvider, MediaProvider, MetadataProvider, PaymentProvider } from "./contracts.js";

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

  constructor(private readonly failure?: MockFailureMode) {}

  async createIntent(idempotencyKey: string) {
    throwIfConfigured("payment", this.failure);
    const reference = this.seen.get(idempotencyKey) ?? `mock-payment-${this.seen.size + 1}`;
    this.seen.set(idempotencyKey, reference);
    return { reference, status: "pending" as const };
  }
}

export class MediaMock implements MediaProvider {
  constructor(private readonly failure?: MockFailureMode) {}

  async createAsset(externalId: string) {
    throwIfConfigured("media", this.failure);
    return { assetId: `mock-asset-${externalId}`, status: "registered" as const };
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
