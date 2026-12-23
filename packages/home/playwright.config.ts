import { defineConfig, devices } from "@playwright/test";

// Runs against the built site (`astro preview`), i.e. exactly what ships.
export default defineConfig({
  testDir: "./tests/e2e",
  timeout: 45_000,
  workers: 2,
  retries: process.env.CI ? 1 : 0,
  webServer: {
    command: "pnpm exec astro preview --port 4321 --ignore-lock",
    url: "http://localhost:4321",
    reuseExistingServer: !process.env.CI,
  },
  use: {
    baseURL: "http://localhost:4321",
    launchOptions: { executablePath: process.env.KURA_E2E_CHROMIUM || undefined },
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
