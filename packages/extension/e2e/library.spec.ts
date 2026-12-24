/** The library without an account: everything works, and nothing asks the network for anything. */
import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { expect, saved, test } from "./extension";

const add = async (page: Page, code: string, title = "") => {
  await page.getByRole("button", { name: "New", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "New snippet" });
  await dialog.getByRole("textbox", { name: "Code" }).fill(code);
  if (title) await dialog.getByLabel("Title").fill(title);
  await page.keyboard.press("Control+Enter");
  await expect(dialog).toBeHidden();
};
const rows = (page: Page) => page.locator("[data-row]");

test.afterEach(({ problems }) => expect(problems).toEqual([]));

test("a snippet's whole life in the popup", async ({ open, worker }) => {
  const popup = await open("popup.html");
  await expect(popup.getByText("Keep the code you'll need again")).toBeVisible();
  await add(popup, "export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));");
  await expect(popup.getByRole("heading", { name: "sleep(ms)" })).toBeVisible();
  await expect(popup.getByRole("combobox", { name: "Language" })).toHaveValue("javascript");

  // Exactly what was saved goes to the clipboard.
  await popup.getByRole("button", { name: "Copy", exact: true }).click();
  expect(await popup.evaluate(() => navigator.clipboard.readText())).toBe("export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));");

  await popup.getByRole("button", { name: "Edit code" }).click();
  await popup.getByRole("textbox", { name: "Code" }).fill("export const nap = 1;");
  await popup.keyboard.press("Control+Enter");
  await popup.getByPlaceholder("Add tags").or(popup.getByLabel("Add tags")).first().fill("timing");
  await popup.keyboard.press("Enter");
  await popup.getByRole("button", { name: "Pin to the top" }).click();
  await expect.poll(async () => (await saved(worker))[0]).toMatchObject({ code: "export const nap = 1;", tags: ["timing"], pinned: true });

  await popup.keyboard.press("Escape");
  await popup.keyboard.press("Escape");
  await add(popup, "SELECT id FROM users;", "All users");
  await popup.getByRole("button", { name: "Back to the list" }).click();
  await popup.getByRole("searchbox").fill("nap");
  await expect(rows(popup)).toHaveCount(1);
  await popup.getByRole("searchbox").fill("");
  await expect(rows(popup).first()).toContainText("sleep(ms)"); // pinned

  await rows(popup).filter({ hasText: "All users" }).click();
  await popup.getByRole("button", { name: "More actions" }).click();
  await popup.getByRole("menuitem", { name: "Move to trash" }).click();
  await expect(rows(popup)).toHaveCount(1);
  await popup.getByRole("button", { name: "Undo" }).click();
  await expect(rows(popup)).toHaveCount(2);
});

test("Ctrl+Enter saves from every field, with the tag that was still being typed", async ({ open, worker }) => {
  const library = await open("sidepanel.html", { width: 1000, height: 760 });
  for (const [i, field] of ["Add a tag", "Title", "Language"].entries()) {
    await library.getByRole("button", { name: "New", exact: true }).click();
    const dialog = library.getByRole("dialog", { name: "New snippet" });
    await dialog.getByRole("textbox", { name: "Code" }).fill(`let field = ${i};`);
    await dialog.getByLabel(field).focus();
    if (field === "Add a tag") await library.keyboard.type("later");
    await library.keyboard.press("Control+Enter");
    await expect(dialog).toBeHidden();
    await expect.poll(async () => (await saved(worker)).length).toBe(i + 1);
  }
  expect((await saved(worker)).find((s) => s.code === "let field = 0;")).toMatchObject({ tags: ["later"] });
});

test("a snippet becomes a picture to copy or download", async ({ open }) => {
  const library = await open("sidepanel.html", { width: 1000, height: 760 });
  await add(library, "const 名前 = '日本';\nexport default 名前;", "A picture, please");
  await library.getByRole("button", { name: "Share" }).click();
  await expect(library.getByRole("img", { name: "A picture, please as a picture" })).toBeVisible();
  await library.getByRole("button", { name: "Copy picture" }).click();
  await expect(library.getByText("Picture copied")).toBeVisible();
  expect(await library.evaluate(async () => (await navigator.clipboard.read())[0].types)).toEqual(["image/png"]);

  const saving = library.waitForEvent("download");
  await library.getByRole("dialog").getByRole("button", { name: "Download" }).click();
  const file = await saving;
  expect(file.suggestedFilename()).toBe("a-picture-please.png");
  expect(readFileSync(await file.path()).subarray(1, 4).toString()).toBe("PNG");
});

