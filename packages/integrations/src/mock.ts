import type { ChannelProvider, MediaProvider, MetadataProvider, PaymentProvider } from "./contracts.js";

export class PaymentMock implements PaymentProvider {
  private readonly seen = new Map<string, string>();
  async createIntent(idempotencyKey: string) {
    const reference = this.seen.get(idempotencyKey) ?? `mock-payment-${this.seen.size + 1}`;
    this.seen.set(idempotencyKey, reference);
    return { reference, status: "pending" as const };
  }
}

export class MediaMock implements MediaProvider {
  async createAsset(externalId: string) {
    return { assetId: `mock-asset-${externalId}`, status: "registered" as const };
  }
}

export class ChannelMock implements ChannelProvider {
  readonly messages: Array<{ recipient: string; message: string }> = [];
  async send(recipient: string, message: string) {
    this.messages.push({ recipient, message });
    return { deliveryId: `mock-delivery-${this.messages.length}`, status: "queued" as const };
  }
}

export class MetadataMock implements MetadataProvider {
  constructor(private readonly fixtures: Record<string, string> = {}) {}
  async lookup(externalId: string) {
    const title = this.fixtures[externalId];
    return title ? { externalId, title } : null;
  }
}
