import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { CONTACT_EMAIL, COPYRIGHT, DOWNLOADS, NOINDEX_PATHS, PRODUCT_VERSION, SITE_URL, WEFIK } from "../../src/lib/site.ts";

const rootPkg = JSON.parse(readFileSync(new URL("../../../../package.json", import.meta.url), "utf8"));

describe("site facts", () => {
  it("serves from kuracode.wefik.world without a trailing slash", () => {
    expect(SITE_URL).toBe("https://kuracode.wefik.world");
  });

  it("lists info@wefik.in as the public contact", () => {
    expect(CONTACT_EMAIL).toBe("info@wefik.in");
  });

  it("credits Wefik in the copyright line", () => {
    expect(COPYRIGHT).toMatch(/^© \d{4} Wefik\. All rights reserved\.$/);
  });

  it("tracks the monorepo's release version", () => {
    expect(PRODUCT_VERSION).toBe(rootPkg.version);
  });

  it("offers a versioned zip per browser, served by this site at /downloads/", () => {
    expect(DOWNLOADS.map((d) => d.browser)).toEqual(["chrome", "edge", "firefox"]);
    for (const d of DOWNLOADS) {
      expect(d.file).toBe(`kuracode-${d.browser}-${PRODUCT_VERSION}.zip`);
      // zips are verified and served from /downloads/ — scripts/fetch-downloads.mjs puts them there
      expect(d.href).toBe(`/downloads/${d.file}`);
    }
  });

  it("links to both Wefik sites", () => {
    expect(WEFIK.agencyUrl).toBe("https://wefik.in");
    expect(WEFIK.storeUrl).toBe("https://wefik.world");
  });

  it("only marks the 404 page as noindex (old extension paths are now redirects in vercel.json)", () => {
    expect(NOINDEX_PATHS).toEqual(["/404"]);
  });
});
