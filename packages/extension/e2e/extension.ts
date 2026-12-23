import { test as base, chromium, type BrowserContext } from "@playwright/test";
import { fileURLToPath } from "node:url";

const dist = fileURLToPath(new URL("../.output/chrome-mv3", import.meta.url));

// Custom fixture launching a persistent, headed context with the unpacked
// MV3 extension loaded (required for content scripts to run).
export const test = base.extend<{
  browser: BrowserContext;
}>({
  browser: async ({}, use) => {
    // Optional: reuse an already-installed Chromium instead of the version
    // Playwright pins. `channel` is dropped when a path is given, because
    // passing both makes Playwright resolve the channel and ignore the path.
    const executablePath = process.env.KURA_E2E_CHROMIUM || process.env.CHROME_PATH;
    const browser = await chromium.launchPersistentContext("", {
      ...(executablePath ? { executablePath } : { channel: "chromium" }),
      headless: false,
      args: [`--disable-extensions-except=${dist}`, `--load-extension=${dist}`],
    });
    await (use as any)(browser);
    await browser.close();
  },
  // Keep the default `page` fixture working off the persistent context.
  page: async ({ browser }, use) => {
    const page = await browser.newPage();
    await use(page);
    await page.close();
  },
});

export { expect } from "@playwright/test";