test("what was typed survives closing the popup, and leaving it asks first", async ({ open }) => {
  let popup = await open("popup.html");
  await popup.getByRole("button", { name: "New", exact: true }).click();
  await popup.getByRole("textbox", { name: "Code" }).fill("half a thought");
  await popup.close();
  popup = await open("popup.html");
  await popup.getByRole("button", { name: "New", exact: true }).click();
  await expect(popup.getByRole("textbox", { name: "Code" })).toHaveValue("half a thought");
  await popup.getByRole("button", { name: "Cancel" }).click();
  await popup.getByRole("button", { name: "Keep editing" }).click();
  await expect(popup.getByRole("textbox", { name: "Code" })).toHaveValue("half a thought");
  await popup.getByRole("button", { name: "Cancel" }).click();
  await popup.getByRole("button", { name: "Discard" }).click();
  await popup.getByRole("button", { name: "New", exact: true }).first().click();
  await expect(popup.getByRole("textbox", { name: "Code" })).toHaveValue("");
});

test("an edit isn't lost when the popup closes in the middle of it", async ({ open, worker }) => {
  const popup = await open("popup.html");
  await add(popup, "one", "First");
  await popup.getByRole("button", { name: "Edit code" }).click();
  await popup.getByRole("textbox", { name: "Code" }).fill("one, improved");
  await popup.close({ runBeforeUnload: true });
  await open("popup.html");
  await expect.poll(async () => (await saved(worker)).map((s) => s.code)).toEqual(["one, improved"]);
});

test("workspaces, moving and the side panel following along", async ({ open }) => {
  const popup = await open("popup.html");
  const panel = await open("sidepanel.html", { width: 380, height: 760 });
  await popup.bringToFront(); // a tab behind another one draws once a second
  await add(popup, "a", "In the personal space");
  await popup.getByRole("button", { name: "Back to the list" }).click();
  await popup.getByRole("button", { name: /^Workspace:/ }).click();
  await popup.getByRole("menuitem", { name: "New workspace" }).click();
  await popup.getByLabel("Name").fill("Client work");
  await popup.keyboard.press("Enter");
  await expect(popup.getByRole("button", { name: "Workspace: Client work" })).toBeVisible();
  await add(popup, "b", "For the client");
  await expect(rows(panel).filter({ hasText: "For the client" })).toBeVisible();
  await popup.getByRole("button", { name: "More actions" }).click();
  await popup.getByRole("menuitem", { name: /Move or copy/ }).click();
  await popup.getByRole("dialog").getByRole("combobox").selectOption({ label: "Personal Space" });
  await popup.getByRole("dialog").getByRole("button", { name: "Move", exact: true }).click();
  await expect(rows(panel)).toHaveCount(0);
});

test("import and export give back what went in", async ({ open, worker }) => {
  const page = await open("sidepanel.html", { width: 1280, height: 800 });
  await page.getByRole("button", { name: "Import" }).first().click();
  await page.locator('input[type="file"]').setInputFiles([
    { name: "react.code-snippets", mimeType: "application/json", buffer: Buffer.from(JSON.stringify({ "Use state": { prefix: "us", scope: "typescriptreact", body: ["const [${1:a}, set] = useState();", "$0"], description: "Hook" } })) },
    { name: "query.sql", mimeType: "text/plain", buffer: Buffer.from("SELECT 1;\n") },
  ]);
  await page.getByRole("dialog").getByRole("button", { name: /^Import/ }).last().click();
  await expect(rows(page)).toHaveCount(2);
  const before = (await saved(worker)).map((s) => [s.title, s.code, s.language]).sort();

  await page.keyboard.press("Control+k");
  await page.keyboard.type("export");
  await page.keyboard.press("Enter");
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("dialog").getByRole("button", { name: /JSON/ }).click()]);
  const path = await download.path();
  await page.keyboard.press("Escape");
  // Into an empty library, the export brings everything back.
  await worker.evaluate(async () => chrome.storage.local.remove(Object.keys(await chrome.storage.local.get(null)).filter((k) => k.includes("/s/"))));
  await page.reload();
  await expect(rows(page)).toHaveCount(0);
  await page.getByRole("button", { name: "Import" }).first().click();
  await page.locator('input[type="file"]').setInputFiles(path);
  await page.getByRole("dialog").getByRole("button", { name: /^Import/ }).last().click();
  await expect(rows(page)).toHaveCount(2);
  expect((await saved(worker)).map((s) => [s.title, s.code, s.language]).sort()).toEqual(before);
});

