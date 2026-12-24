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
    await expect(page.getByRole("link", { name: "Get the extension" }).first()).toBeVisible();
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
  const toggle = page.getByRole("button", { name: "Menu" });
  const links = page.getByRole("navigation", { name: "Menu" }).getByRole("link");
  await expect(links.first()).toBeHidden();
  await toggle.focus();
  await page.keyboard.press("Enter");
  await expect(links.first()).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(links.first()).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(links.first()).toBeHidden();
  await expect(toggle).toBeFocused();
  await toggle.click();
  await links.filter({ hasText: "How it works" }).click();
  await expect(links.first()).toBeHidden();
  await expect(page).toHaveURL(/#how$/);
});

test("reduced motion turns off smooth scrolling and shows everything", async ({ browser }) => {
  const context = await browser.newContext({ reducedMotion: "reduce" });
  const page = await context.newPage();
  await page.goto("/");
  expect(await page.evaluate(() => [...document.documentElement.classList])).toEqual([]);
  // The finished picture is there without scrolling to it first.
  const faded = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>("main :is(h1, h2, h3, p, img, li)")].filter((el) => el.checkVisibility() && !el.checkVisibility({ opacityProperty: true, visibilityProperty: true })).map((el) => el.outerHTML.slice(0, 80)));
  expect(faded).toEqual([]);
  await context.close();
});

test("without JavaScript the page still says everything", async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.locator("[data-entry]")).toHaveCount(3);
  await expect(page.locator("[data-entry]").first()).toBeVisible();
  await expect(page.getByRole("link", { name: "Download for Chrome" })).toHaveAttribute("href", /kuracode-chrome-.+\.zip$/);
  // Buttons that would do nothing aren't shown.
  await expect(page.getByRole("button", { name: "Save", exact: true })).toHaveCount(0);
  await context.close();
});

test("smooth scrolling is on when motion is allowed", async ({ page }) => {
  await page.goto("/");
  await expect.poll(() => page.evaluate(() => document.documentElement.classList.contains("lenis"))).toBe(true);
});

for (const path of [...PAGES, "/app"]) {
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

for (const path of PAGES) {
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

test("what the visitor saves in the first demo ends up in the library next to it", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/");
  const demo = page.locator("[data-save-demo]");
  await expect(demo.getByText("Nothing saved yet.")).toBeVisible();
  const save = demo.getByRole("button", { name: "Save", exact: true });
  await expect(save).toHaveCount(3);
  await save.nth(1).click();
  await expect(demo.getByText("slug(text)").first()).toBeVisible();
  await expect(demo.getByRole("status")).toContainText("6 line numbers removed");
  await demo.getByRole("button", { name: "Copy" }).click();
  await expect(demo.getByRole("button", { name: "Copied" })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/^from functools import lru_cache\n\n@lru_cache/);
  await save.last().click(); // the password: two are left, this is the second
  await expect(demo.getByText("Kept on this device")).toBeVisible();
  await expect(demo.getByText("2 snippets")).toBeVisible();
});

test("a sample opens in the web app from its link, with the code in it", async ({ page }) => {
  await page.goto("/");
  const demo = page.locator("[data-save-demo]");
  await demo.getByRole("button", { name: "Save", exact: true }).nth(1).click();
  await demo.getByRole("link", { name: "Open as a link" }).click();
  await expect(page).toHaveURL(/\/s#/);
  await expect(page.getByRole("heading", { name: "slug(text)" })).toBeVisible();
  await expect(page.getByText("lru_cache").first()).toBeVisible();
});

test("the search demo finds, filters and clears", async ({ page }) => {
  await page.goto("/");
  const demo = page.locator("[data-search-demo]");
  const rows = demo.locator("[data-i]:visible");
  const all = await rows.count();
  const search = demo.getByRole("searchbox");
  await search.fill("lang:sql");
  await expect(rows).toHaveCount(2);
  await expect(demo.getByRole("button", { name: /^SQL/ })).toHaveAttribute("aria-pressed", "true");
  await search.fill("timeout");
  await expect(demo.locator("mark").first()).toHaveText(/timeout/i);
  await search.fill("nothing has these words");
  await expect(rows).toHaveCount(0);
  await demo.getByRole("button", { name: "Clear the search" }).click();
  await expect(rows).toHaveCount(all);
  await expect(search).toBeFocused();
});

test("in the live demo a change made offline arrives when the laptop is back", async ({ page }) => {
  await page.goto("/");
  const demo = page.locator("[data-live-demo]");
  const [laptop, home] = [demo.locator('[data-side="0"]'), demo.locator('[data-side="1"]')];
  await laptop.getByRole("button", { name: "Pin" }).click();
  await expect(home.getByRole("button", { name: "Pinned" })).toBeVisible();
  const net = demo.getByRole("switch", { name: "Laptop has internet" });
  await net.click();
  await laptop.getByRole("textbox").fill("slugify");
  await expect(laptop.getByText("Offline, saved here")).toBeVisible();
  await page.waitForTimeout(900);
  await expect(home.getByRole("textbox")).toHaveValue("slug(text)");
  await net.click();
  await expect(home.getByRole("textbox")).toHaveValue("slugify");
});

test("the switches say what each feature sends", async ({ page }) => {
  await page.goto("/");
  const section = page.locator("[data-leaves]");
  await expect(section.getByText("Off. Sends nothing.")).toHaveCount(4);
  await section.getByRole("switch", { name: "Link with the code inside" }).click();
  await expect(section.getByRole("status")).toHaveText("Still nothing leaves your browser.");
  await section.getByRole("switch", { name: "Sign in" }).click();
  await expect(section.getByRole("status")).toContainText("Only what is written next to the green switches is sent.");
});

test("the keys can be pressed, and other keys keep working", async ({ page }) => {
  await page.goto("/");
  const board = page.locator("[data-board]");
  await board.getByRole("button", { name: /Copy a snippet/ }).click();
  await expect(board.locator("[data-says]")).toHaveText("Copy a snippet");
  await page.keyboard.press("p");
  await expect(board.locator("[data-says]")).toHaveText("Pin or unpin a snippet");
  await page.keyboard.press("Enter");
  await expect(board.locator("[data-says]")).toHaveText("Open a snippet");
  await page.keyboard.press("Tab");
  const pin = board.getByRole("button", { name: /Pin or unpin/ });
  await expect(pin).toBeFocused();
  // Somebody who came here with the keyboard presses the key that has the focus.
  await page.keyboard.press("Enter");
  await expect(board.locator("[data-says]")).toHaveText("Pin or unpin a snippet");
  await expect(pin).toHaveAttribute("aria-pressed", "true");
});

test("the app next door installs for offline use, and pages say so when there is no network", async ({ page, context }) => {
  await page.goto("/app");
  await expect(page.getByRole("searchbox").first()).toBeVisible();
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => {}));
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole("searchbox").first()).toBeVisible();
  await page.goto("/pricing");
  await expect(page.getByRole("heading", { name: /offline/i })).toBeVisible();
  await context.setOffline(false);
  await page.goto("/pricing");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/Free and Pro/);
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
