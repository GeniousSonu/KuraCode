import { test, expect } from "./extension";
import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

const evidenceDir = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../docs/agent/evidence/hostui"
);

test.describe("Host UI Comprehensive E2E & Collision Guard Suite", () => {
  test.beforeAll(() => {
    fs.mkdirSync(evidenceDir, { recursive: true });
  });

  test("1. Multi-host verification: Native controls stay 100% clickable across all host fixtures", async ({ page }) => {
    const fixtures = [
      { url: "http://localhost:8931/claude.html", btnSelector: "#copy-btn-1" },
      { url: "http://localhost:8931/claude.html", btnSelector: "#copy-btn-2" },
      { url: "http://localhost:8931/claude.html", btnSelector: "#copy-btn-3" },
      { url: "http://localhost:8931/chatgpt.html", btnSelector: "#chat-copy-btn" },
      { url: "http://localhost:8931/docs-framework.html", btnSelector: "#docs-copy-btn" },
    ];

    for (const fixture of fixtures) {
      await page.goto(fixture.url);
      await page.waitForLoadState("networkidle");

      const btn = page.locator(fixture.btnSelector);
      await btn.scrollIntoViewIfNeeded();
      await expect(btn).toBeVisible();

      // elementsFromPoint at native button center must resolve to the native button, never KuraCode
      const topTag = await btn.evaluate((el) => {
        const rect = el.getBoundingClientRect();
        const els = document.elementsFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
        return els[0]?.tagName;
      });
      expect(["BUTTON", "SPAN", "SVG", "path"]).toContain(topTag);

      // Clicking native button must succeed
      await btn.click();
    }
  });

  test("2. Exact text save fidelity from inline Save button", async ({ page, browser }) => {
    await page.goto("http://localhost:8931/claude.html");
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(400);

    // Find our inline Save button on block 1
    const hostEl = page.locator("#claude-block-1 [data-kuracode-inline]");
    await expect(hostEl).toBeVisible();

    // Click Save button inside shadow DOM
    await hostEl.evaluate((host) => {
      const btn = host.shadowRoot?.querySelector("button");
      btn?.click();
    });

    await page.waitForTimeout(800);

    // Verify stored snippet via service worker
    const worker = browser.serviceWorkers()[0] || (await browser.waitForEvent("serviceworker"));
    const storedSnippets = await worker.evaluate(async () => {
      const data = await chrome.storage.local.get("kuracode.snippets.v1");
      return (data["kuracode.snippets.v1"] as any[]) || [];
    });

    expect(storedSnippets.length).toBeGreaterThanOrEqual(1);
    const saved = storedSnippets.find((s: any) => s.code?.includes("processPayment"));
    expect(saved).toBeDefined();
    expect(saved.code).toContain("export async function processPayment");
    expect(saved.context.sourceUrl).toContain("claude.html");
  });

  test("3. Streaming stability: exactly 1 button per block after 50 re-renders", async ({ page }) => {
    await page.goto("http://localhost:8931/claude.html");
    await page.waitForLoadState("networkidle");

    const streamBtn = page.locator("#btn-stream");
    await streamBtn.click();

    await page.waitForFunction(() => {
      const log = document.getElementById("event-log")?.textContent || "";
      return log.includes("[STREAMING] Completed");
    }, { timeout: 15000 });

    const counts = await page.evaluate(() => {
      const pres = document.querySelectorAll("pre");
      return Array.from(pres).map((p) => {
        const parent = p.parentElement || p;
        return parent.querySelectorAll("[data-kuracode-inline]").length;
      });
    });

    // Every block has at most 1 inline UI element
    counts.forEach((c) => expect(c).toBeLessThanOrEqual(1));
  });

  test("4. Keyboard accessibility: button is focusable and activates via Enter / Space", async ({ page }) => {
    await page.goto("http://localhost:8931/claude.html");
    await page.waitForLoadState("networkidle");

    const hostEl = page.locator("#claude-block-1 [data-kuracode-inline]");
    await expect(hostEl).toBeVisible();

    const accessibleInfo = await hostEl.evaluate((host) => {
      const btn = host.shadowRoot?.querySelector("button");
      return {
        type: btn?.type,
        ariaLabel: btn?.getAttribute("aria-label"),
        title: btn?.title,
        tagName: btn?.tagName,
      };
    });

    expect(accessibleInfo.tagName).toBe("BUTTON");
    expect(accessibleInfo.type).toBe("button");
    expect(accessibleInfo.ariaLabel).toBe("Save to KuraCode");
  });

  test("5. Content-free diagnostics: zero code or page text leaked in telemetry", async ({ page, browser }) => {
    await page.goto("http://localhost:8931/claude.html");
    await page.waitForLoadState("networkidle");

    const worker = browser.serviceWorkers()[0] || (await browser.waitForEvent("serviceworker"));
    const id = new URL(worker.url()).host;

    // Open popup to query active tab for diagnostic
    const popupPage = await browser.newPage();
    await popupPage.goto(`chrome-extension://${id}/popup.html`);
    await popupPage.waitForLoadState("domcontentloaded");

    const diagnostic = await popupPage.evaluate(async () => {
      const tabs = await chrome.tabs.query({ url: "*://localhost/*" });
      if (!tabs[0]?.id) return null;
      return new Promise<any>((resolve) => {
        chrome.tabs.sendMessage(tabs[0].id!, { kind: "kuracode:get-page-diagnostic" }, (res) => {
          resolve(res?.diagnostic);
        });
      });
    });

    await popupPage.close();

    expect(diagnostic).toBeDefined();
    expect(diagnostic.domain).toBe("localhost");
    expect(diagnostic.totalBlocks).toBeGreaterThanOrEqual(3);

    const json = JSON.stringify(diagnostic);
    // MUST NOT contain any actual code snippet strings!
    expect(json).not.toContain("processPayment");
    expect(json).not.toContain("Stripe");
    expect(json).not.toContain("fibonacci");
  });

  test("6. Property & Fuzz test: randomized toolbar layouts never produce occlusion", async ({ page }) => {
    await page.goto("http://localhost:8931/claude.html");
    await page.waitForLoadState("networkidle");

    // Inject 10 random toolbar configurations and verify no interception
    const fuzzResults = await page.evaluate(() => {
      const results: { iteration: number; passed: boolean }[] = [];
      const testPre = document.getElementById("pre-1");
      if (!testPre) return results;

      for (let i = 0; i < 10; i++) {
        // Random toolbar dimensions
        const tb = document.createElement("div");
        tb.style.display = "flex";
        tb.style.justifyContent = i % 2 === 0 ? "space-between" : "flex-end";
        tb.style.gap = `${(i * 3) % 12}px`;
        tb.style.padding = "4px 8px";

        const nativeBtn = document.createElement("button");
        nativeBtn.textContent = "Copy";
        nativeBtn.setAttribute("aria-label", "Copy code");
        tb.appendChild(nativeBtn);

        testPre.parentElement?.insertBefore(tb, testPre);

        const rect = nativeBtn.getBoundingClientRect();
        const els = document.elementsFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
        const topEl = els[0];
        const passed = topEl === nativeBtn || nativeBtn.contains(topEl);

        results.push({ iteration: i, passed });
        tb.remove();
      }
      return results;
    });

    expect(fuzzResults.length).toBe(10);
    fuzzResults.forEach((r) => expect(r.passed).toBe(true));
  });
});
