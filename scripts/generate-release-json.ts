#!/usr/bin/env node
/**
 * Release Feed Generator (release.json)
 * Generates the public machine-readable distribution feed at https://app.genioussonu.me/release.json
 * Single Source of Truth: package.json, manifests, and @kuracode/config.
 */
import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { getAppUrls } from "../packages/config/src/index.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const root = path.resolve(__dirname, "..");

const pkg = JSON.parse(fs.readFileSync(path.join(root, "packages/web/package.json"), "utf8"));
const manifest = JSON.parse(fs.readFileSync(path.join(root, "packages/extension/manifest.json"), "utf8"));

const urls = getAppUrls();

export interface ReleaseFeed {
  product: "KuraCode";
  version: string;
  releasedAt: string;
  minBrowser: {
    chrome: string;
    edge: string;
    firefox: string;
  };
  stores: {
    chrome: { status: "available" | "unlisted"; url: string | null };
    edge: { status: "available" | "unlisted"; url: string | null };
    firefox: { status: "available" | "unlisted"; url: string | null };
  };
  changelogUrl: string;
}

function getReleasedAt(): string {
  try {
    const out = execSync("git log -1 --format=%cI", { encoding: "utf8" }).trim();
    if (out) return new Date(out).toISOString();
  } catch {
    // fallback
  }
  return new Date().toISOString();
}

export function buildReleaseFeed(): ReleaseFeed {
  return {
    product: "KuraCode",
    version: pkg.version || "0.4.0",
    releasedAt: getReleasedAt(),
    minBrowser: {
      chrome: manifest.minimum_chrome_version || "114",
      edge: "114",
      firefox: "115",
    },
    stores: {
      chrome: {
        status: "unlisted",
        url: null,
      },
      edge: {
        status: "unlisted",
        url: null,
      },
      firefox: {
        status: "unlisted",
        url: null,
      },
    },
    changelogUrl: urls.changelogUrl,
  };
}

function main() {
  const feed = buildReleaseFeed();
  const json = JSON.stringify(feed, null, 2);

  const publicDest = path.join(root, "packages/web/public/release.json");
  fs.writeFileSync(publicDest, json + "\n", "utf8");
  console.info(`[kura] Generated release feed -> packages/web/public/release.json (v${feed.version})`);

  const distDir = path.join(root, "packages/web/dist");
  if (fs.existsSync(distDir)) {
    fs.writeFileSync(path.join(distDir, "release.json"), json + "\n", "utf8");
    console.info(`[kura] Synced release feed -> packages/web/dist/release.json`);
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  main();
}
