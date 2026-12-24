#!/usr/bin/env node
/**
 * scripts/bump-version.ts
 *
 * pnpm bump <patch|minor|major|x.y.z> does everything a release commit needs:
 *  - the version in every package, manifest and generated constant (scripts/sync-version.ts)
 *  - "Unreleased" in CHANGELOG.md becomes this version, and docs/WHATS_NEW.md gets the date where it said
 *    that the extension follows later
 *  - what carries the version in a built file: release.json, the API bundle, and the checksums the
 *    download pages show
 * KURACODE_VERSION=<x.y.z> works in place of the argument. Commit and tag it yourself; docs/RELEASING.md.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { syncVersions } from "./sync-version.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

export function computeNextVersion(current: string, arg?: string, envOverride?: string): string {
  if (envOverride && envOverride.trim().length > 0) {
    const clean = envOverride.trim().replace(/^v/, "");
    if (!/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(clean)) {
      throw new Error(`Invalid KURACODE_VERSION environment format: "${envOverride}"`);
    }
    return clean;
  }

  const levelOrVersion = (arg || "minor").trim().replace(/^v/, "");

  // If explicit semver string passed as argument
  if (/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(levelOrVersion)) {
    return levelOrVersion;
  }

  const match = current.trim().replace(/^v/, "").match(/^(\d+)\.(\d+)\.(\d+)/);
  if (!match) {
    throw new Error(`Current version "${current}" does not conform to semver format`);
  }

  const major = parseInt(match[1], 10);
  const minor = parseInt(match[2], 10);
  const patch = parseInt(match[3], 10);

  if (levelOrVersion === "major") {
    return `${major + 1}.0.0`;
  }
  if (levelOrVersion === "minor") {
    return `${major}.${minor + 1}.0`;
  }
  if (levelOrVersion === "patch") {
    return `${major}.${minor}.${patch + 1}`;
  }

  throw new Error(`Unknown bump level "${levelOrVersion}". Expected: minor | patch | major | <X.Y.Z>`);
}

/** What was "unreleased" belongs to this version now. */
export function closeNotes(changelog: string, version: string, date: string): string {
  const closed = changelog.replace(/^## \[Unreleased\].*$/m, `## [${version}] - ${date}`);
  if (!closed.includes(`\n## [${version}]`)) throw new Error(`CHANGELOG.md says nothing about ${version}. Write it under "## [Unreleased]" first.`);
  return closed;
}

/** Stands in docs/WHATS_NEW.md where the date goes, until there is one. */
const PENDING = "The web app runs this version already. The extension follows with its next release.";

export function bumpVersion(target?: string): string {
  const rootPkgPath = path.join(ROOT, "package.json");
  const rootPkg = JSON.parse(fs.readFileSync(rootPkgPath, "utf8"));
  const currentVersion: string = rootPkg.version;

  const nextVersion = computeNextVersion(currentVersion, target, process.env.KURACODE_VERSION);

  console.info(`\n[bump-version] Current version: v${currentVersion} → Next version: v${nextVersion}`);

  // First, because it can refuse. Nothing has changed at that point.
  const changelogPath = path.join(ROOT, "CHANGELOG.md");
  fs.writeFileSync(changelogPath, closeNotes(fs.readFileSync(changelogPath, "utf8"), nextVersion, new Date().toISOString().slice(0, 10)), "utf8");
  const newsPath = path.join(ROOT, "docs/WHATS_NEW.md");
  const today = new Date().toLocaleDateString("en-US", { dateStyle: "long", timeZone: "UTC" });
  fs.writeFileSync(newsPath, fs.readFileSync(newsPath, "utf8").replace(PENDING, today), "utf8");
  console.info("  ✓ Updated CHANGELOG.md and docs/WHATS_NEW.md");

  // Update root package.json
  rootPkg.version = nextVersion;
  fs.writeFileSync(rootPkgPath, JSON.stringify(rootPkg, null, 2) + "\n", "utf8");
  console.info(`  ✓ Updated root package.json to v${nextVersion}`);

  // Synchronize across all targets
  syncVersions(nextVersion);

  // GitHub builds the same files byte for byte, so their checksums can be committed before the release exists.
  for (const command of [
    "node --experimental-strip-types scripts/generate-release-json.ts",
    "pnpm --filter @kuracode/api build",
    "pnpm build:chrome",
    "pnpm build:edge",
    "pnpm build:firefox",
    "node scripts/package.mjs --downloads",
  ]) {
    const [program, ...args] = command.split(" ");
    execFileSync(program, args, { cwd: ROOT, stdio: "inherit", shell: process.platform === "win32" });
  }

  console.info(`
v${nextVersion} is ready. If you change code before tagging, run "pnpm bump ${nextVersion}" again. Then:

  git commit -am "chore(release): ${nextVersion}"
  git tag v${nextVersion}
  git push origin v${nextVersion}

GitHub tests it and publishes the files. When they are there, "git push origin main" updates the download pages.
`);

  return nextVersion;
}

// Direct execution
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const arg = process.argv[2];
  bumpVersion(arg);
}
