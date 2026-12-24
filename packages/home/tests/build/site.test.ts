/**
 * Checks the built site (dist/) — exactly what ships. Run `pnpm build` first.
 */
import { describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import { inflateRawSync } from "node:zlib";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { parseHTML } from "linkedom";
import { CONTACT_EMAIL, DOWNLOADS, NOINDEX_PATHS, SITE_URL } from "../../src/lib/site.ts";
import { BRAND_ASSETS, BRAND_ZIP } from "../../src/data/brand.ts";
import { SHORTCUTS } from "../../src/data/shortcuts.ts";
import { TOOLS } from "../../src/data/comparison.ts";

const DIST = new URL("../../dist/", import.meta.url).pathname;
const SUMS = new URL("../../src/data/SHA256SUMS.txt", import.meta.url).pathname;
const VERCEL = JSON.parse(readFileSync(new URL("../../vercel.json", import.meta.url), "utf8"));

// /data, /welcome, /update, /review are permanent redirects in vercel.json — no built HTML page.
const PAGES = [
  "/", "/download", "/compare", "/docs", "/changelog", "/privacy", "/terms", "/permissions",
  "/security", "/support", "/about", "/demo", "/asset-library", "/pricing", "/404",
];

const fileFor = (path: string) => join(DIST, path === "/" ? "index.html" : `${path.slice(1)}.html`);
const htmlFiles = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? htmlFiles(join(dir, e.name)) : e.name.endsWith(".html") ? [join(dir, e.name)] : [],
  );
/** Reads one file from a zip (stored or deflated) via its central directory. */
function readZipEntry(zip: Buffer, name: string): Buffer {
  const eocd = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  let p = zip.readUInt32LE(eocd + 16);
  for (let i = zip.readUInt16LE(eocd + 10); i > 0; i--) {
    const nameLen = zip.readUInt16LE(p + 28);
    if (zip.toString("utf8", p + 46, p + 46 + nameLen) === name) {
      const local = zip.readUInt32LE(p + 42);
      const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
      const data = zip.subarray(start, start + zip.readUInt32LE(p + 20));
      return zip.readUInt16LE(p + 10) === 0 ? data : inflateRawSync(data);
    }
    p += 46 + nameLen + zip.readUInt16LE(p + 30) + zip.readUInt16LE(p + 32);
  }
  throw new Error(`${name} is not in the zip`);
}

const doc = (path: string) => parseHTML(readFileSync(fileFor(path), "utf8")).document;
const meta = (d: Document, sel: string) => d.querySelector(sel)?.getAttribute("content") ?? "";

// Same rules as scripts/scan-content-truth.ts, plus the public-repository policy (DECISIONS.md section 7).
const BANNED = [
  /\blorem\b/i, /\bipsum\b/i, /\bcoming\s+soon\b/i, /\bstay\s+tuned\b/i, /\bto\s+be\s+confirmed\b/i, /\bTBD\b/, /\bTBC\b/,
  /\bwill\s+be\s+added\b/i, /\bsupercharge\b/i, /\bgame-changing\b/i, /\bcutting-edge\b/i, /\bwithin\s+\d+\s+hours\b/i,
  /\bonce\s+[^.]{0,30}\b(?:live|published)\b/i, /\bopen[\s-]source\b/i, /github\.com\/(?:GeniousSonu|WEFIK-INTERNATIONAL)/i,
];

