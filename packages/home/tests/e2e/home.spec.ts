import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const VIEWPORTS = [
  { name: "small phone", width: 320, height: 640 },
  { name: "phone", width: 375, height: 812 },
  { name: "tablet", width: 768, height: 1024 },
  { name: "desktop", width: 1440, height: 900 },
];
const PAGES = ["/", "/download", "/compare", "/docs", "/changelog", "/privacy", "/terms", "/permissions", "/security", "/pricing", "/support", "/about", "/demo", "/asset-library"];

async function noHorizontalOverflow(page: Page) {
  const { scroll, client } = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, client: document.documentElement.clientWidth }));
  expect(scroll, "page scrolls sideways").toBeLessThanOrEqual(client);
}

for (const vp of VIEWPORTS) {
  test(`homepage fits a ${vp.name} screen`, async ({ page }) => {
    await page.setViewportSize(vp);
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByRole("link", { name: /download/i }).first()).toBeVisible();
    await noHorizontalOverflow(page);
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.waitForTimeout(400);
    await noHorizontalOverflow(page);
  });
}

for (const path of PAGES.slice(1)) {
  test(`${path} fits the smallest phone screen`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto(path);
    await noHorizontalOverflow(page);
  });
}

test("keyboard users can skip straight to the content", async ({ page }) => {
  await page.goto("/");
  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: /skip to content/i });
  await expect(skip).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/#main$/);
});

test("the phone menu opens and closes from the keyboard", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/");
  const toggle = page.getByRole("button", { name: /menu/i });
  await toggle.focus();
  await page.keyboard.press("Enter");
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByRole("navigation", { name: /primary/i }).getByRole("link", { name: /compare/i })).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("navigation", { name: /primary/i }).getByRole("link").first()).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
});

test("reduced motion turns off smooth scrolling and shows everything", async ({ browser }) => {
  const context = await browser.newContext({ reducedMotion: "reduce" });
  const page = await context.newPage();
  await page.goto("/");
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => document.documentElement.classList.contains("lenis"))).toBe(false);
  const hidden = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>("[data-reveal]")].filter((el) => getComputedStyle(el).opacity !== "1").length,
  );
  expect(hidden).toBe(0);
  await context.close();
});

test("smooth scrolling is on when motion is allowed", async ({ page }) => {
  await page.goto("/");
  await expect.poll(() => page.evaluate(() => document.documentElement.classList.contains("lenis"))).toBe(true);
});

for (const path of PAGES) {
  test(`${path} loads without console errors or third-party requests`, async ({ page }) => {
    const errors: string[] = [];
    const foreign: string[] = [];
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("request", (r) => {
      const url = new URL(r.url());
      if (!["localhost", "127.0.0.1"].includes(url.hostname) && url.protocol.startsWith("http")) foreign.push(r.url());
    });
    await page.goto(path);
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.waitForTimeout(500);
    expect(errors).toEqual([]);
    expect(foreign).toEqual([]);
  });
}

for (const path of ["/", "/download", "/pricing", "/compare", "/privacy", "/docs", "/asset-library"]) {
  test(`${path} has no serious accessibility problems`, async ({ browser }) => {
    const context = await browser.newContext({ reducedMotion: "reduce" });
    const page = await context.newPage();
    await page.goto(path);
    const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
    const serious = violations.filter((v) => v.impact === "serious" || v.impact === "critical");
    expect(serious.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
    await context.close();
  });
}

test("the download button serves the real extension zip", async ({ page, request }) => {
  await page.goto("/download");
  const link = page.getByRole("link", { name: /download for chrome/i }).first();
  const href = await link.getAttribute("href");
  expect(href).toMatch(/^\/downloads\/kuracode-chrome-\d+\.\d+\.\d+\.zip$/);
  const res = await request.get(href!);
  expect(res.status()).toBe(200);
  expect((await res.body()).subarray(0, 2).toString()).toBe("PK");
});

test("content below the fold is focusable before it animates in", async ({ page }) => {
  await page.goto("/");
  const question = page.locator("#faq summary").first();
  await question.focus();
  await expect(question).toBeFocused();
  await expect.poll(() => question.evaluate((el) => getComputedStyle(el.closest("details")!).opacity)).toBe("1");
});

test("FAQ answers open and close", async ({ page }) => {
  await page.goto("/");
  const q = page.locator("#faq details").first();
  await q.locator("summary").click();
  await expect(q).toHaveAttribute("open", "");
  await q.locator("summary").click();
  await expect(q).not.toHaveAttribute("open", "");
});
