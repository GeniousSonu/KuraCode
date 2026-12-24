import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { getAppUrls } from "@kuracode/config";

/** The link a user follows from the browser's own extension list and from every store listing. */
describe("extension homepage_url", () => {
  it.each(["manifest.json", "manifest.edge.json", "manifest.firefox.json"])("%s points at the site", (name) => {
    expect(JSON.parse(readFileSync(new URL(`../${name}`, import.meta.url), "utf8")).homepage_url).toBe(getAppUrls().homeUrl);
  });
});
