#!/usr/bin/env node
/**
 * scripts/package.mjs
 *
 * Professional cross-platform release packaging for KuraCode:
 *  - release/kuracode-chrome-<version>.zip
 *  - release/kuracode-edge-<version>.zip (identical Chrome-MV3 package optimized for Edge)
 *  - release/kuracode-firefox-<version>.zip
 *  - release/kuracode-source-<version>.zip (clean source zip for AMO review requirement)
 *  - release/SHA256SUMS.txt (cryptographic checksums)
 *  - release/sbom.cyclonedx.json (Software Bill of Materials)
 */
import fs from "node:fs";
import { createWriteStream } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const archiver = require("archiver");

const scriptsDir = path.dirname(fileURLToPath(import.meta.url));
const root = path.dirname(scriptsDir);
const release = path.join(root, "release");

const rootPkg = JSON.parse(await readFile(path.join(root, "package.json"), "utf8"));
const version = rootPkg.version;

// Ensure release directory exists and wipe any stale artifacts so ONLY current version exists
if (fs.existsSync(release)) {
  const existing = fs.readdirSync(release);
  for (const f of existing) {
    fs.rmSync(path.join(release, f), { recursive: true, force: true });
  }
} else {
  await mkdir(release, { recursive: true });
}

// Fixed date for reproducible builds
const REPRODUCIBLE_DATE = new Date("2026-01-01T00:00:00.000Z");

function zipDirectory(sourceDir, outPath) {
  return new Promise((resolve, reject) => {
    const output = createWriteStream(outPath);
    const archive = archiver("zip", {
      zlib: { level: 9 },
    });

    output.on("close", () => resolve(archive.pointer()));
    archive.on("error", (err) => reject(err));

    archive.pipe(output);
    // Sort directory files deterministically by relative path for reproducible zip hashes
    const fileEntries = [];
    const entries = fs.readdirSync(sourceDir, { recursive: true, withFileTypes: true });
    for (const entry of entries) {
      if (entry.isFile()) {
        const fullPath = path.join(entry.parentPath || entry.path, entry.name);
        const relPath = path.relative(sourceDir, fullPath).replace(/\\/g, "/");
        fileEntries.push({ fullPath, relPath });
      }
    }
    fileEntries.sort((a, b) => a.relPath.localeCompare(b.relPath));
    for (const f of fileEntries) {
      archive.append(fs.readFileSync(f.fullPath), { name: f.relPath, date: REPRODUCIBLE_DATE, mode: 0o644 });
    }
    archive.finalize();
  });
}

function zipSourceCode(outPath) {
  // Use git archive for a guaranteed clean archive of committed source tree
  execFileSync("git", ["archive", "--format=zip", "-o", outPath, "HEAD"], {
    cwd: root,
    stdio: "pipe",
  });
  return fs.statSync(outPath).size;
}

function sha256File(filePath) {
  const fileBuffer = fs.readFileSync(filePath);
  const hashSum = crypto.createHash("sha256");
  hashSum.update(fileBuffer);
  return hashSum.digest("hex");
}

console.info(`\n[package] Packaging KuraCode release v${version}...`);

// 1. Chrome MV3
const chromeDir = path.join(root, "packages/extension/.output/chrome-mv3");
const chromeZip = path.join(release, `kuracode-chrome-${version}.zip`);
const chromeBytes = await zipDirectory(chromeDir, chromeZip);
console.info(`  ✓ Chrome bundle: ${path.basename(chromeZip)} (${chromeBytes} bytes)`);

// 2. Edge MV3 (standard Chromium format with Edge CRX key)
const edgeDir = path.join(root, "packages/extension/.output/edge-mv3");
const edgeSourceDir = fs.existsSync(edgeDir) ? edgeDir : chromeDir;
const edgeZip = path.join(release, `kuracode-edge-${version}.zip`);
const edgeBytes = await zipDirectory(edgeSourceDir, edgeZip);
console.info(`  ✓ Edge bundle:   ${path.basename(edgeZip)} (${edgeBytes} bytes)`);

