import type { Page } from "@playwright/test";
import { expect, pressCapture, saved, test } from "./extension";

const site = (page: string) => `http://localhost:8931/${page}`;

/** What the message on the page says. Its shadow root is closed, so only the developer tools can see in. */
async function toast(page: Page): Promise<string> {
  const { root } = await (await page.context().newCDPSession(page)).send("DOM.getDocument", { depth: -1, pierce: true });
  const text = (n: typeof root): string => n.nodeValue || [...(n.shadowRoots ?? []), ...(n.children ?? [])].map(text).join("");
  const find = (n: typeof root): typeof root | undefined => (n.attributes?.includes("data-kuracode-toast") ? n : (n.children ?? []).map(find).find(Boolean));
  const host = find(root);
  return host ? text(host) : "";
}

test("the shortcut saves selected code with where it came from", async ({ page, worker }) => {
  await page.goto(site("stackoverflow.html"));
  await expect(page.locator("pre[data-kuracode-ui]").first()).toBeAttached();
  await page.locator("pre code").first().selectText();
  await pressCapture(worker);
  await expect.poll(async () => (await saved(worker)).length).toBe(1);
  const [s] = await saved(worker);
  expect(s).toMatchObject({ language: "python", domain: "localhost", sourceUrl: site("stackoverflow.html"), origin: "code_block", pageTitle: await page.title() });
  await expect(page.locator("[data-kuracode-toast]")).toBeAttached();
});

test("the button saves clean code and doesn't move the page", async ({ page, worker }) => {
  await page.goto(site("github.html"));
  const pre = page.locator("pre[data-kuracode-ui]").first();
  await expect(pre).toBeAttached();
  const before = await pre.boundingBox();
  await pre.hover();
  await pre.getByRole("button", { name: "Save to KuraCode" }).click();
  await expect.poll(async () => (await saved(worker)).map((s) => s.code)).toEqual(["function greet(name) {\n  return `Hello, ${name}`;\n}"]);
  expect((await saved(worker))[0].raw).toContain("1 ");
  expect(await pre.boundingBox()).toEqual(before);
});

test("it reaches code inside open shadow roots, and pages with a strict security policy", async ({ page, worker }) => {
  await page.goto(site("shadow-dom.html"));
  const pre = page.locator("mdn-code-example pre[data-kuracode-ui]");
  await pre.hover();
  await pre.getByRole("button", { name: "Save to KuraCode" }).click();
  await expect.poll(async () => (await saved(worker)).map((s) => s.code)).toEqual(["const doubled = [1, 2, 3].map((n) => n * 2);"]);

  const blocked: string[] = [];
  page.on("pageerror", (e) => blocked.push(e.message));
  await page.goto(site("csp-shadow.html"));
  await page.waitForLoadState("networkidle");
  expect(blocked).toEqual([]);
});

test("saving the same code twice keeps one", async ({ page, worker }) => {
  await page.goto(site("simple.html"));
  await expect(page.locator("pre[data-kuracode-ui]")).toBeAttached();
  await page.locator("pre").first().selectText();
  await pressCapture(worker);
  await expect.poll(async () => (await saved(worker)).length).toBe(1);
  await pressCapture(worker);
  await expect.poll(() => toast(page)).toBe("Already in Personal Space");
  expect(await saved(worker)).toHaveLength(1);
});

test("a page can't press the button itself", async ({ page, worker }) => {
  await page.goto(site("simple.html"));
  const button = page.locator("[data-kuracode-inline] button").first();
  await expect(button).toBeAttached();
  await button.evaluate((b: HTMLElement) => {
    b.click();
    b.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
  });
  await page.waitForTimeout(400);
  expect(await saved(worker)).toHaveLength(0);
});

test("a snippet can be put into a field on a page, and undone", async ({ page, worker }) => {
  await page.goto(site("simple.html"));
  await expect(page.locator("pre[data-kuracode-ui]")).toBeAttached();
  await page.evaluate(() => {
    const field = document.createElement("textarea");
    field.id = "field";
    field.value = "before ";
    field.addEventListener("input", () => (field.dataset.changed = "yes"));
    document.body.prepend(field);
    field.focus();
    field.setSelectionRange(7, 7);
  });
  await worker.evaluate(async () => {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    await chrome.tabs.sendMessage(tab.id!, { kind: "kuracode:insert", text: "let a = 1;\nlet b = 2;" });
  });
  await expect(page.locator("#field")).toHaveValue("before let a = 1;\nlet b = 2;");
  await expect(page.locator("#field")).toHaveAttribute("data-changed", "yes");
  await page.keyboard.press("Control+z");
  await expect(page.locator("#field")).toHaveValue("before ");
});
