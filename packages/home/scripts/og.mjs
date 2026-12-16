#!/usr/bin/env node
/**
 * Renders the 1200x630 social card (public/og/kuracode.png) from HTML with the site's own fonts and marks.
 * Re-run after changing the headline:  KURA_E2E_CHROMIUM=<chrome path> node scripts/og.mjs
 */
import { chromium } from "@playwright/test";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
// Inlined: a page made with setContent() may not load file:// fonts.
const font = (name) => `data:font/woff2;base64,${readFileSync(join(here, "../node_modules/@fontsource/inter/files", name)).toString("base64")}`;
const logo = readFileSync(join(here, "../../../brand/source/kuracode-icon.svg"), "utf8").replace(/<svg /, '<svg width="132" height="105" ');
const wefik = `<svg width="40" height="23" viewBox="0 0 155.41 89.43"><path fill="#A3E635" d="M116.72,89.43l-1.61-0.92L75.3,65.68L37.2,86.14c-1.91,1.02-4.28,0.16-5.08-1.85L9.34,27.6L0.28,5.05C-1.11,1.59,3-1.46,5.91,0.86L60.8,44.65L82.4,61.87l32.83,26.37L116.72,89.43z"/><path fill="#51731A" d="M149.72,0.47c3.21-1.73,6.81,1.56,5.37,4.92l-13.3,31l-19.48,47.96c-0.99,2.44-4.08,3.19-6.08,1.48L91.49,64.67l-23.72-20.2L149.72,0.47z"/></svg>`;

const html = `<!doctype html><html><head><style>
@font-face { font-family: Inter; font-weight: 700; src: url(${font("inter-latin-700-normal.woff2")}); }
@font-face { font-family: Inter; font-weight: 500; src: url(${font("inter-latin-500-normal.woff2")}); }
* { margin: 0; box-sizing: border-box; }
body { width: 1200px; height: 630px; background: #0c0d10; color: #f1f5f9; font-family: Inter; position: relative; overflow: hidden; }
.grid { position: absolute; inset: 0; background:
  linear-gradient(to right, rgba(255,255,255,.04) 1px, transparent 1px) 0 0 / 60px 60px,
  linear-gradient(to bottom, rgba(255,255,255,.04) 1px, transparent 1px) 0 0 / 60px 60px;
  -webkit-mask-image: radial-gradient(ellipse 80% 80% at 75% 30%, #000 25%, transparent 75%); }
.rib { position: absolute; inset: 0; }
.rib path { stroke: rgba(0,185,108,.18); stroke-width: 40; fill: none; }
.wrap { position: absolute; inset: 72px 80px; display: flex; flex-direction: column; }
h1 { font-size: 74px; line-height: 1.04; letter-spacing: -0.045em; margin-top: 38px; max-width: 900px; }
h1 span { color: #08e88a; }
p { margin-top: 22px; font-size: 27px; font-weight: 500; color: #a3b0c2; }
.foot { margin-top: auto; display: flex; align-items: center; justify-content: space-between; font-size: 22px; font-weight: 500; color: #a3b0c2; }
.w { display: flex; align-items: center; gap: 12px; }
</style></head><body>
<div class="grid"></div>
<svg class="rib" viewBox="0 0 1200 630"><path d="M780 -40 L1260 380"/><path d="M850 -40 L1330 380"/><path d="M720 700 L1060 400"/></svg>
<div class="wrap">
  ${logo}
  <h1>Save code from any page.<br><span>Keep where it came from.</span></h1>
  <p>Free browser extension for Chrome, Edge and Firefox</p>
  <div class="foot"><span>kuracode.wefik.world</span><span class="w">${wefik}a Wefik product</span></div>
</div></body></html>`;

const browser = await chromium.launch({ executablePath: process.env.KURA_E2E_CHROMIUM || undefined });
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await page.setContent(html, { waitUntil: "networkidle" });
await page.evaluate("document.fonts.ready");
await page.screenshot({ path: join(here, "../public/og/kuracode.png") });
await browser.close();
console.info("[og] wrote public/og/kuracode.png");