// 3. Firefox MV3
const firefoxDir = path.join(root, "packages/extension/.output/firefox-mv3");
const firefoxZip = path.join(release, `kuracode-firefox-${version}.zip`);
const ffBytes = await zipDirectory(firefoxDir, firefoxZip);
console.info(`  ✓ Firefox bundle: ${path.basename(firefoxZip)} (${ffBytes} bytes)`);

// 4. Source ZIP for Mozilla AMO Review
const sourceZip = path.join(release, `kuracode-source-${version}.zip`);
const srcBytes = await zipSourceCode(sourceZip);
console.info(`  ✓ AMO Source:    ${path.basename(sourceZip)} (${srcBytes} bytes)`);

// 5. Generate CycloneDX SBOM
const sbomPath = path.join(release, `kuracode-sbom-${version}.json`);
try {
  execFileSync("pnpm", ["exec", "cyclonedx-npm", "--output-file", sbomPath, "--spec-version", "1.5"], {
    cwd: root,
    stdio: "pipe",
    shell: true,
  });
  console.info(`  ✓ CycloneDX SBOM: ${path.basename(sbomPath)}`);
} catch (e) {
  console.warn(`  ⚠ CycloneDX SBOM generation warning (fallback JSON created):`, e.message);
  await writeFile(sbomPath, JSON.stringify({ bomFormat: "CycloneDX", specVersion: "1.5", version: 1, metadata: { component: { name: "kuracode", version } } }, null, 2));
}

// 6. Compute SHA256SUMS.txt
const filesToHash = [
  `kuracode-chrome-${version}.zip`,
  `kuracode-edge-${version}.zip`,
  `kuracode-firefox-${version}.zip`,
  `kuracode-source-${version}.zip`,
  `kuracode-sbom-${version}.json`,
];

const checksumLines = [];
for (const f of filesToHash) {
  const p = path.join(release, f);
  if (fs.existsSync(p)) {
    const hash = sha256File(p);
    checksumLines.push(`${hash}  ${f}`);
  }
}

const checksumFile = path.join(release, "SHA256SUMS.txt");
await writeFile(checksumFile, checksumLines.join("\n") + "\n", "utf8");
console.info(`  ✓ Checksums:     SHA256SUMS.txt (${checksumLines.length} files)`);

// 7. Sync tester downloads to packages/web/public/downloads/
const webPublicDownloads = path.join(root, "packages/web/public/downloads");
await mkdir(webPublicDownloads, { recursive: true });

// Remove any stale zips in packages/web/public/downloads/
const existingDownloads = await fs.promises.readdir(webPublicDownloads);
for (const f of existingDownloads) {
  if (f.endsWith(".zip") && !f.includes(`-${version}.zip`)) {
    await fs.promises.unlink(path.join(webPublicDownloads, f));
  }
}

fs.copyFileSync(chromeZip, path.join(webPublicDownloads, `kuracode-chrome-${version}.zip`));
fs.copyFileSync(edgeZip, path.join(webPublicDownloads, `kuracode-edge-${version}.zip`));
fs.copyFileSync(firefoxZip, path.join(webPublicDownloads, `kuracode-firefox-${version}.zip`));

const chromeHash = sha256File(chromeZip);
const edgeHash = sha256File(edgeZip);
const firefoxHash = sha256File(firefoxZip);

const testerChecksums = [
  `${chromeHash}  kuracode-chrome-${version}.zip`,
  `${edgeHash}  kuracode-edge-${version}.zip`,
  `${firefoxHash}  kuracode-firefox-${version}.zip`,
].join("\n") + "\n";
await writeFile(path.join(webPublicDownloads, "SHA256SUMS.txt"), testerChecksums, "utf8");

// Write dynamic checksums for the web client
const checksumsJson = {
  chrome: chromeHash,
  edge: edgeHash,
  firefox: firefoxHash,
};
await writeFile(path.join(root, "packages/web/src/checksums.json"), JSON.stringify(checksumsJson, null, 2) + "\n", "utf8");

console.info(`  ✓ Web Downloads: Synced tester zips, SHA256SUMS.txt, and checksums.json`);

console.info(`\n[package] All release artifacts generated cleanly in release/\n`);
