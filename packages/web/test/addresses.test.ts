/// <reference types="node" />
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { normalizeInvite } from "../src/pages/invite";

const read = (file: string) => readFileSync(new URL(`../../../${file}`, import.meta.url), "utf8");
const config = JSON.parse(read("packages/home/vercel.json"));

describe("the app's place on the site", () => {
  it("is known at every address the app has", () => {
    const app = config.rewrites.filter((r: { destination: string }) => r.destination === "/app").map((r: { source: string }) => r.source);
    expect(app.sort()).toEqual(["/auth/callback", "/device", "/join/:code", "/moved", "/s", "/s/:id"]);
    for (const part of ['"/app"', '"/auth/callback"', '"/device"', 'first === "join"', 'first === "s"']) expect(read("packages/web/src/App.tsx")).toContain(part);
  });

  it("opens offline there, and nowhere else instead of a page of the site", () => {
    const source = read("packages/web/src/sw.js");
    const app = new RegExp(/const APP = \/(.+)\/;/.exec(source)![1]);
    for (const path of ["/app", "/s", "/s/ABCD-EFGH-JKMN", "/join/ABCD-EFGH-JKMN", "/device", "/auth/callback"]) expect(app.test(path), path).toBe(true);
    for (const path of ["/", "/docs", "/support", "/security", "/download", "/asset-library", "/api/plans"]) expect(app.test(path), path).toBe(false);
    // Its file is under /app, so the browser has to be told that it may look after the rest.
    expect(config.headers.find((h: { source: string }) => h.source === "/app/sw.js").headers).toContainEqual({ key: "Service-Worker-Allowed", value: "/" });
  });

  it("runs only its own scripts and talks only to its own services", () => {
    const policy: string = config.headers.find((h: { source: string }) => h.source === "/(.*)").headers.find((h: { key: string }) => h.key === "Content-Security-Policy").value;
    const rules = Object.fromEntries(policy.split(";").map((r) => r.trim().split(/\s+(.*)/s)).map(([name, value]) => [name, value]));
    expect(rules["script-src"]).toBe("'self'");
    expect(rules["connect-src"]).toBe("'self' https://*.supabase.co wss://*.supabase.co");
    expect(rules["frame-ancestors"]).toBe("'none'");
    expect(rules["object-src"]).toBe("'none'");
  });
});

it("reads invite codes the way people retype them", () => {
  for (const typed of ["ABCD-EFGH-JKMN", "abcd-efgh-jkmn", "abcdefghjkmn", "ABCD%20EFGH%20JKMN", " abcd efgh jkmn "]) expect(normalizeInvite(typed)).toBe("ABCD-EFGH-JKMN");
  expect(normalizeInvite("ABC")).toBe("ABC");
  expect(normalizeInvite("%")).toBe("%");
});