test("a credential is marked and stays here", async ({ open }) => {
  const popup = await open("popup.html");
  await popup.getByRole("button", { name: "New", exact: true }).click();
  await popup.getByRole("textbox", { name: "Code" }).fill(`const token = "ghp_${"a1B2".repeat(9)}";`);
  await expect(popup.getByText(/never synced/)).toBeVisible();
  await popup.keyboard.press("Control+Enter");
  await expect(popup.getByText(/stays on this device and is never uploaded/)).toBeVisible();
  await expect(popup.getByRole("heading", { level: 1 })).not.toContainText("ghp_");
});

test("the keyboard alone is enough", async ({ open }) => {
  const page = await open("sidepanel.html", { width: 1280, height: 800 });
  await expect(page.getByRole("searchbox")).toBeFocused();
  for (const n of [1, 2, 3]) {
    await page.keyboard.press("Escape");
    await page.keyboard.press("n");
    await page.keyboard.type(`line ${n}`);
    await page.keyboard.press("Control+Enter");
    await expect(rows(page)).toHaveCount(n);
  }
  await page.keyboard.press("/");
  await page.keyboard.type("line 2");
  await expect(rows(page)).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect(rows(page)).toHaveCount(3);
  await page.keyboard.press("Escape");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("p");
  await expect(page.getByRole("button", { name: "Unpin" })).toBeVisible();
  await page.keyboard.press("?");
  await expect(page.getByRole("dialog", { name: "Keyboard shortcuts" })).toBeVisible();
  await page.keyboard.press("Escape");
  await page.keyboard.press("Delete");
  await expect(rows(page)).toHaveCount(2);
});

test("the settings page changes what pages show", async ({ open, page, worker }) => {
  await page.goto("http://localhost:8931/simple.html");
  await expect(page.locator("[data-kuracode-inline]")).toBeAttached();
  const options = await open("options.html", { width: 1000, height: 900 });
  await options.getByRole("radio", { name: "Never" }).check();
  await expect(page.locator("[data-kuracode-inline]")).toHaveCount(0);
  await options.getByRole("radio", { name: "Always" }).check();
  await expect(page.locator("[data-kuracode-inline]")).toBeAttached();
  await options.getByRole("switch", { name: /page addresses/ }).check();
  await page.bringToFront();
  await page.locator("pre").first().hover();
  await page.getByRole("button", { name: "Save to KuraCode" }).click();
  await expect.poll(async () => (await saved(worker))[0]).toMatchObject({ domain: "localhost", sourceUrl: "", pageTitle: "" });
});

for (const [name, size] of [["popup.html", { width: 400, height: 600 }], ["sidepanel.html", { width: 1280, height: 800 }], ["options.html", { width: 1000, height: 900 }]] as const) {
  test(`${name} is accessible in light and dark, with its own fonts`, async ({ open }) => {
    const page = await open(name, size);
    if (name !== "options.html") await add(page, "const a = 1; // a comment\nconst b = `text ${a}`;", "Colours");
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
      const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa", "best-practice"]).analyze();
      expect(violations.map((v) => `${colorScheme} ${v.id}: ${v.nodes.map((n) => n.target).join(" ")}`)).toEqual([]);
    }
    expect(await page.evaluate(async () => (await document.fonts.ready, document.fonts.check('500 14px "Inter"')))).toBe(true);
  });
}

test("the popup opens the side panel and stays open in a tab", async ({ open, worker }) => {
  const popup = await open("popup.html");
  await popup.getByRole("button", { name: "Open in the side panel" }).click();
  await expect.poll(() => worker.evaluate(async () => (await chrome.runtime.getContexts({ contextTypes: [chrome.runtime.ContextType.SIDE_PANEL] })).length)).toBe(1);
  expect(popup.isClosed()).toBe(false);
});
