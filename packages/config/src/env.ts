export type ProviderEnvironment = "development" | "test" | "staging" | "production";
const environments = new Set<ProviderEnvironment>(["development", "test", "staging", "production"]);

export type RuntimeConfig = {
  environment: ProviderEnvironment;
  providers: { payment: string; media: string; channel: string; metadata: string };
};

export function loadRuntimeConfig(source: NodeJS.ProcessEnv): RuntimeConfig {
  const environment = source.APP_ENV ?? "development";
  if (!environments.has(environment as ProviderEnvironment)) {
    throw new Error(`Unsupported APP_ENV: ${environment}`);
  }
  const providers = {
    payment: source.PAYMENT_PROVIDER ?? "mock",
    media: source.MEDIA_PROVIDER ?? "mock",
    channel: source.CHANNEL_PROVIDER ?? "mock",
    metadata: source.METADATA_PROVIDER ?? "mock",
  };
  if (environment === "production") {
    const mockProvider = Object.entries(providers).find(([, value]) => value === "mock");
    if (mockProvider) throw new Error(`Production requires a non-mock ${mockProvider[0]} provider`);
  }
  return { environment: environment as ProviderEnvironment, providers };
}
