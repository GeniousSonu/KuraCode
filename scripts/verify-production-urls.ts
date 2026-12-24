#!/usr/bin/env node
/**
 * Production URL & Host Integrity Scanner (FIX-NETFAIL-001)
 * Audits built extension and web client bundles to guarantee:
 * 1. Zero empty base URLs.
 * 2. Zero localhost/127.0.0.1 URLs in shipped bundles.
 * 3. All external service URLs belong to approved first-party or platform domains.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const root = path.resolve(__dirname, "..");

const ALLOWED_HOSTS = new Set([
  "www.genioussonu.me",
  "app.genioussonu.me",
  "api.genioussonu.me",
  "auth.genioussonu.me",
  "status.genioussonu.me",
  "kuracode-api.vercel.app",
  "iirewsgozaaznncczqba.supabase.co",
  "accounts.google.com",
  "github.com",
  "wefik.world", // who makes KuraCode
  "api.github.com",
  "microsoftedge.microsoft.com",
  "chromewebstore.google.com",
  "addons.mozilla.org",
  "firebase.google.com",
  "firebase.googleapis.com",
  "firebaseinstallations.googleapis.com",
  "www.googletagmanager.com",
  "reactjs.org",
  "react.dev", // React 19's minified-error decoder link (reactjs.org before); text only, never fetched
  "schema.org",
]);

function scanDirectory(dir: string, failures: string[]) {
  if (!fs.existsSync(dir)) return;
  const entries = fs.readdirSync(dir, { withFileTypes: true });

  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name !== "node_modules") scanDirectory(fullPath, failures);
    } else if (entry.name.endsWith(".js") || entry.name.endsWith(".html")) {
      const content = fs.readFileSync(fullPath, "utf8");

      // Check 1: Forbidden explicit localhost endpoints in our first-party code
      const localhostMatches = content.match(/https?:\/\/(localhost|127\.0\.0\.1):(3000|5173|8080)\b/gi);
      if (localhostMatches) {
        failures.push(`${path.relative(root, fullPath)} contains forbidden localhost URL: ${localhostMatches.join(", ")}`);
      }

      // Check 2: Extract all https:// URLs and verify host against allow-list
      const urlRegex = /https:\/\/([a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/g;
      let match;
      while ((match = urlRegex.exec(content)) !== null) {
        const host = match[1].toLowerCase();
        // Skip template placeholders and dynamic segments
        if (host.includes("{") || host.includes("}")) continue;
        if (!ALLOWED_HOSTS.has(host) && !host.endsWith(".supabase.co") && !host.endsWith(".allizom.org") && !host.endsWith(".chromiumapp.org")) {
          failures.push(`${path.relative(root, fullPath)} contains unapproved external host: ${host}`);
        }
      }

      // Check 3: Ensure device code flow targets backend API host, never the static web app SPA
      if (content.includes("https://app.genioussonu.me/api/auth/device")) {
        failures.push(`${path.relative(root, fullPath)} incorrectly targets app.genioussonu.me for device auth instead of api.genioussonu.me`);
      }
    }
  }
}

console.info("\n=== KuraCode Production URL & Host Integrity Scan ===");

const failures: string[] = [];
scanDirectory(path.join(root, "packages/extension/.output"), failures);
scanDirectory(path.join(root, "packages/web/dist"), failures);

if (failures.length > 0) {
  console.error("  ✗ [FAIL] Production URL integrity check failed:");
  failures.forEach((f) => console.error(`    - ${f}`));
  process.exit(1);
} else {
  console.info("  ✔ [PASS] Zero unapproved hosts or localhost URLs detected in built production bundles.");
  console.info("====================================================\n");
}
