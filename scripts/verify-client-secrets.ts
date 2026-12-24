#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { scanDirectoryForLeakedSecrets } from "@kuracode/config";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const root = path.resolve(__dirname, "..");

const possibleDirs = [
  path.join(root, "packages/extension/.output"),
  path.join(root, "packages/web/dist"),
  path.join(root, "packages/web/old-address/dist"),
  path.join(root, "packages/home/dist"),
];

const dirsToScan = possibleDirs.filter((d) => fs.existsSync(d));

console.info("\n=== KuraCode Client Bundle Secret Leak Audit ===");

let hasLeaks = false;

for (const dir of dirsToScan) {
  const findings = scanDirectoryForLeakedSecrets(dir);
  if (findings.length > 0) {
    hasLeaks = true;
    console.error(`\x1b[31m✗ [LEAK DETECTED] in ${dir}:\x1b[0m`);
    for (const f of findings) {
      console.error(`  - ${f.file}:${f.line} -> ${f.pattern} (snippet: "${f.snippet}")`);
    }
  } else {
    console.info(`  ✔ [PASS] ${dir}: Zero leaked server secrets or private keys detected.`);
  }
}

if (hasLeaks) {
  console.error("\n\x1b[31m[FAIL] Server secrets detected in client bundle! Halting release.\x1b[0m\n");
  process.exit(1);
} else {
  console.info("================================================\nAll client bundle secret hygiene checks PASSED cleanly.\n");
}

