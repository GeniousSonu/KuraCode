/** Playwright with the real, built extension loaded. */
import { test as base, chromium, type BrowserContext, type Page, type Worker } from "@playwright/test";
import { fileURLToPath } from "node:url";

/** The builds under test. scripts/post-release-smoke.sh points this at the unpacked release files. */
export const OUTPUT = process.env.KURA_E2E_BUILDS ?? fileURLToPath(new URL("../.output/", import.meta.url));
/** Builds that talk to a server on this machine. Kept away from the ones that ship. */
export const LOCAL = fileURLToPath(new URL("../.e2e/", import.meta.url));

/** Chromium's own headless mode runs extensions. KURA_HEADED=1 shows the window; KURA_E2E_CHROMIUM uses an installed browser. */
export async function launch(extension: string, profile = ""): Promise<BrowserContext> {
  const executablePath = process.env.KURA_E2E_CHROMIUM || process.env.CHROME_PATH;
  const context = await chromium.launchPersistentContext(profile, {
    ...(executablePath ? { executablePath } : { channel: "chromium" }),
    headless: false,
    viewport: { width: 1280, height: 800 },
    permissions: ["clipboard-read", "clipboard-write"],
    args: [...(process.env.KURA_HEADED ? [] : ["--headless=new"]), `--disable-extensions-except=${extension}`, `--load-extension=${extension}`],
  });
  context.setDefaultTimeout(10_000);
  return context;
}

/** Installing opens the library in a tab. Closing it leaves the pages under test in front. */
export async function dismissWelcome(context: BrowserContext): Promise<void> {
  const isWelcome = (p: Page) => p.url().includes("sidepanel.html");
  await (context.pages().find(isWelcome) ?? (await context.waitForEvent("page", { predicate: isWelcome }))).close();
}

export const workerOf = async (context: BrowserContext): Promise<Worker> => context.serviceWorkers()[0] ?? (await context.waitForEvent("serviceworker"));

/** What the extension has stored, read the way it writes it. */
export const saved = (worker: Worker) =>
  worker.evaluate(async () => Object.entries(await chrome.storage.local.get(null)).filter(([k]) => /^kura\/[^/]+\/s\//.test(k)).map(([, v]) => v as Record<string, any>));

/** Presses the capture shortcut on whatever page is in front. */
export const pressCapture = (worker: Worker) =>
  worker.evaluate(async () => {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    await chrome.tabs.sendMessage(tab.id!, { kind: "kuracode:capture-selection" });
  });

export const test = base.extend<{ worker: Worker; open: (page: string, size?: { width: number; height: number }) => Promise<Page>; problems: string[] }>({
  // Every test gets a browser profile of its own.
  context: async ({}, use) => {
    const context = await launch(`${OUTPUT}chrome-mv3`);
    await dismissWelcome(context);
    await use(context);
    await context.close();
  },
  worker: async ({ context }, use) => use(await workerOf(context)),
  /** Errors on extension pages. Every test that opens one checks that there were none. */
  problems: async ({}, use) => use([]),
  open: async ({ context, worker, problems }, use) => {
    const id = new URL(worker.url()).host;
    await use(async (name, size = { width: 400, height: 600 }) => {
      const page = await context.newPage();
      page.on("pageerror", (e) => problems.push(`${name}: ${e.message}`));
      page.on("console", (m) => m.type() === "error" && problems.push(`${name}: ${m.text()}`));
      page.on("request", (r) => /^https?:/.test(r.url()) && problems.push(`${name} asked the network for ${r.url()}`));
      await page.setViewportSize(size);
      await page.goto(`chrome-extension://${id}/${name}`);
      return page;
    });
  },
});

export { expect } from "@playwright/test";
