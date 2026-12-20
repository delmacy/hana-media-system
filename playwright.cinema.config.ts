import { defineConfig, devices } from "@playwright/test";

const baseURL = process.env.CINEMA_BASE_URL ?? "http://127.0.0.1:3101";

export default defineConfig({
  testDir: "./tests/cinema",
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: "list",
  use: {
    ...devices["Desktop Chrome"],
    baseURL,
    actionTimeout: 7000,
    navigationTimeout: 30000,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  webServer: {
    env: { HANA_CLASSIC_PREVIEW: "0" },
    command: "npm exec --workspace @hana/web -- next dev --hostname 127.0.0.1 --port 3101",
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
