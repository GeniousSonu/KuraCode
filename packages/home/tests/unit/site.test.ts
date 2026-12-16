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

  it("offers a versioned zip per browser, served from this site", () => {
    expect(DOWNLOADS.map((d) => d.browser)).toEqual(["chrome", "edge", "firefox"]);
    for (const d of DOWNLOADS) {
      expect(d.file).toBe(`kuracode-${d.browser}-${PRODUCT_VERSION}.zip`);
      expect(d.href).toBe(`/downloads/${d.file}`);
    }
  });

  it("links to both Wefik sites", () => {
    expect(WEFIK.agencyUrl).toBe("https://wefik.in");
    expect(WEFIK.storeUrl).toBe("https://wefik.world");
  });

  it("keeps post-install and reviewer pages out of search results", () => {
    expect(NOINDEX_PATHS).toEqual(expect.arrayContaining(["/welcome", "/update", "/review", "/404"]));
  });
});
