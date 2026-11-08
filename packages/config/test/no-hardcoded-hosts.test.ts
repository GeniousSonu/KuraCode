import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, "../../..");

function findFiles(dir: string, ext = [".ts", ".tsx", ".js", ".mjs"]): string[] {
  let results: string[] = [];
  if (!fs.existsSync(dir)) return results;
  const list = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of list) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name !== "node_modules" && entry.name !== "dist" && entry.name !== ".output") {
        results = results.concat(findFiles(fullPath, ext));
      }
    } else if (ext.some((e) => entry.name.endsWith(e))) {
      results.push(fullPath);
    }
  }
  return results;
}

describe("Config-Driven Host Invariant (KURACODE-HOST-SPLIT-001)", () => {
  it("ensures zero hard-coded genioussonu.me hostnames exist in package source code outside config", () => {
    const packagesToCheck = [
      path.join(repoRoot, "packages/web/src"),
      path.join(repoRoot, "packages/extension/src"),
      path.join(repoRoot, "packages/api/src"),
      path.join(repoRoot, "packages/adapters/src"),
    ];

    const violations: { file: string; line: number; text: string }[] = [];

    for (const pkgDir of packagesToCheck) {
      const files = findFiles(pkgDir);
      for (const file of files) {
        const content = fs.readFileSync(file, "utf8");
        const lines = content.split("\n");
        lines.forEach((line, index) => {
          if (line.includes("genioussonu.me")) {
            violations.push({
              file: path.relative(repoRoot, file),
              line: index + 1,
              text: line.trim(),
            });
          }
        });
      }
    }

    if (violations.length > 0) {
      console.error("Detected hard-coded genioussonu.me hostnames in source code:", violations);
    }

    expect(violations).toEqual([]);
  });
});