describe("every page", () => {
  it.each(PAGES)("%s is built", (path) => {
    expect(existsSync(fileFor(path)), fileFor(path)).toBe(true);
  });

  it.each(PAGES)("%s has complete, valid search and social metadata", (path) => {
    const d = doc(path);
    expect(d.documentElement.getAttribute("lang")).toBe("en");
    expect(d.querySelectorAll("h1")).toHaveLength(1);
    const title = d.querySelector("title")?.textContent ?? "";
    expect(title.length).toBeGreaterThan(10);
    expect(title.length).toBeLessThanOrEqual(60);
    const description = meta(d, 'meta[name="description"]');
    expect(description.length).toBeGreaterThanOrEqual(50);
    expect(description.length).toBeLessThanOrEqual(160);
    if (path !== "/404") {
      const canonical = d.querySelector('link[rel="canonical"]')?.getAttribute("href");
      expect(canonical).toBe(path === "/" ? `${SITE_URL}/` : `${SITE_URL}${path}`);
      expect(meta(d, 'meta[property="og:url"]')).toBe(canonical);
    }
    expect(meta(d, 'meta[property="og:title"]')).toBe(title);
    expect(meta(d, 'meta[property="og:image"]')).toMatch(/^https:\/\/kuracode\.wefik\.world\/.+\.png$/);
    expect(meta(d, 'meta[name="twitter:card"]')).toBe("summary_large_image");
    expect(meta(d, 'meta[name="viewport"]')).toContain("width=device-width");
    for (const s of d.querySelectorAll('script[type="application/ld+json"]')) {
      expect(() => JSON.parse(s.textContent ?? "")).not.toThrow();
    }
  });

  it.each(PAGES)("%s is indexable unless it's an extension or reviewer page", (path) => {
    const robots = meta(doc(path), 'meta[name="robots"]');
    if (NOINDEX_PATHS.includes(path)) expect(robots).toContain("noindex");
    else expect(robots).not.toContain("noindex");
  });

  it.each(PAGES)("%s has a skip link, a main landmark, and alt text on every image", (path) => {
    const d = doc(path);
    expect(d.querySelector('a[href="#main"]')).not.toBeNull();
    expect(d.querySelector("main#main")).not.toBeNull();
    for (const img of d.querySelectorAll("img")) expect(img.hasAttribute("alt"), img.outerHTML).toBe(true);
  });

  it.each(PAGES)("%s credits Wefik and gives the contact address", (path) => {
    const footer = doc(path).querySelector("footer");
    expect(footer?.textContent).toMatch(/© \d{4} Wefik\. All rights reserved\./);
    expect(footer?.querySelector('a[href="https://wefik.in"]')).not.toBeNull();
    expect(footer?.querySelector(`a[href="mailto:${CONTACT_EMAIL}"]`)).not.toBeNull();
  });
});

