export type ProviderEnvironment = "development" | "test" | "staging" | "production";
export type RuntimeConfig = {
  environment: ProviderEnvironment;
  providers: { payment: string; media: string; channel: string; metadata: string };
};
export declare function loadRuntimeConfig(source: NodeJS.ProcessEnv): RuntimeConfig;
