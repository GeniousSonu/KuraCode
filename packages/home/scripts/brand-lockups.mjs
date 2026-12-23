#!/usr/bin/env node
/**
 * Generates the logo lockups in brand/lockups/ (committed): the mark plus the "KuraCode" wordmark, and the
 * "a Wefik product" endorsement, as outlined SVG (no font needed to open them) and transparent PNG.
 * Re-run after changing the mark or wordmark:  KURA_E2E_CHROMIUM=<chrome path> node scripts/brand-lockups.mjs
 */
import { chromium } from "@playwright/test";
import opentype from "opentype.js";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "../../..");
const out = join(root, "brand/lockups");
const fontFile = (w) => join(here, "../node_modules/@fontsource/inter/files", `inter-latin-${w}-normal.woff`);
const load = (w) => { const b = readFileSync(fontFile(w)); return opentype.parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
const bold = load(700);
const medium = load(500);

// The mark's artwork (gradients + ribbons), from the brand source, with ids made unique per lockup.
const markSvg = readFileSync(join(root, "brand/source/kuracode-icon.svg"), "utf8");
const markBody = (prefix) =>
  markSvg
    .slice(markSvg.indexOf(">") + 1, markSvg.lastIndexOf("</svg>"))
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/id="(\w+)"/g, `id="${prefix}$1"`)
    .replace(/url\(#(\w+)\)/g, `url(#${prefix}$1)`)
    .trim();
const MARK_VIEWBOX = { x: 467, y: 36, w: 1037, h: 826 }; // tight bounds of the artwork

const WEFIK_PATHS = `<path fill="#A3E635" d="M116.72,89.43l-1.61-0.92L75.3,65.68L37.2,86.14c-1.91,1.02-4.28,0.16-5.08-1.85L9.34,27.6L0.28,5.05C-1.11,1.59,3-1.46,5.91,0.86L60.8,44.65L82.4,61.87l32.83,26.37L116.72,89.43z"/><path fill="#51731A" d="M149.72,0.47c3.21-1.73,6.81,1.56,5.37,4.92l-13.3,31l-19.48,47.96c-0.99,2.44-4.08,3.19-6.08,1.48L91.49,64.67l-23.72-20.2L149.72,0.47z"/>`;

/** Outlined text: path data and advance width at `size`, with kerning and tracking (in em). */
function outline(font, text, size, tracking) {
  let x = 0;
  const parts = [];
  const glyphs = font.stringToGlyphs(text);
  glyphs.forEach((g, i) => {
    parts.push(g.getPath(x, 0, size).toPathData(2));
    const last = i === glyphs.length - 1;
    const kern = last ? 0 : font.getKerningValue(g, glyphs[i + 1]);
    x += ((g.advanceWidth + kern) / font.unitsPerEm) * size + (last ? 0 : tracking * size);
  });
  return { d: parts.join(""), width: x };
}

const H = 100; // mark height in lockup units
const markW = (H * MARK_VIEWBOX.w) / MARK_VIEWBOX.h;
const capHeight = (size, font) => (font.tables.os2.sCapHeight / font.unitsPerEm) * size;

function logoLockup(textColor, prefix) {
  const size = (0.56 * H) / (bold.tables.os2.sCapHeight / bold.unitsPerEm);
  const word = outline(bold, "KuraCode", size, -0.025);
  const gap = 0.3 * H;
  const baseline = H / 2 + capHeight(size, bold) / 2;
  const width = markW + gap + word.width;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width.toFixed(2)} ${H}" width="${Math.round(width * 2)}" height="${H * 2}" role="img" aria-label="KuraCode">
<svg x="0" y="0" width="${markW.toFixed(2)}" height="${H}" viewBox="${MARK_VIEWBOX.x} ${MARK_VIEWBOX.y} ${MARK_VIEWBOX.w} ${MARK_VIEWBOX.h}">${markBody(prefix)}</svg>
<path transform="translate(${(markW + gap).toFixed(2)} ${baseline.toFixed(2)})" fill="${textColor}" d="${word.d}"/>
</svg>\n`;
  return { svg, width, height: H };
}

function endorsedLockup(textColor, subColor, lineColor, prefix) {
  const logo = logoLockup(textColor, prefix);
  const inner = logo.svg.slice(logo.svg.indexOf(">") + 1, logo.svg.lastIndexOf("</svg>"));
  const gap = 0.34 * H;
  const wefikH = 0.3 * H;
  const wefikW = (wefikH * 155.41) / 89.43;
  const size = (0.22 * H) / (medium.tables.os2.sCapHeight / medium.unitsPerEm);
  const sub = outline(medium, "a Wefik product", size, -0.005);
  const x0 = logo.width + gap;
  const textX = x0 + gap + wefikW + 0.12 * H;
  const width = textX + sub.width;
  const baseline = H / 2 + capHeight(size, medium) / 2;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width.toFixed(2)} ${H}" width="${Math.round(width * 2)}" height="${H * 2}" role="img" aria-label="KuraCode, a Wefik product">
${inner.trim()}
<rect x="${x0.toFixed(2)}" y="${(0.2 * H).toFixed(2)}" width="1.5" height="${(0.6 * H).toFixed(2)}" fill="${lineColor}"/>
<svg x="${(x0 + gap).toFixed(2)}" y="${((H - wefikH) / 2).toFixed(2)}" width="${wefikW.toFixed(2)}" height="${wefikH.toFixed(2)}" viewBox="0 0 155.41 89.43">${WEFIK_PATHS}</svg>
<path transform="translate(${textX.toFixed(2)} ${baseline.toFixed(2)})" fill="${subColor}" d="${sub.d}"/>
</svg>\n`;
  return { svg, width, height: H };
}

const markOnly = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${MARK_VIEWBOX.x} ${MARK_VIEWBOX.y} ${MARK_VIEWBOX.w} ${MARK_VIEWBOX.h}" role="img" aria-label="KuraCode">${markBody("k")}</svg>\n`;

const files = {
  "kuracode-logo-on-dark.svg": logoLockup("#F1F5F9", "d"),
  "kuracode-logo-on-light.svg": logoLockup("#0C0D10", "l"),
  "kuracode-wefik-on-dark.svg": endorsedLockup("#F1F5F9", "#A3B0C2", "rgba(255,255,255,0.22)", "d"),
  "kuracode-wefik-on-light.svg": endorsedLockup("#0C0D10", "#4B5565", "rgba(12,13,16,0.22)", "l"),
};

mkdirSync(out, { recursive: true });
for (const [name, f] of Object.entries(files)) writeFileSync(join(out, name), f.svg);
writeFileSync(join(out, "kuracode-mark.svg"), markOnly);

// Transparent PNGs rendered from those SVGs.
const browser = await chromium.launch({ executablePath: process.env.KURA_E2E_CHROMIUM || undefined });
const page = await browser.newPage();
async function png(svg, width, height, file) {
  await page.setViewportSize({ width, height });
  const sized = svg.replace(/^<svg ([^>]*?)width="\d+" height="\d+"/, `<svg $1width="${width}" height="${height}"`);
  await page.setContent(`<html><body style="margin:0;background:transparent">${sized}</body></html>`);
  await page.screenshot({ path: join(out, file), omitBackground: true, clip: { x: 0, y: 0, width, height } });
}
for (const [name, f] of Object.entries(files)) {
  const w = 2400;
  await png(f.svg, w, Math.round((w * f.height) / f.width), name.replace(".svg", ".png"));
}
for (const size of [256, 512, 1024]) {
  const h = Math.round((size * MARK_VIEWBOX.h) / MARK_VIEWBOX.w);
  await png(markOnly.replace("<svg ", '<svg width="1" height="1" '), size, h, `kuracode-mark-${size}.png`);
}
await browser.close();
console.info("[brand] wrote brand/lockups/");
