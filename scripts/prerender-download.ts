#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { getAppUrls } from "../packages/config/src/index.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const root = path.resolve(__dirname, "..");
const distDir = path.join(root, "packages/web/dist");
const indexPath = path.join(distDir, "index.html");

const urls = getAppUrls();
const rootPkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
const version = rootPkg.version;

if (!fs.existsSync(indexPath)) {
  console.error("Error: packages/web/dist/index.html not found. Run vite build first.");
  process.exit(1);
}

const baseHtml = fs.readFileSync(indexPath, "utf8");

const structuredData = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  "name": "KuraCode",
  "operatingSystem": "All",
  "applicationCategory": "DeveloperApplication",
  "softwareVersion": version,
  "offers": {
    "@type": "Offer",
    "price": "0",
    "priceCurrency": "USD",
  },
  "url": urls.downloadUrl,
};

let prerendered = baseHtml
  .replace(/<title>.*?<\/title>/, "<title>Download KuraCode</title>")
  .replace(
    /<meta\s+name="description"\s+content=".*?"\s*\/>/,
    '<meta name="description" content="Download the KuraCode browser extension for Chrome, Microsoft Edge, and Firefox. Offline-first code snippet manager and workspace." />'
  )
  .replace(
    /<meta\s+property="og:title"\s+content=".*?"\s*\/>/,
    '<meta property="og:title" content="Download KuraCode" />'
  )
  .replace(
    /<meta\s+property="og:description"\s+content=".*?"\s*\/>/,
    '<meta property="og:description" content="Download the KuraCode browser extension for Chrome, Microsoft Edge, and Firefox. Offline-first code snippet manager and workspace." />'
  )
  .replace(
    /<meta\s+name="twitter:title"\s+content=".*?"\s*\/>/,
    '<meta name="twitter:title" content="Download KuraCode" />'
  )
  .replace(
    /<meta\s+name="twitter:description"\s+content=".*?"\s*\/>/,
    '<meta name="twitter:description" content="Download the KuraCode browser extension for Chrome, Microsoft Edge, and Firefox. Offline-first code snippet manager and workspace." />'
  );

// Inject canonical & JSON-LD
const headTags = `
    <link rel="canonical" href="${urls.downloadUrl}" />
    <script type="application/ld+json">
${JSON.stringify(structuredData, null, 2)}
    </script>
  </head>`;
prerendered = prerendered.replace("</head>", headTags);

