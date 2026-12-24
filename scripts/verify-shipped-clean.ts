#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const root = path.resolve(__dirname, "..");

const distDirs = [
  path.join(root, "packages/web/dist"),
  path.join(root, "packages/web/old-address/dist"),
  path.join(root, "packages/home/dist"),
  path.join(root, "packages/extension/.output/chrome-mv3"),
  path.join(root, "packages/extension/.output/edge-mv3"),
  path.join(root, "packages/extension/.output/firefox-mv3"),
];

const forbiddenPatterns = [
  { name: "Repository URL", regex: /github\.com\/(GeniousSonu|WEFIK-INTERNATIONAL)/i },
  { name: "Source Mapping URL", regex: /sourceMappingURL/i },
  { name: "Local Host Path (G:\\)", regex: /G:\\\\Code-Works/i },
  { name: "Local User Path (C:\\Users)", regex: /C:\\\\Users\\\\[A-Za-z0-9_-]+/i },
  { name: "Unix Home Path (/home/)", regex: /\/home\/[A-Za-z0-9_-]+/i },
  { name: "Mock Identity (dev@kuracode.app)", regex: /dev@kuracode\.app/i },
  { name: "Mock Identity (sarah@kuracode.app)", regex: /sarah@kuracode\.app/i },
  { name: "Hardcoded Free Tier Plan Toast", regex: /• Free Tier/i },
  { name: "Hardcoded Dev Localhost URL", regex: /http:\/\/(localhost|127\.0\.0\.1):(3000|5173|8080)/i },
];

console.info("\n=== KuraCode Shipped Bundle Cleanliness Audit ===");
let violations = 0;

function scanDir(dir: string) {
  if (!fs.existsSync(dir)) return;
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      scanDir(fullPath);
    } else if (/\.(js|html|css|json)$/i.test(entry.name)) {
      const content = fs.readFileSync(fullPath, "utf8");
      for (const rule of forbiddenPatterns) {
        if (rule.regex.test(content)) {
          // Exclude manifest schema or test mocks if any
          violations++;
          console.error(`\x1b[31m✗ [LEAK DETECTED] ${path.relative(root, fullPath)}: matches ${rule.name}\x1b[0m`);
        }
      }
    }
  }
}

for (const dir of distDirs) {
  if (fs.existsSync(dir)) {
    scanDir(dir);
  }
}

if (violations > 0) {
  console.error(`\n\x1b[31m[FAIL] Shipped build cleanliness check failed with ${violations} violations.\x1b[0m\n`);
  process.exit(1);
} else {
  console.info("  ✔ [PASS] Zero repository URLs, source maps, or local developer paths detected in shipped bundles.");
  console.info("=================================================");
  process.exit(0);
}
