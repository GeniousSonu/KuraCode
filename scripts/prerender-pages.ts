#!/usr/bin/env node
/**
 * Writes the document pages (packages/web/src/docs.ts) as plain HTML next to the built web app, with
 * their own titles and descriptions, and the sitemap. They need no JavaScript.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DOCS, DOWNLOAD, docPage, downloadPage } from "../packages/web/src/docs.ts";
import { WEB_APP_VERSION } from "../packages/web/src/version.ts";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dist = path.resolve(process.argv[2] ?? path.join(root, "packages/web/dist"));
const ORIGIN = "https://app.genioussonu.me";
const app = fs.readFileSync(path.join(dist, "index.html"), "utf8");
const attribute = (text: string) => text.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

/** Fails loudly when index.html changes in a way that would leave a page with the wrong title. */
function swap(html: string, pattern: RegExp, value: string): string {
  if (!pattern.test(html)) throw new Error(`index.html has nothing matching ${pattern}`);
  return html.replace(pattern, () => value);
}

function write(url: string, page: { title: string; description: string }, body: string, data?: object): void {
  const title = attribute(`${page.title} · KuraCode`);
  const description = attribute(page.description);
  let html = app.replace(/\s*<script type="module"[\s\S]*?<\/script>/g, "").replace(/\s*<link rel="modulepreload"[^>]*>/g, "").replace(/\s*<noscript>[\s\S]*?<\/noscript>/, "");
  html = swap(html, /<title>[^<]*<\/title>/, `<title>${title}</title>`);
  for (const name of ['name="description"', 'property="og:description"', 'name="twitter:description"']) html = swap(html, new RegExp(`<meta\\s+${name}\\s+content="[^"]*"\\s*/?>`), `<meta ${name} content="${description}" />`);
  for (const name of ['property="og:title"', 'name="twitter:title"']) html = swap(html, new RegExp(`<meta\\s+${name}\\s+content="[^"]*"\\s*/?>`), `<meta ${name} content="${title}" />`);
  html = swap(html, /<meta property="og:url" content="[^"]*" \/>/, `<meta property="og:url" content="${ORIGIN}${url}" />`);
  html = swap(html, /<link rel="canonical" href="[^"]*" \/>/, `<link rel="canonical" href="${ORIGIN}${url}" />`);
  if (data) html = html.replace("</head>", () => `  <script type="application/ld+json">${JSON.stringify(data)}</script>\n  </head>`);
  html = swap(html, /<div id="root"><\/div>/, `<div id="root">${body}</div>`);
  fs.mkdirSync(path.join(dist, url), { recursive: true });
  fs.writeFileSync(path.join(dist, url, "index.html"), html);
}

for (const [url, doc] of Object.entries(DOCS)) write(url, doc, docPage(url, fs.readFileSync(path.join(root, doc.file), "utf8")));
write("/download", DOWNLOAD, downloadPage(), {
  "@context": "https://schema.org", "@type": "SoftwareApplication", name: "KuraCode", applicationCategory: "DeveloperApplication", operatingSystem: "Chromium 114+, Firefox 115+", softwareVersion: WEB_APP_VERSION,
  description: "A code snippet library for the browser that works offline and without an account.", url: `${ORIGIN}/download`, offers: { "@type": "Offer", price: "0", priceCurrency: "USD" }, publisher: { "@type": "Organization", name: "Wefik", url: "https://wefik.world" },
});

const urls = ["/", "/download", ...Object.keys(DOCS)];
fs.writeFileSync(path.join(dist, "sitemap.xml"), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `  <url><loc>${ORIGIN}${u}</loc></url>`).join("\n")}\n</urlset>\n`);
console.info(`Wrote ${urls.length - 1} document pages and the sitemap to ${path.relative(root, dist)}`);
