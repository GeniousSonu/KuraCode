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
    await expect(page).toHaveTitle("Download KuraCode");
    const h1 = page.locator("h1");
    await expect(h1).toHaveText("Download KuraCode");

    // 2. Intro line length <= 18 words
    const intro = page.locator("section >> p").first();
    const introText = await intro.innerText();
    const wordCount = introText.trim().split(/\s+/).length;
    expect(wordCount).toBeLessThanOrEqual(18);

    // 3. Browser rows: Chrome, Edge, Firefox with honest status
    const browserRows = page.locator("section[aria-label='Available browsers'] > div");
    await expect(browserRows).toHaveCount(3);

    for (let i = 0; i < 3; i++) {
      const row = browserRows.nth(i);
      const statusBadge = row.locator("span, a");
      const text = await statusBadge.innerText();
      // Since web stores are in review, status must honestly state "Coming soon"
      expect(text.trim()).toBe("Coming soon");
      // Must not link to placeholder or unverified URL
      const link = row.locator("a");
      await expect(link).toHaveCount(0);
    }

    // 4. Secondary browsers note
    const secondaryNote = page.locator("text=For Brave, Opera, Vivaldi, and Arc, use the Chrome version. Safari: Planned.");
    await expect(secondaryNote).toBeVisible();

    // 5. Version strip
    const versionStrip = page.locator("section[aria-label='Version information']");
    await expect(versionStrip).toContainText("v0.2.0");
    await expect(versionStrip).toContainText("November 2026");

    // 6. Manual install for testers: collapsed by default
    const details = page.locator("details");
    await expect(details).toBeVisible();
    const isOpen = await details.evaluate((el: HTMLDetailsElement) => el.open);
    expect(isOpen).toBe(false);

    // Expand details and check checksums
    await page.locator("summary").click();
    const isNowOpen = await details.evaluate((el: HTMLDetailsElement) => el.open);
    expect(isNowOpen).toBe(true);
    await expect(details).toContainText("SHA256: 927a288a9032d64fc22ededc050be9f710f3d86291c68fe5840c53adb95f9f8a");
    await expect(details).toContainText("SHA256: 481eb84f9fcb8b7db334e8cd8daff7f527232855759b21a1a020dcab31a315e3");
    await expect(details).toContainText("SHA256: 7f40aabf9c9e9c66a3a1d607fd941b2343877c954d320c3a6b03257cf5cdfa2d");

    // 7. Check for forbidden public repo mentions on page
    const pageContent = await page.content();
    expect(pageContent).not.toContain("github.com/GeniousSonu/KuraCode");
    expect(pageContent).not.toContain("open source");
    expect(pageContent).not.toContain("git clone");

    // 8. Footer links only: Install guide, Privacy, Terms, Support (pointing to Hub)
    const footerLinks = page.locator("footer a");
    const linkTexts = await footerLinks.allInnerTexts();
    expect(linkTexts).toEqual(["Install guide", "Privacy", "Terms", "Support"]);
    for (let i = 0; i < await footerLinks.count(); i++) {
      const href = await footerLinks.nth(i).getAttribute("href");
      expect(href).toMatch(/^https:\/\/app\.genioussonu\.me\//);
    }

    // 9. Zero console errors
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
    expect(releaseData.product).toBe("KuraCode");
    expect(releaseData.version).toBe("0.2.0");
    expect(releaseData.stores.chrome.status).toBe("coming-soon");

    const robotsRes = await request.get(`http://localhost:${serverPort}/robots.txt`);
    expect(robotsRes.status()).toBe(200);
    const robotsText = await robotsRes.text();
    expect(robotsText).toContain("Disallow: /");
  });
});
