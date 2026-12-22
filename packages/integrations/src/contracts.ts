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

/** Provider-neutral capabilities consumed by domain services, never by a provider SDK. */
export type MediaProviderCapabilities = {
  readonly provider: string;
  readonly environment: ProviderEnvironment;
  readonly supportsCollections: boolean;
  readonly supportsRenditions: boolean;
  readonly supportsSignedPlayback: boolean;
  readonly supportsWebhooks: boolean;
};

export interface MediaProviderContract extends MediaProvider {
  readonly capabilities: MediaProviderCapabilities;
}

export function assertMediaProviderCapabilities(capabilities: MediaProviderCapabilities): void {
  if (!capabilities.provider.trim() || !/^[a-z0-9][a-z0-9-]{1,63}$/.test(capabilities.provider)) throw new TypeError("Invalid media provider name");
  if (!["development", "test", "staging", "production"].includes(capabilities.environment)) throw new TypeError("Invalid media provider environment");
  for (const flag of ["supportsCollections", "supportsRenditions", "supportsSignedPlayback", "supportsWebhooks"] as const) {
    if (typeof capabilities[flag] !== "boolean") throw new TypeError(`Capability ${flag} must be boolean`);
  }
  if (capabilities.environment === "production" && !capabilities.supportsSignedPlayback) throw new Error("Production media providers require signed playback");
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
