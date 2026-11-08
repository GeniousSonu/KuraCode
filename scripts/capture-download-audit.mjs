/* global document */
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { chromium } = require("../packages/extension/node_modules/@playwright/test");

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const folderName = process.env.TARGET_FOLDER || "download-after";
const outputDir = path.resolve(__dirname, `../docs/agent/evidence/design/${folderName}`);
fs.mkdirSync(outputDir, { recursive: true });

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript",
  ".css": "text/css",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".json": "application/json",
};

const viewports = [
  { name: "desktop-1280", width: 1280, height: 800 },
  { name: "tablet-768", width: 768, height: 1024 },
  { name: "mobile-375", width: 375, height: 667 },
];

const themes = ["light", "dark"];

async function main() {
  const root = path.resolve(__dirname, "..");
  const distDir = path.join(root, "packages/web/dist");

  const server = http.createServer((req, res) => {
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

  const port = await new Promise((resolve) => {
    server.listen(0, () => resolve(server.address().port));
  });

  const targetUrl = process.env.DOWNLOAD_URL || `http://localhost:${port}/download`;
  console.log(`Starting after-audit screenshots for ${targetUrl}...`);
  const browser = await chromium.launch({ headless: true });

  for (const vp of viewports) {
    for (const theme of themes) {
      const context = await browser.newContext({
        viewport: { width: vp.width, height: vp.height },
        colorScheme: theme,
      });
      const page = await context.newPage();
      console.log(`Loading ${targetUrl} [${vp.name}] [${theme}]...`);
      await page.goto(targetUrl, { waitUntil: "domcontentloaded", timeout: 15000 });
      await page.waitForTimeout(1000);

      // Force theme class if needed
      await page.evaluate((th) => {
        if (th === "dark") {
          document.documentElement.classList.add("dark");
          document.documentElement.classList.remove("light");
        } else {
          document.documentElement.classList.add("light");
          document.documentElement.classList.remove("dark");
        }
      }, theme);
      await page.waitForTimeout(500);

      const filename = path.join(outputDir, `${vp.name}-${theme}.png`);
      await page.screenshot({ path: filename, fullPage: true });
      console.log(`Saved screenshot: ${filename}`);
      await context.close();
    }
  }

  await browser.close();
  server.close();
  console.log("All after screenshots captured successfully.");
}

main().catch((err) => {
  console.error("Error capturing screenshots:", err);
  process.exit(1);
});
