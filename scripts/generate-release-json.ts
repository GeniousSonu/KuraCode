#!/usr/bin/env node
/**
 * Writes packages/web/public/release.json, which the web app serves at /release.json: the released
 * version, its date and where to get it. pnpm bump runs this, so the date is the release's.
 */
import fs from "node:fs";
import path from "node:path";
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

export function buildReleaseFeed(): ReleaseFeed {
  return {
    product: "KuraCode",
    version: pkg.version || "0.4.0",
    releasedAt: new Date().toISOString(),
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

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const feed = buildReleaseFeed();
  fs.writeFileSync(path.join(root, "packages/web/public/release.json"), JSON.stringify(feed, null, 2) + "\n", "utf8");
  console.info(`  ✓ Updated packages/web/public/release.json (v${feed.version})`);
}
