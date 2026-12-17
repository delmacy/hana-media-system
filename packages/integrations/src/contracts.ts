export type ProviderEnvironment = "development" | "test" | "staging" | "production";
export type PaymentResult = { reference: string; status: "pending" | "confirmed" | "failed" };

/** Trusted checkout terms loaded from the durable commercial.checkout_intent row. */
export type PaymentCheckoutIntent = {
  readonly id: string;
  readonly accountId: string;
  readonly offerVersionId: string;
  readonly amountMinor: string;
  readonly currency: string;
  readonly orderKey: string;
  readonly provider: string;
  readonly providerContext: string;
  readonly providerIntentRef: string | null;
  readonly status: "pending" | "paid" | "failed" | "cancelled";
};

export interface PaymentProvider {
  createIntent(idempotencyKey: string): Promise<PaymentResult>;
}

export interface MediaProvider {
  createAsset(externalId: string): Promise<{ assetId: string; status: "registered" }>;
}

export interface ChannelProvider {
  send(recipient: string, message: string): Promise<{ deliveryId: string; status: "queued" }>;
}

export interface MetadataProvider {
  lookup(externalId: string): Promise<{ externalId: string; title: string } | null>;
}

export function assertProviderAllowed(environment: ProviderEnvironment, provider: string): void {
  if (environment === "production" && provider === "mock") {
    throw new Error("Mock providers are forbidden in production");
  }
}
