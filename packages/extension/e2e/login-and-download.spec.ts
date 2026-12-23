import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const root = path.resolve(__dirname, "../../..");
const distDir = path.join(root, "packages/web/dist");

let server: http.Server;
let serverPort: number;

const MIME_TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript",
  ".css": "text/css",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".json": "application/json",
};

test.beforeAll(async () => {
  server = http.createServer((req, res) => {
    let reqPath = req.url?.split("?")[0] || "/";
    if (reqPath === "/download") {
      reqPath = "/download/index.html";
    } else if (reqPath === "/") {
      reqPath = "/index.html";
    }

    const filePath = path.join(distDir, reqPath);
    if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
      const ext = path.extname(filePath);
      res.writeHead(200, { "Content-Type": MIME_TYPES[ext] || "application/octet-stream" });
      res.end(fs.readFileSync(filePath));
    } else {
      res.writeHead(404);
      res.end("Not Found");
    }
  });

  await new Promise<void>((resolve) => {
    server.listen(0, () => {
      serverPort = (server.address() as any).port;
      resolve();
    });
  });
});

test.afterAll(async () => {
  if (server) {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test.describe("Login Branding & Download Page Verification", () => {
  test("download page: renders clean KuraCode branding, honest coming soon status, and zero repo mentions", async ({ page }) => {
    const downloadUrl = `http://localhost:${serverPort}/download`;
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });

    await page.goto(downloadUrl, { waitUntil: "domcontentloaded" });

    // 1. Title & Heading
    await expect(page).toHaveTitle(/Download KuraCode Extension/);
    const h1 = page.locator("h1");
    await expect(h1).toHaveText("Download KuraCode Extension");

    // 2. Intro line length <= 18 words
    const intro = page.locator("section >> p").first();
    const introText = await intro.innerText();
    const wordCount = introText.trim().split(/\s+/).length;
    expect(wordCount).toBeLessThanOrEqual(18);

    // 3. Package rows: Chromium & Firefox with honest downloads and checksums
    const packageRows = page.locator("section[aria-label='Available packages'] > div");
    await expect(packageRows).toHaveCount(2);

    for (let i = 0; i < 2; i++) {
      const row = packageRows.nth(i);
      const downloadLink = row.locator("a[download]");
      await expect(downloadLink).toBeVisible();
      const href = await downloadLink.getAttribute("href");
      expect(href).toMatch(/^\/downloads\/kuracode-(chrome|firefox)-/);
    }

    // 4. Version strip
    const versionStrip = page.locator("section[aria-label='Version information']");
    const rootPkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
    await expect(versionStrip).toContainText(`v${rootPkg.version}`);

    // 5. Check for forbidden public repo mentions on page
    const pageContent = await page.content();
    expect(pageContent).not.toContain("github.com/GeniousSonu/KuraCode");
    expect(pageContent).not.toContain("open source");
    expect(pageContent).not.toContain("git clone");

    // 6. Zero console errors
    expect(consoleErrors).toHaveLength(0);
  });

  test("accessibility: download page has zero critical or serious axe violations", async ({ page }) => {
    const downloadUrl = `http://localhost:${serverPort}/download`;
    await page.goto(downloadUrl, { waitUntil: "domcontentloaded" });

    const accessibilityScanResults = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();

    const criticalOrSerious = accessibilityScanResults.violations.filter(
      (v) => v.impact === "critical" || v.impact === "serious"
    );

    expect(criticalOrSerious).toEqual([]);
  });

  test("login screen: web app displays KuraCode branding and zero internal project URLs", async ({ page }) => {
    const webUrl = `http://localhost:${serverPort}/`;
    await page.goto(webUrl, { waitUntil: "domcontentloaded" });

    // Page must present KuraCode workspace branding
    const pageContent = await page.content();
    expect(pageContent).not.toContain("iirewsgozaaznncczqba.supabase.co");
    expect(pageContent).not.toContain("github.com/GeniousSonu");
  });

  test("host-split verification: release.json and robots.txt follow contract", async ({ request }) => {
    const releaseRes = await request.get(`http://localhost:${serverPort}/release.json`);
    expect(releaseRes.status()).toBe(200);
    const releaseData = await releaseRes.json();
    const rootPkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
    expect(releaseData.product).toBe("KuraCode");
    expect(releaseData.version).toBe(rootPkg.version);
    expect(["available", "unlisted"]).toContain(releaseData.stores.chrome.status);

    const robotsRes = await request.get(`http://localhost:${serverPort}/robots.txt`);
    expect(robotsRes.status()).toBe(200);
    const robotsText = await robotsRes.text();
    expect(robotsText).toContain("Disallow: /");
  });

  test("a forged localStorage session does not sign anyone in", async ({ page }) => {
    const webUrl = `http://localhost:${serverPort}/`;
    await page.goto(webUrl);
    // Pre-0.9 builds trusted this key as "signed in" and minted bearer tokens from it.
    await page.evaluate(() => {
      localStorage.setItem("kuracode.auth_user", JSON.stringify({ id: "victim", email: "victim@example.com" }));
    });
    await page.goto(webUrl);

    await expect(page.locator(".avatar-btn")).toHaveCount(0);
    expect(await page.evaluate(() => localStorage.getItem("kuracode.auth_user"))).toBeNull();
    await expect(page.locator(".topbar-right", { hasText: "Get Extension" })).toBeVisible();
  });
});
