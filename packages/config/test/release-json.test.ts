import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildReleaseFeed, type ReleaseFeed } from "../../../scripts/generate-release-json.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const root = path.resolve(__dirname, "../../..");

describe("Release Feed Integrity (shared/contracts/release-json.md)", () => {
  it("matches version across package.json, extension manifest, and release.json", () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(root, "packages/web/package.json"), "utf8"));
    const manifest = JSON.parse(fs.readFileSync(path.join(root, "packages/extension/manifest.json"), "utf8"));
    const releasePath = path.join(root, "packages/web/public/release.json");
    
    expect(fs.existsSync(releasePath)).toBe(true);
    const release: ReleaseFeed = JSON.parse(fs.readFileSync(releasePath, "utf8"));

    expect(release.product).toBe("KuraCode");
    expect(release.version).toBe(pkg.version);
    expect(release.version).toBe(manifest.version);
    expect(release.minBrowser.chrome).toBe(manifest.minimum_chrome_version || "114");
    expect(release.changelogUrl).toBe("https://app.genioussonu.me/changelog");
  });

  it("enforces honest store status: only 'available' when url is populated, otherwise 'coming-soon'", () => {
    const feed = buildReleaseFeed();
    for (const [_store, statusObj] of Object.entries(feed.stores)) {
      if (statusObj.status === "available") {
        expect(statusObj.url).toMatch(/^https:\/\//);
      } else {
        expect(statusObj.status).toBe("coming-soon");
        expect(statusObj.url).toBeNull();
      }
    }
  });

  it("verifies release.json vercel headers enforce CORS for HUB_BASE_URL", () => {
    const vercelConfig = JSON.parse(fs.readFileSync(path.join(root, "packages/web/vercel.json"), "utf8"));
    const releaseHeader = vercelConfig.headers.find((h: any) => h.source === "/release.json");
    
    expect(releaseHeader).toBeDefined();
    const corsOrigin = releaseHeader.headers.find((h: any) => h.key === "Access-Control-Allow-Origin");
    expect(corsOrigin).toBeDefined();
    expect(corsOrigin.value).toBe("https://app.genioussonu.me");
  });
});

