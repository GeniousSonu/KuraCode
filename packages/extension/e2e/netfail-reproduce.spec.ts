import { test, expect } from "./extension";
import path from "node:path";
import fs from "node:fs";

const evidenceDir = path.resolve(process.cwd(), "..", "..", "docs", "agent", "evidence", "netfail");

test("reproduce extension network failure on device-auth start", async ({ page, browser }) => {
  const worker = browser.serviceWorkers()[0];
  expect(worker).toBeTruthy();
  const id = new URL(worker.url()).host;

  const capturedConsole: string[] = [];
  page.on("console", (msg) => capturedConsole.push(`[${msg.type()}] ${msg.text()}`));
  page.on("pageerror", (err) => capturedConsole.push(`[PAGEERROR] ${err.name}: ${err.message}`));

  await page.goto(`chrome-extension://${id}/popup.html`);
  await page.waitForLoadState("domcontentloaded");

  // Open Account & Devices modal
  const accountBtn = page.locator("#btn-account");
  await expect(accountBtn).toBeVisible();
  await accountBtn.click();

  const accountModal = page.locator(".kura-account-modal");
  await expect(accountModal).toBeVisible();

  // Click "Sign in with Google or GitHub"
  const startBtn = page.locator("#btn-start-device-auth");
  await expect(startBtn).toBeVisible();
  await startBtn.click();

  // The fetch to https://api.genioussonu.me/api/auth/device/code fails due to NXDOMAIN
  // Wait for the error UI to render
  const retryBtn = page.locator("#btn-retry-auth");
  await expect(retryBtn).toBeVisible({ timeout: 10000 });

  const containerText = await page.locator("#device-auth-container").innerText();
  fs.writeFileSync(
    path.join(evidenceDir, "extension_device_auth_failure.txt"),
    `UI Container Text:\n${containerText}\n\nConsole logs:\n${capturedConsole.join("\n")}\n`,
    "utf8"
  );
  await page.screenshot({ path: path.join(evidenceDir, "extension-auth-failure.png") });
});
