import { test, expect } from "./extension";

// Smoke test: the content script attaches the KuraCode capture engine to code
// blocks. The injected UI lives in a closed shadow DOM inside <pre>; the
// observable light-DOM effect is the `data-kuracode-ui` attribute on <pre>.
test("content script instruments <pre> code blocks", async ({ page }) => {
  await page.goto("http://localhost:8931/simple.html");

  const pre = page.locator("pre[data-kuracode-ui]");
  await expect(pre).toHaveCount(1, { timeout: 15_000 });
});

// Real MDN (and other web-component sites) render code inside open shadow roots,
// often after the first scan. The inline Save button must reach those too.
test("inline Save works on code blocks inside open shadow roots", async ({ page, browser }) => {
  const [sw] = browser.serviceWorkers();
  await sw.evaluate(() => chrome.storage.local.remove("kuracode.snippets.v1")); // the profile is shared across tests
  await page.goto("http://localhost:8931/shadow-dom.html");

  const pre = page.locator("mdn-code-example pre[data-kuracode-ui]");
  await expect(pre).toHaveCount(1, { timeout: 15_000 });

  await pre.hover();
  await pre.getByRole("button", { name: "Save to KuraCode" }).click();

  await expect
    .poll(async () =>
      sw.evaluate(async () => {
        const data = (await chrome.storage.local.get("kuracode.snippets.v1")) as Record<string, { code: string }[]>;
        return (data["kuracode.snippets.v1"] ?? []).map((s) => s.code);
      }),
    )
    .toEqual(["const doubled = [1, 2, 3].map((n) => n * 2);"]);
});
