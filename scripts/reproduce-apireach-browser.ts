import { chromium, firefox } from "@playwright/test";
import path from "node:path";
import fs from "node:fs";

const evidenceDir = path.resolve(process.cwd(), "docs", "agent", "evidence", "apireach");
fs.mkdirSync(evidenceDir, { recursive: true });

async function reproduce() {
  const results: any = {
    timestamp: new Date().toISOString(),
    firefox: {},
    chromium: {},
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
      "https://api.genioussonu.me/healthz",
      "https://api.genioussonu.me/api/auth/device/code",
      "https://app.genioussonu.me/healthz",
      "https://app.genioussonu.me/api/auth/device/code",
    ];
    const log: any[] = [];
    for (const url of urls) {
      try {
        const res = await fetch(url, {
          method: url.includes("/code") ? "POST" : "GET",
          headers: { "Content-Type": "application/json" },
          body: url.includes("/code") ? JSON.stringify({ codeChallenge: "test", clientName: "Firefox" }) : undefined,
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

  // 2. Chromium Evaluation
  console.info("Evaluating in Chromium...");
  const crBrowser = await chromium.launch({ headless: true });
  const crContext = await crBrowser.newContext();
  const crPage = await crContext.newPage();

  const crConsole: string[] = [];
  crPage.on("console", (msg) => crConsole.push(`[${msg.type()}] ${msg.text()}`));

  await crPage.goto("about:blank");
  const crEval = await crPage.evaluate(async () => {
    const urls = [
      "https://api.genioussonu.me/healthz",
      "https://api.genioussonu.me/api/auth/device/code",
      "https://app.genioussonu.me/healthz",
      "https://app.genioussonu.me/api/auth/device/code",
    ];
    const log: any[] = [];
    for (const url of urls) {
      try {
        const res = await fetch(url, {
          method: url.includes("/code") ? "POST" : "GET",
          headers: { "Content-Type": "application/json" },
          body: url.includes("/code") ? JSON.stringify({ codeChallenge: "test", clientName: "Chromium" }) : undefined,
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

  results.chromium = {
    eval: crEval,
    console: crConsole,
  };
  await crBrowser.close();

  fs.writeFileSync(
    path.join(evidenceDir, "browser_reproduction.json"),
    JSON.stringify(results, null, 2)
  );
  console.info("Saved browser reproduction evidence to docs/agent/evidence/apireach/browser_reproduction.json");
}

reproduce().catch(console.error);

