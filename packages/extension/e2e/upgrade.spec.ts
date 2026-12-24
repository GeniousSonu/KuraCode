/** People update in place. This installs the released 0.9.1, uses it, then puts this build in its folder. */
import { expect, test } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { OUTPUT, launch, saved, workerOf } from "./extension";

const SHA256 = "f7cf707b629390b667cc69ea4dc6d1b1590726f5ccadc65cd477fb51f6d78863";

/** The package people have, from this machine or from its public release. */
async function released(folder: string): Promise<string> {
  const local = fileURLToPath(new URL("../../web/public/downloads/kuracode-chrome-0.9.1.zip", import.meta.url));
  const file = path.join(folder, "0.9.1.zip");
  if (existsSync(local)) cpSync(local, file);
  else {
    const answer = await fetch("https://github.com/WEFIK-INTERNATIONAL/KuraCode/releases/download/v0.9.1/kuracode-chrome-0.9.1.zip");
    expect(answer.status).toBe(200);
    writeFileSync(file, Buffer.from(await answer.arrayBuffer()));
  }
  expect(createHash("sha256").update(readFileSync(file)).digest("hex")).toBe(SHA256);
  return file;
}

test("an update from 0.9.1 keeps every snippet, workspace and setting", async () => {
  const folder = mkdtempSync(path.join(tmpdir(), "kuracode-upgrade-"));
  const extension = path.join(folder, "extension");
  const profile = path.join(folder, "profile");
  mkdirSync(extension);
  execFileSync("unzip", ["-q", await released(folder), "-d", extension]);

  let context = await launch(extension, profile);
  let worker = await workerOf(context);
  const id = new URL(worker.url()).host;
  const page = await context.newPage();
  for (const fixture of ["github.html", "stackoverflow.html"]) {
    await page.goto(`http://localhost:8931/${fixture}`);
    const pre = page.locator("pre[data-kuracode-ui]").first();
    await pre.hover();
    await pre.getByRole("button", { name: "Save to KuraCode" }).click();
    await page.waitForTimeout(500);
  }
  const before = await worker.evaluate(async () => {
    const { "kuracode.snippets.v1": snippets } = (await chrome.storage.local.get("kuracode.snippets.v1")) as { "kuracode.snippets.v1": any[] };
    // What clicking around in the old popup leaves behind.
    snippets[0].pinned = true;
    snippets[0].tags = ["work"];
    snippets[1].collection = "Snippets I like";
    await chrome.storage.local.set({ "kuracode.snippets.v1": snippets, "kuracode.settings.v1": { wrapLines: false, tabSize: 4, lineNumbers: true, omitSourcePage: false }, "kuracode.inline_settings.v1": { mode: "always", disabledHosts: ["example.com"] } });
    return snippets.map((s) => ({ id: s.id, code: s.code, title: s.title }));
  });
  expect(before).toHaveLength(2);
  await context.close();

  renameSync(extension, path.join(folder, "old"));
  cpSync(`${OUTPUT}chrome-mv3`, extension, { recursive: true });
  context = await launch(extension, profile);
  worker = await workerOf(context);
  expect(new URL(worker.url()).host).toBe(id);
  const popup = await context.newPage();
  await popup.setViewportSize({ width: 400, height: 600 });
  await popup.goto(`chrome-extension://${id}/popup.html`);
  await expect(popup.locator("[data-row]")).toHaveCount(2);

  const after = await saved(worker);
  for (const s of before) expect(after.find((x) => x.id === s.id)).toMatchObject({ code: s.code, title: s.title });
  expect(after.find((x) => x.id === before[0].id)).toMatchObject({ pinned: true, tags: ["work"] });
  expect(after.find((x) => x.id === before[1].id)).toMatchObject({ tags: ["Snippets I like"], domain: "localhost" });
  const kept = await worker.evaluate(() => chrome.storage.local.get(null));
  expect(kept["kura/prefs"]).toMatchObject({ wrap: false, tabSize: 4, lineNumbers: true });
  expect(kept["kuracode.inline_settings.v1"]).toMatchObject({ mode: "always", disabledHosts: ["example.com"] });
  expect(Object.keys(kept)).not.toContain("kuracode.snippets.v1");
  await context.close();
});
