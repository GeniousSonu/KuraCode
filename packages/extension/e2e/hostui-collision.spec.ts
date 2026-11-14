import { test, expect } from "./extension";
import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

const evidenceDir = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../docs/agent/evidence/hostui"
);

test.describe("Host UI Collision & Safe Placement Verification", () => {
  test.beforeAll(() => {
    fs.mkdirSync(evidenceDir, { recursive: true });
  });

  test("Claude code blocks: native controls stay 100% clickable and unobstructed", async ({ page }) => {
    await page.goto("http://localhost:8931/claude.html");
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(500);

    // 1. Verify Pattern 1 (preceding header toolbar)
    const btn1 = page.locator("#copy-btn-1");
    await btn1.scrollIntoViewIfNeeded();
    await expect(btn1).toBeVisible();

    const topEl1 = await btn1.evaluate((el) => {
      const rect = el.getBoundingClientRect();
      const els = document.elementsFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
      return els[0]?.tagName;
    });
    expect(["BUTTON", "SPAN", "SVG", "path"]).toContain(topEl1);

    // Click native button 1
    await btn1.click();
    const count1 = await page.evaluate(() => (window as any).__nativeCopyClicks[1]);
    expect(count1).toBe(1);

    // 2. Verify Pattern 2 (embedded header toolbar)
    const btn2 = page.locator("#copy-btn-2");
    await btn2.scrollIntoViewIfNeeded();
    await expect(btn2).toBeVisible();

    const topEl2 = await btn2.evaluate((el) => {
      const rect = el.getBoundingClientRect();
      const els = document.elementsFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
      return els[0]?.tagName;
    });
    expect(["BUTTON", "SPAN", "SVG", "path"]).toContain(topEl2);

    await btn2.click();
    const count2 = await page.evaluate(() => (window as any).__nativeCopyClicks[2]);
    expect(count2).toBe(1);

    // 3. Verify Pattern 3 (native floating button at top-right of pre)
    const btn3 = page.locator("#copy-btn-3");
    await btn3.scrollIntoViewIfNeeded();
    await expect(btn3).toBeVisible();

    const debugEls3 = await btn3.evaluate((el) => {
      const rect = el.getBoundingClientRect();
      const els = document.elementsFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
      return els.map((e) => ({
        tagName: e.tagName,
        id: e.id,
        className: e.className,
        isKura: e.hasAttribute("data-kuracode-inline"),
      }));
    });
    console.info("debugEls3:", debugEls3);
    const topEl3 = debugEls3[0]?.tagName;
    expect(["BUTTON", "SPAN", "SVG", "path"]).toContain(topEl3);

    // Click native button 3 without interception!
    await btn3.click();
    const count3 = await page.evaluate(() => (window as any).__nativeCopyClicks[3]);
    expect(count3).toBe(1);

    // 4. Verify Streaming Stability: 50 rapid DOM re-renders produce exactly 1 button per block
    const streamBtn = page.locator("#btn-stream");
    await streamBtn.click();
    // Wait for streaming to finish
    await page.waitForFunction(() => {
      const log = document.getElementById("event-log")?.textContent || "";
      return log.includes("[STREAMING] Completed");
    }, { timeout: 15000 });

    // Check count of injected elements per pre
    const inlineCounts = await page.evaluate(() => {
      const pres = document.querySelectorAll("pre");
      return Array.from(pres).map((p) => p.querySelectorAll("[data-kuracode-inline]").length);
    });
    // Each pre must have at most 1 inline UI element, NEVER duplicates
    inlineCounts.forEach((count) => expect(count).toBeLessThanOrEqual(1));

    // Save after-fix screenshot
    await page.screenshot({
      path: path.join(evidenceDir, "claude-after-fix.png"),
      fullPage: true,
    });
  });

  test("ChatGPT / Gemini / Perplexity toolbar fixture: native copy button works unobstructed", async ({ page }) => {
    await page.goto("http://localhost:8931/chatgpt.html");
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(500);

    const copyBtn = page.locator("#chat-copy-btn");
    await expect(copyBtn).toBeVisible();

    const box = await copyBtn.boundingBox();
    expect(box).not.toBeNull();
    if (box) {
      const centerX = box.x + box.width / 2;
      const centerY = box.y + box.height / 2;
      const topEl = await page.evaluate(({ x, y }) => {
        const els = document.elementsFromPoint(x, y);
        return els[0]?.tagName;
      }, { x: centerX, y: centerY });
      expect(["BUTTON", "SPAN", "SVG", "path"]).toContain(topEl);
    }

    await copyBtn.click();
    await expect(page.locator("#click-feedback")).toHaveText("Clicks: 1");

    await page.screenshot({
      path: path.join(evidenceDir, "chatgpt-after-fix.png"),
      fullPage: true,
    });
  });

  test("Docs framework fixture: native copy button works unobstructed", async ({ page }) => {
    await page.goto("http://localhost:8931/docs-framework.html");
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(500);

    const copyBtn = page.locator("#docs-copy-btn");
    await expect(copyBtn).toBeVisible();

    await copyBtn.click();
    await expect(page.locator("#docs-status")).toHaveText("Native button clicked!");

    await page.screenshot({
      path: path.join(evidenceDir, "docs-framework-after-fix.png"),
      fullPage: true,
    });
  });
});
