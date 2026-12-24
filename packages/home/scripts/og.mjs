#!/usr/bin/env node
/**
 * Renders the 1200x630 social card (public/og/kuracode.png) from HTML with the site's own fonts and shapes.
 * Re-run after changing the headline:  KURA_E2E_CHROMIUM=<chrome path> node scripts/og.mjs
 */
import { chromium } from "@playwright/test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const file = (path) => fileURLToPath(new URL(path, import.meta.url));
// Inlined: a page made with setContent() may not load file:// fonts.
const font = (path) => `data:font/woff2;base64,${readFileSync(file(path)).toString("base64")}`;
const logo = readFileSync(file("../../../brand/source/kuracode-icon.svg"), "utf8").replace(/<svg /, '<svg width="50" height="40" ');

const html = `<!doctype html><html><head><style>
@font-face { font-family: Hubot; font-weight: 200 900; font-stretch: 75% 125%; src: url(${font("../node_modules/@fontsource-variable/hubot-sans/files/hubot-sans-latin-wdth-normal.woff2")}); }
* { margin: 0; box-sizing: border-box; }
body { position: relative; width: 1200px; height: 630px; overflow: hidden; background: #0be088; color: #05140d; font-family: Hubot; -webkit-font-smoothing: antialiased; }
.brand { position: absolute; left: 64px; top: 56px; display: flex; align-items: center; gap: 14px; padding: 13px 22px 13px 18px; border-radius: 14px; background: #fff; font-size: 27px; font-weight: 760; font-stretch: 112%; letter-spacing: -0.01em; }
h1 { position: absolute; left: 62px; top: 190px; font-size: 93px; font-weight: 840; font-stretch: 118%; line-height: 0.98; letter-spacing: -0.035em; white-space: nowrap; }
p { position: absolute; left: 66px; bottom: 58px; font-size: 27px; font-weight: 560; line-height: 1.4; }
.big { position: absolute; right: -168px; top: 91px; width: 560px; overflow: visible; }
</style></head><body>
<svg class="big" viewBox="-430 -350 860 700" fill="none">
  <path d="M-100 -310 L-400 0 L-100 310 M100 -310 L400 0 L100 310" stroke="#fff" stroke-width="92" stroke-miterlimit="8" />
  <path d="M0 -232 L232 0 L0 232 L-232 0 Z" fill="#05140d" />
  <path d="M-82 -58 H36 M-82 0 H126 M-42 58 H76" stroke="#0be088" stroke-width="30" />
</svg>
<div class="brand">${logo}KuraCode</div>
<h1>Keep the<br>code you’ll<br>need again</h1>
<p>Save it from any page, with its source.<br>Free, offline, no account. kuracode.wefik.world</p>
</body></html>`;

const browser = await chromium.launch({ executablePath: process.env.KURA_E2E_CHROMIUM || undefined });
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await page.setContent(html, { waitUntil: "networkidle" });
await page.evaluate("document.fonts.ready");
await page.screenshot({ path: file("../public/og/kuracode.png") });
await browser.close();
console.info("[og] wrote public/og/kuracode.png");
