import { expect } from "@playwright/test";
import { test } from "./extension";

test("the popup opens the library in the browser's side panel", async ({ page, browser }) => {
  const worker = browser.serviceWorkers()[0] ?? (await browser.waitForEvent("serviceworker"));
  const id = new URL(worker.url()).host;

  await page.goto(`chrome-extension://${id}/popup.html`);
  await page.getByRole("button", { name: "Open in side panel" }).click();

  await expect
    .poll(() =>
      worker.evaluate(async () =>
        (await chrome.runtime.getContexts({ contextTypes: [chrome.runtime.ContextType.SIDE_PANEL] })).map((c) => c.documentUrl),
      ),
    )
    .toContain(`chrome-extension://${id}/sidepanel.html`);
  // Opened from a tab (not the toolbar popup), the page must stay open.
  expect(page.isClosed()).toBe(false);
});