// Inject pre-rendered semantic content into #root
const prerenderedBody = `
<div class="download-page-root" style="min-height: 100vh; background-color: var(--bg-app, #0c0d10); color: var(--text-primary, #f1f5f9); font-family: Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; padding: 32px 16px; line-height: 1.5;">
  <main style="max-width: 760px; margin: 0 auto;">
    <header style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 48px; border-bottom: 1px solid var(--border-subtle, rgba(255,255,255,0.08)); padding-bottom: 16px;">
      <div style="display: flex; align-items: center; gap: 12px;">
        <img src="/favicon.svg" alt="KuraCode Logo" width="28" height="28" style="display: block;" />
        <span style="font-weight: 600; fontSize: 16px; letter-spacing: -0.01em;">KuraCode</span>
      </div>
      <a href="/" style="padding: 8px 14px; border-radius: 6px; border: 1px solid var(--border-default, rgba(255,255,255,0.14)); color: var(--text-secondary, #94a3b8); font-size: 13px; font-weight: 500; text-decoration: none;">Open workspace</a>
    </header>

    <section style="margin-bottom: 40px;">
      <h1 style="font-size: 28px; font-weight: 700; margin: 0 0 8px 0; letter-spacing: -0.02em;">Download KuraCode</h1>
      <p style="font-size: 15px; color: var(--text-secondary, #94a3b8); margin: 0; max-width: 580px;">The offline-first snippet manager and workspace for modern web development.</p>
    </section>

    <section aria-label="Available browsers" style="background: var(--bg-surface, #14171c); border: 1px solid var(--border-subtle, rgba(255,255,255,0.08)); border-radius: 8px; margin-bottom: 20px; overflow: hidden;">
      <div style="display: flex; align-items: center; justify-content: space-between; padding: 16px 20px; border-bottom: 1px solid var(--border-subtle, rgba(255,255,255,0.08));">
        <div>
          <div style="font-weight: 600; font-size: 14px;">Google Chrome</div>
          <div style="font-size: 12px; color: var(--text-secondary, #94a3b8);">Chrome Web Store</div>
        </div>
        <span style="display: inline-block; padding: 4px 10px; border-radius: 4px; background: rgba(255, 255, 255, 0.08); color: var(--text-secondary, #94a3b8); font-size: 12px; font-weight: 500;">Coming soon</span>
      </div>
      <div style="display: flex; align-items: center; justify-content: space-between; padding: 16px 20px; border-bottom: 1px solid var(--border-subtle, rgba(255,255,255,0.08));">
        <div>
          <div style="font-weight: 600; font-size: 14px;">Microsoft Edge</div>
          <div style="font-size: 12px; color: var(--text-secondary, #94a3b8);">Edge Add-ons</div>
        </div>
        <span style="display: inline-block; padding: 4px 10px; border-radius: 4px; background: rgba(255, 255, 255, 0.08); color: var(--text-secondary, #94a3b8); font-size: 12px; font-weight: 500;">Coming soon</span>
      </div>
      <div style="display: flex; align-items: center; justify-content: space-between; padding: 16px 20px;">
        <div>
          <div style="font-weight: 600; font-size: 14px;">Mozilla Firefox</div>
          <div style="font-size: 12px; color: var(--text-secondary, #94a3b8);">Firefox Add-ons</div>
        </div>
        <span style="display: inline-block; padding: 4px 10px; border-radius: 4px; background: rgba(255, 255, 255, 0.08); color: var(--text-secondary, #94a3b8); font-size: 12px; font-weight: 500;">Coming soon</span>
      </div>
    </section>

    <p style="font-size: 13px; color: var(--text-secondary, #94a3b8); margin: 0 0 32px 4px;">For Brave, Opera, Vivaldi, and Arc, use the Chrome version. Safari: Planned.</p>

    <section aria-label="Version information" style="display: flex; flex-wrap: wrap; align-items: center; gap: 20px; padding: 12px 16px; background: var(--bg-surface, #14171c); border: 1px solid var(--border-subtle, rgba(255,255,255,0.08)); border-radius: 6px; font-size: 12px; color: var(--text-secondary, #94a3b8); margin-bottom: 32px;">
      <div><span style="color: var(--text-secondary, #94a3b8); margin-right: 6px;">Version</span><span style="color: var(--text-primary, #f1f5f9); font-weight: 500;">v0.3.0</span></div>
      <div><span style="color: var(--text-secondary, #94a3b8); margin-right: 6px;">Release date</span><span style="color: var(--text-primary, #f1f5f9);">November 2026</span></div>
      <div><span style="color: var(--text-secondary, #94a3b8); margin-right: 6px;">Compatibility</span><span>Chromium 114+, Firefox 115+</span></div>
      <div style="margin-left: auto;"><a href="${urls.changelogUrl}" target="_blank" rel="noreferrer" style="color: var(--brand-primary, #00b96c); text-decoration: none; font-weight: 500;">What's new</a></div>
    </section>

    <section aria-label="Privacy and storage guarantees" style="border-top: 1px solid var(--border-subtle, rgba(255,255,255,0.08)); padding-top: 24px; margin-bottom: 32px;">
      <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 16px;">
        <div>
          <div style="font-weight: 600; font-size: 13px; margin-bottom: 4px;">Works offline</div>
          <div style="font-size: 12px; color: var(--text-secondary, #94a3b8);">Runs locally on your device with no mandatory account creation.</div>
        </div>
        <div>
          <div style="font-weight: 600; font-size: 13px; margin-bottom: 4px;">Private by default</div>
          <div style="font-size: 12px; color: var(--text-secondary, #94a3b8);">Nothing leaves your machine unless you explicitly turn on cloud sync or sharing.</div>
        </div>
        <div>
          <div style="font-weight: 600; font-size: 13px; margin-bottom: 4px;">No advertising</div>
          <div style="font-size: 12px; color: var(--text-secondary, #94a3b8);">Zero ad trackers, tracking cookies, or commercial telemetry scripts.</div>
        </div>
      </div>
    </section>

    <section aria-label="Manual tester builds" style="margin-bottom: 48px;">
      <details style="background: var(--bg-surface, #14171c); border: 1px solid var(--border-subtle, rgba(255,255,255,0.08)); border-radius: 6px; padding: 12px 16px; font-size: 13px;">
        <summary style="font-weight: 500; cursor: pointer; color: var(--text-secondary, #94a3b8); outline: none;">Manual install for testers (v${version})</summary>
        <div style="margin-top: 16px; padding-top: 16px; border-top: 1px solid var(--border-subtle, rgba(255,255,255,0.08));">
          <p style="margin: 0 0 16px 0; font-size: 12px; color: var(--text-secondary, #94a3b8);">For testing only. Sideloaded extensions do not update automatically.</p>
          <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 12px; margin-bottom: 16px;">
            <div style="padding: 12px; background: var(--bg-app, #0c0d10); border: 1px solid var(--border-default, rgba(255,255,255,0.14)); border-radius: 6px;">
              <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
                <span style="font-weight: 600; font-size: 13px;">Chrome / Brave</span>
                <a href="/downloads/kuracode-chrome-${version}.zip" download style="color: var(--brand-primary, #00b96c); text-decoration: none; font-size: 12px; font-weight: 500;">Download ZIP</a>
              </div>
              <div style="font-size: 11px; font-family: monospace; color: var(--text-secondary, #94a3b8); word-break: break-all;">v${version} MV3 Production Package</div>
            </div>
            <div style="padding: 12px; background: var(--bg-app, #0c0d10); border: 1px solid var(--border-default, rgba(255,255,255,0.14)); border-radius: 6px;">
              <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
                <span style="font-weight: 600; font-size: 13px;">Microsoft Edge</span>
                <a href="/downloads/kuracode-edge-${version}.zip" download style="color: var(--brand-primary, #00b96c); text-decoration: none; font-size: 12px; font-weight: 500;">Download ZIP</a>
              </div>
              <div style="font-size: 11px; font-family: monospace; color: var(--text-secondary, #94a3b8); word-break: break-all;">v${version} MV3 Production Package</div>
            </div>
            <div style="padding: 12px; background: var(--bg-app, #0c0d10); border: 1px solid var(--border-default, rgba(255,255,255,0.14)); border-radius: 6px;">
              <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
                <span style="font-weight: 600; font-size: 13px;">Firefox Developer / Nightly</span>
                <a href="/downloads/kuracode-firefox-${version}.zip" download style="color: var(--brand-primary, #00b96c); text-decoration: none; font-size: 12px; font-weight: 500;">Download ZIP</a>
              </div>
              <div style="font-size: 11px; font-family: monospace; color: var(--text-secondary, #94a3b8); word-break: break-all;">v${version} MV3 Production Package</div>
            </div>
          </div>
        </div>
      </details>
    </section>

    <footer style="border-top: 1px solid var(--border-subtle, rgba(255,255,255,0.08)); padding-top: 24px; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 16px; font-size: 12px; color: var(--text-secondary, #94a3b8);">
      <div>&copy; ${new Date().getFullYear()} KuraCode. All rights reserved.</div>
      <div style="display: flex; gap: 16px;">
        <a href="${urls.installUrl}" target="_blank" rel="noreferrer" style="color: var(--text-secondary, #94a3b8); text-decoration: none;">Install guide</a>
        <a href="${urls.privacyUrl}" target="_blank" rel="noreferrer" style="color: var(--text-secondary, #94a3b8); text-decoration: none;">Privacy</a>
        <a href="${urls.termsUrl}" target="_blank" rel="noreferrer" style="color: var(--text-secondary, #94a3b8); text-decoration: none;">Terms</a>
        <a href="${urls.supportUrl}" target="_blank" rel="noreferrer" style="color: var(--text-secondary, #94a3b8); text-decoration: none;">Support</a>
      </div>
    </footer>
  </main>
</div>
`;

prerendered = prerendered.replace('<div id="root"></div>', `<div id="root">${prerenderedBody}</div>`);

// Write to dist/download/index.html and dist/download.html
const downloadDir = path.join(distDir, "download");
fs.mkdirSync(downloadDir, { recursive: true });
fs.writeFileSync(path.join(downloadDir, "index.html"), prerendered, "utf8");
fs.writeFileSync(path.join(distDir, "download.html"), prerendered, "utf8");

console.info("✔ Pre-rendered /download page created at dist/download/index.html and dist/download.html");