describe("whole site", () => {
  const files = existsSync(DIST) ? htmlFiles(DIST) : [];

  it("found every built page (so the checks below aren't vacuous)", () => {
    expect(files.length).toBeGreaterThanOrEqual(PAGES.length);
  });

  it("contains no banned phrases, open-source claims or repository links", () => {
    const hits = files.flatMap((f) => {
      const text = readFileSync(f, "utf8");
      return BANNED.filter((re) => re.test(text)).map((re) => `${relative(DIST, f)}: ${re}`);
    });
    expect(hits).toEqual([]);
  });

  it("has no broken internal links or anchors", () => {
    const broken: string[] = [];
    for (const f of files) {
      const d = parseHTML(readFileSync(f, "utf8")).document;
      for (const a of d.querySelectorAll("a[href]")) {
        const href = a.getAttribute("href")!;
        if (href.startsWith("#")) {
          if (href.length > 1 && !d.getElementById(href.slice(1))) broken.push(`${relative(DIST, f)} -> ${href}`);
          continue;
        }
        if (!href.startsWith("/")) continue;
        const [address, hash] = href.split("#");
        // The web app has more addresses than files: /s, /join and so on.
        const opens = VERCEL.rewrites.find((r: { source: string; destination: string }) => r.source === address && r.destination === "/app");
        const pathPart = opens ? opens.destination : address;
        const target = pathPart === "/" ? "index.html" : pathPart.slice(1);
        const candidates = [target, `${target}.html`, join(target, "index.html")].map((t) => join(DIST, t));
        const hit = candidates.find((c) => existsSync(c) && !c.endsWith("/"));
        if (!hit) broken.push(`${relative(DIST, f)} -> ${href}`);
        else if (hash && !opens && hit.endsWith(".html") && !parseHTML(readFileSync(hit, "utf8")).document.getElementById(hash)) {
          broken.push(`${relative(DIST, f)} -> ${href} (missing #${hash})`);
        }
      }
    }
    expect(broken).toEqual([]);
  });

  it("only links out to Wefik and cited sources", () => {
    const allowed = [/^https:\/\/(www\.)?wefik\.(in|world)\b/, /^mailto:/];
    const offenders: string[] = [];
    for (const f of files) {
      const d = parseHTML(readFileSync(f, "utf8")).document;
      for (const a of d.querySelectorAll("a[href^='http'], a[href^='mailto:']")) {
        const href = a.getAttribute("href")!;
        if (href.startsWith(SITE_URL)) continue;
        if (a.closest("[data-sources]")) continue; // comparison citations
        if (!allowed.some((re) => re.test(href))) offenders.push(`${relative(DIST, f)} -> ${href}`);
      }
    }
    expect(offenders).toEqual([]);
  });

  it("loads nothing from anywhere else, and has no script inside a page: the address holds people's libraries", () => {
    const external: string[] = [];
    for (const f of files) {
      const d = parseHTML(readFileSync(f, "utf8")).document;
      for (const el of d.querySelectorAll("script[src], link[rel='stylesheet'], link[rel='preload']")) {
        const url = el.getAttribute("src") ?? el.getAttribute("href") ?? "";
        if (/^https?:/.test(url)) external.push(`${relative(DIST, f)} -> ${url}`);
      }
      for (const s of d.querySelectorAll("script:not([src])")) if (!/json/.test(s.getAttribute("type") ?? "")) external.push(`${relative(DIST, f)}: ${s.textContent?.slice(0, 60)}`);
      for (const el of d.querySelectorAll("*")) for (const { name } of el.attributes) if (/^on/.test(name)) external.push(`${relative(DIST, f)}: ${name}`);
    }
    expect(external).toEqual([]);
    const csp = VERCEL.headers[0].headers.find((h: { key: string }) => h.key === "Content-Security-Policy").value;
    expect(csp).toMatch(/default-src 'self'; script-src 'self';/);
    expect(csp).toMatch(/frame-ancestors 'none'.*object-src 'none'.*base-uri 'none'/);
  });

  it("holds the web app at every address that leads to it", () => {
    const app = readFileSync(join(DIST, "app/index.html"), "utf8");
    expect(app).toMatch(/<script type="module" crossorigin src="\/app\/assets\//);
    expect(app).toContain('content="noindex"');
    for (const [, path] of app.matchAll(/(?:href|src)="(\/[^"]+)"/g)) expect(existsSync(join(DIST, path)), path).toBe(true);
    expect(VERCEL.rewrites.filter((r: { destination: string }) => r.destination === "/app").map((r: { source: string }) => r.source)).toEqual(["/s", "/s/:id", "/join/:code", "/device", "/auth/callback", "/moved"]);
    expect(readFileSync(join(DIST, "app/sw.js"), "utf8")).toContain('["/app","/app/assets/');
    const installed = JSON.parse(readFileSync(join(DIST, "site.webmanifest"), "utf8"));
    expect(installed.start_url).toBe("/app");
    for (const icon of installed.icons) expect(existsSync(join(DIST, icon.src)), icon.src).toBe(true);
  });
});

describe("homepage", () => {
  it("describes the product as free software published by Wefik", () => {
    const blocks = [...doc("/").querySelectorAll('script[type="application/ld+json"]')].map((s) => JSON.parse(s.textContent!));
    const app = blocks.find((b) => b["@type"] === "SoftwareApplication");
    expect(app?.offers?.price).toBe("0");
    expect(app?.publisher?.name).toBe("Wefik");
    expect(blocks.some((b) => b["@type"] === "FAQPage")).toBe(true);
  });

  it("lists every keyboard shortcut, and the guide knows the same keys", () => {
    const section = doc("/").querySelector("#shortcuts");
    expect(section).not.toBeNull();
    const text = section!.textContent!.replace(/\s+/g, " ");
    for (const s of SHORTCUTS) {
      expect(text, s.action).toContain(s.action);
      expect(text, s.win).toContain(s.win);
      expect(text, s.mac).toContain(s.mac);
    }
    const guide = [...doc("/docs").querySelectorAll("code")].map((c) => c.textContent);
    for (const key of SHORTCUTS.flatMap((s) => s.win.split(" "))) expect(guide, key).toContain(key);
  });

  it("says on the homepage when another tool fits better", () => {
    const text = doc("/").querySelector("#compare")!.textContent!.replace(/\s+/g, " ");
    for (const t of TOOLS.filter((t) => t.bestFor)) {
      expect(text, t.name).toContain(t.bestFor!);
    }
  });

  it("dates and sources its competitor comparison", () => {
    const table = doc("/").querySelector("table[data-comparison]");
    expect(table).not.toBeNull();
    expect(table?.querySelector("caption")?.textContent).toMatch(/as of [A-Z][a-z]+ \d{4}/i);
    expect(doc("/compare").querySelectorAll("[data-sources] a[href^='https://']").length).toBeGreaterThanOrEqual(5);
  });
});

describe("asset library", () => {
  it("links a download for every brand file, each served by the site", () => {
    const d = doc("/asset-library");
    for (const f of BRAND_ASSETS.flatMap((a) => a.files)) {
      expect(d.querySelector(`a[href="${f.href}"][download]`), f.href).not.toBeNull();
      expect(existsSync(join(DIST, f.href)), f.href).toBe(true);
    }
  });

  it("packs every brand file into one zip", () => {
    const zip = readFileSync(join(DIST, BRAND_ZIP.href));
    expect(zip.subarray(0, 2).toString()).toBe("PK");
    for (const f of BRAND_ASSETS.flatMap((a) => a.files)) expect(zip.includes(f.href.split("/").pop()!), f.href).toBe(true);
  });
});

describe("site files", () => {
  it("ships the 1200x630 social card every page points to", () => {
    const image = new URL(meta(doc("/"), 'meta[property="og:image"]')).pathname;
    const png = readFileSync(join(DIST, image));
    expect(png.subarray(1, 4).toString()).toBe("PNG");
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630]);
  });

  it("serves robots.txt pointing at the sitemap", () => {
    const robots = readFileSync(join(DIST, "robots.txt"), "utf8");
    expect(robots).toContain(`Sitemap: ${SITE_URL}/sitemap-index.xml`);
    expect(existsSync(join(DIST, "sitemap-index.xml"))).toBe(true);
  });

  it("lists indexable pages in the sitemap and leaves the rest out", () => {
    const xml = readdirSync(DIST).filter((f) => /^sitemap-\d+\.xml$/.test(f)).map((f) => readFileSync(join(DIST, f), "utf8")).join("");
    for (const p of PAGES.filter((p) => !NOINDEX_PATHS.includes(p))) {
      expect(xml).toContain(`<loc>${p === "/" ? `${SITE_URL}/` : `${SITE_URL}${p}`}</loc>`);
    }
    for (const p of NOINDEX_PATHS) expect(xml).not.toContain(`<loc>${SITE_URL}${p}</loc>`);
  });

  it("publishes security.txt with the Wefik contact and a future expiry", () => {
    const txt = readFileSync(join(DIST, ".well-known/security.txt"), "utf8");
    expect(txt).toContain(`Contact: mailto:${CONTACT_EMAIL}`);
    expect(txt).toContain(`Canonical: ${SITE_URL}/.well-known/security.txt`);
    const expires = Date.parse(/^Expires: (.+)$/m.exec(txt)?.[1] ?? "");
    expect(expires).toBeGreaterThan(Date.now());
  });

  it("names every permission of the extension builds it serves on the /permissions page", () => {
    const served = new Set<string>();
    for (const d of DOWNLOADS) {
      const m = JSON.parse(readZipEntry(readFileSync(join(DIST, "downloads", d.file)), "manifest.json").toString("utf8"));
      for (const p of [...(m.permissions ?? []), ...(m.host_permissions ?? [])]) served.add(p);
    }
    // The permissions page must mention each named permission (not host globs like <all_urls>).
    const pageText = doc("/permissions").body.textContent ?? "";
    for (const p of [...served].filter((p) => !p.includes("<"))) {
      expect(pageText, `${p} mentioned on /permissions`).toContain(p);
    }
    // The page should have a table explaining the permissions.
    expect(doc("/permissions").querySelector("table")).not.toBeNull();
  });

  it("serves every download byte-for-byte as checksummed in the release", () => {
    const sums = Object.fromEntries(
      readFileSync(SUMS, "utf8").trim().split("\n").map((l) => l.trim().split(/\s+/)).map(([h, f]) => [f, h]),
    );
    for (const d of DOWNLOADS) {
      const bytes = readFileSync(join(DIST, "downloads", d.file));
      expect(createHash("sha256").update(bytes).digest("hex"), d.file).toBe(sums[d.file]);
    }
  });
});
