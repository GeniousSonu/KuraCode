import { defineConfig, devices } from "@playwright/test";

// Runs against the built site, served by the rules of vercel.json, i.e. exactly what ships.
export default defineConfig({
  testDir: "./tests/e2e",
  timeout: 45_000,
  fullyParallel: true,
  workers: 4,
  retries: process.env.CI ? 1 : 0,
  webServer: {
    command: "node ../test-fixtures/serve-site.mjs dist 4321",
    url: "http://localhost:4321",
    reuseExistingServer: !process.env.CI,
  },
  use: {
    baseURL: "http://localhost:4321",
    launchOptions: { executablePath: process.env.KURA_E2E_CHROMIUM || undefined },
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
