import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { getAppUrls } from "@kuracode/config";

/**
 * The extension's homepage_url is the link a user follows from the browser's
 * own extension list and from every store listing. It pointed at
 * app.genioussonu.me/extensions/kuracode, a route the web app does not have:
 * the app answers 200 for any unknown path with its SPA shell, so the broken
 * link never surfaced as a 404. The product page is on the www host.
 */
const MANIFESTS = ["manifest.json", "manifest.edge.json", "manifest.firefox.json"] as const;

const read = (name: string) =>
  JSON.parse(readFileSync(fileURLToPath(new URL(`../${name}`, import.meta.url)), "utf8"));

describe("extension homepage_url", () => {
  it.each(MANIFESTS)("%s points at the product page, not the app host", (name) => {
    const { homepage_url: url } = read(name);
    expect(url, `${name} has no homepage_url`).toBeTruthy();

    // The app host serves the SPA shell for unknown paths, so a product page
    // must never be addressed there.
    expect(url).not.toMatch(/^https:\/\/app\./);
    expect(url).toBe(getAppUrls().homeUrl);
  });

  it("every manifest agrees, so the three store listings cannot diverge", () => {
    const urls = new Set(MANIFESTS.map((m) => read(m).homepage_url));
    expect([...urls]).toHaveLength(1);
  });
});
