import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const root = path.resolve(__dirname, "..");

console.info("\n=== KuraCode Static Healthz / Readyz Fake File Guard ===");

const forbiddenNames = ["healthz", "readyz"];
const publicDirs = [
  path.join(root, "packages/web/public"),
  path.join(root, "packages/home/public"),
  path.join(root, "packages/home/dist"),
  path.join(root, "packages/web/dist"),
  path.join(root, "packages/api/public"),
  path.join(root, "packages/api/dist"),
];

let violations = 0;

for (const dir of publicDirs) {
  if (!fs.existsSync(dir)) continue;

  for (const name of forbiddenNames) {
    const fullPath = path.join(dir, name);
    if (fs.existsSync(fullPath)) {
      console.error(`✗ [FAIL] Static fake file detected: ${path.relative(root, fullPath)}`);
      console.error(`  Health and readiness endpoints must NEVER be served as static files!`);
      violations++;
    }
  }
}

if (violations > 0) {
  console.error(`\nFound ${violations} static fake health/readiness file(s). Guard FAILED.`);
  process.exit(1);
}

console.info("✔ [PASS] Zero static fake healthz/readyz files detected in public or dist directories.");
console.info("=========================================================\n");

