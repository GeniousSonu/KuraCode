import { chromium, firefox } from "@playwright/test";
import path from "node:path";
import fs from "node:fs";

const evidenceDir = path.resolve(process.cwd(), "docs", "agent", "evidence", "devicecode");
fs.mkdirSync(evidenceDir, { recursive: true });

async function runAudit() {
  const results: any = {
    timestamp: new Date().toISOString(),
    chromium: {},
    firefox: {},
  };

  // 1. Firefox Browser Evaluation
  console.info("Evaluating in Firefox...");
  const fxBrowser = await firefox.launch({ headless: true });
  const fxContext = await fxBrowser.newContext();
  const fxPage = await fxContext.newPage();

  const fxConsole: string[] = [];
  fxPage.on("console", (msg) => fxConsole.push(`[${msg.type()}] ${msg.text()}`));
  fxPage.on("pageerror", (err) => fxConsole.push(`[PAGEERROR] ${err.name}: ${err.message}`));

  await fxPage.goto("about:blank");
  const fxEval = await fxPage.evaluate(async () => {
    const urls = [
      "https://app.genioussonu.me/api/auth/device/code",
      "https://api.genioussonu.me/api/auth/device/code",
    ];
    const log: any[] = [];
    for (const url of urls) {
      try {
        const res = await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ codeChallenge: "test", clientName: "Firefox_Audit" }),
        });
        log.push({
          url,
          ok: res.ok,
          status: res.status,
          statusText: res.statusText,
          contentType: res.headers.get("content-type"),
        });
      } catch (err: any) {
        log.push({
          url,
          errorName: err.name,
          errorMessage: err.message,
          errorStack: err.stack,
        });
      }
    }
    return log;
  });

  results.firefox = {
    eval: fxEval,
    console: fxConsole,
  };
  await fxBrowser.close();

  // 2. Chromium with Extension Loaded
  console.info("Evaluating in Chromium with extension...");
  const extPath = path.resolve(process.cwd(), "packages", "extension", ".output", "chrome-mv3");
  const crxContext = await chromium.launchPersistentContext("", {
    headless: false,
    args: [`--disable-extensions-except=${extPath}`, `--load-extension=${extPath}`],
  });

  const worker = crxContext.serviceWorkers()[0];
  const extId = worker ? new URL(worker.url()).host : "unknown";
  const crxPage = await crxContext.newPage();

  const crxRequests: any[] = [];
  crxPage.on("request", (req) => {
    if (req.url().includes("device/code")) {
      crxRequests.push({
        url: req.url(),
        method: req.method(),
        headers: req.headers(),
      });
    }
  });

  const crxResponses: any[] = [];
  crxPage.on("response", async (res) => {
    if (res.url().includes("device/code")) {
      let bodyText = "";
      try {
        bodyText = await res.text();
      } catch {
        // ignore
      }
      crxResponses.push({
        url: res.url(),
        status: res.status(),
        statusText: res.statusText(),
        headers: res.headers(),
        bodyPreview: bodyText.slice(0, 300),
      });
    }
  });

  const crxConsole: string[] = [];
  crxPage.on("console", (msg) => crxConsole.push(`[${msg.type()}] ${msg.text()}`));

  await crxPage.goto(`chrome-extension://${extId}/popup.html`);
  await crxPage.waitForLoadState("domcontentloaded");

  // Open modal & click sign-in
  await crxPage.locator("#btn-account").click();
  await crxPage.locator("#btn-start-device-auth").click();

  // Wait for retry button to appear (indicating failure)
  await crxPage.locator("#btn-retry-auth").waitFor({ state: "visible", timeout: 10000 });
  await crxPage.screenshot({ path: path.join(evidenceDir, "chromium-device-auth-failure.png") });

  const uiText = await crxPage.locator("#device-auth-container").innerText();

  results.chromium = {
    extId,
    uiText,
    requests: crxRequests,
    responses: crxResponses,
    console: crxConsole,
  };

  await crxContext.close();

  fs.writeFileSync(path.join(evidenceDir, "captured_traces.json"), JSON.stringify(results, null, 2), "utf8");
  console.info("Captured traces written to", path.join(evidenceDir, "captured_traces.json"));
}

runAudit().catch(console.error);
