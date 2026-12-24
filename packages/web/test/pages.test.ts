/// <reference types="node" />
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import checksums from "../src/checksums.json";
import { DOCS, DOWNLOAD, docPage, downloadPage } from "../src/docs";
import { normalizeInvite } from "../src/pages/invite";
import { WEB_APP_VERSION } from "../src/version";

const read = (file: string) => readFileSync(new URL(`../../../${file}`, import.meta.url), "utf8");
const config = JSON.parse(read("packages/web/vercel.json"));

describe("document pages", () => {
  it.each(Object.entries(DOCS))("%s is a whole page", (path, doc) => {
    const html = docPage(path, read(doc.file));
    expect(html.match(/<h1/g)).toHaveLength(1);
    expect(html.match(/<main/g)).toHaveLength(1);
    expect(html).toContain(`href="${path === "/demo" ? "/docs" : path}"`);
    expect(html).not.toContain("MADE_UP_TOKEN");
    expect(html).not.toMatch(/undefined|\[object/);
    expect(doc.description.length).toBeLessThanOrEqual(160);
  });

  it("offers the released files with their checksums", () => {
    const html = downloadPage();
    for (const browser of ["chrome", "firefox"] as const) {
      expect(html).toContain(`href="/downloads/kuracode-${browser}-${WEB_APP_VERSION}.zip"`);
      expect(html).toContain(checksums[browser]);
      expect(checksums[browser]).toMatch(/^[\da-f]{64}$/);
    }
    expect(DOWNLOAD.description.length).toBeLessThanOrEqual(160);
  });

  it("explains how to update without losing snippets, where the other texts send people", () => {
    expect(downloadPage()).toContain('id="update"');
    for (const file of ["docs/WHATS_NEW.md", "docs/USER_GUIDE.md", "packages/ui/src/dialogs.tsx"]) expect(read(file)).toContain("/download#update");
  });
});

describe("what Vercel serves", () => {
  const app = readFileSync(new URL("../src/App.tsx", import.meta.url), "utf8");

  it("knows every address of the app", () => {
    const rewrites = config.rewrites.map((r: { source: string }) => r.source);
    expect(rewrites.sort()).toEqual(["/auth/callback", "/device", "/join/:code", "/s", "/s/:id"]);
    for (const part of ['"/auth/callback"', '"/device"', 'first === "join"', 'first === "s"']) expect(app).toContain(part);
  });

  it("sends old addresses to pages that exist", () => {
    const pages = config.redirects.filter((r: { source: string }) => !r.source.startsWith("/downloads/"));
    expect(config.redirects.length - pages.length).toBe(1);
    for (const { source, destination } of pages) {
      expect(["/", ...Object.keys(DOCS)], source).toContain(destination);
      expect(Object.keys(DOCS)).not.toContain(source);
    }
  });

  it("runs only its own scripts and talks only to its own services", () => {
    const policy: string = config.headers.find((h: { source: string }) => h.source === "/(.*)").headers.find((h: { key: string }) => h.key === "Content-Security-Policy").value;
    const rules = Object.fromEntries(policy.split(";").map((r) => r.trim().split(/\s+(.*)/s)).map(([name, value]) => [name, value]));
    expect(rules["script-src"]).toBe("'self'");
    expect(rules["connect-src"]).toBe("'self' https://api.genioussonu.me https://*.supabase.co wss://*.supabase.co");
    expect(rules["frame-ancestors"]).toBe("'none'");
    expect(rules["object-src"]).toBe("'none'");
  });
});

it("reads invite codes the way people retype them", () => {
  for (const typed of ["ABCD-EFGH-JKMN", "abcd-efgh-jkmn", "abcdefghjkmn", "ABCD%20EFGH%20JKMN", " abcd efgh jkmn "]) expect(normalizeInvite(typed)).toBe("ABCD-EFGH-JKMN");
  expect(normalizeInvite("ABC")).toBe("ABC");
  expect(normalizeInvite("%")).toBe("%");
});
