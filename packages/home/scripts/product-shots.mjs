/* global document */
/**
 * Photographs the real interface (packages/ui with its sample snippets) for the pictures on this site
 * and in the README. Run it after the interface changes: pnpm --filter @kuracode/home shots
 *
 * KURA_E2E_CHROMIUM points at a Chromium when Playwright's own isn't installed.
 */
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const ui = fileURLToPath(new URL("../../ui/", import.meta.url));
const { createServer } = await import(createRequire(`${ui}package.json`).resolve("vite"));
const sharp = createRequire(new URL("../../../package.json", import.meta.url))("sharp");
const out = fileURLToPath(new URL("../src/assets/product/", import.meta.url));
mkdirSync(out, { recursive: true });

const SHOTS = [
  { name: "library", width: 1280, height: 800, open: "Retry with exponential backoff" },
  { name: "popup", width: 400, height: 600, query: "surface=popup" },
  { name: "phone", width: 390, height: 720, touch: true, open: "Debounce with trailing call" },
];

const server = await createServer({ root: `${ui}dev-harness`, configFile: `${ui}dev-harness/vite.config.ts`, server: { port: 5184 }, logLevel: "error" });
await server.listen();
const browser = await chromium.launch({ executablePath: process.env.KURA_E2E_CHROMIUM || undefined });
for (const { name, width, height, touch = false, query = "", open } of SHOTS) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 2, hasTouch: touch, reducedMotion: "reduce" });
  await page.goto(`http://localhost:5184/?theme=dark&${query}`);
  await page.locator("[data-row]").first().waitFor();
  if (open) await page.locator("[data-row]", { hasText: open }).click();
  await page.mouse.move(width - 4, height - 4);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(300);
  await sharp(await page.screenshot()).webp({ lossless: true }).toFile(`${out}${name}.webp`);
  await page.close();
}
await browser.close();
await server.close();
process.exit();
