/** The live tier, for real: the API with its database, the web app as Vercel serves it, the extension, and several people. */
import type { Browser, BrowserContext, Page, Worker } from "@playwright/test";
import { chromium, test as base } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { getPersonalWorkspaceId } from "@kuracode/config/hash";
import { LOCAL, dismissWelcome, expect, launch, pressCapture, workerOf } from "./extension";
// @ts-expect-error plain JavaScript
import { ANON_KEY, URLS, startLiveStack } from "../../test-fixtures/live-stack.mjs";

const root = fileURLToPath(new URL("../../..", import.meta.url));
const run = (cwd: string, args: string[], env: Record<string, string>) => execFileSync(process.execPath, args, { cwd: `${root}/${cwd}`, env: { ...process.env, ...env }, stdio: "pipe" });

let stack: any;
let browser: Browser;
base.describe.configure({ mode: "default" });
base.beforeAll(async () => {
  base.setTimeout(90_000);
  // Both clients are built to talk to this machine, next to the real builds.
  run("packages/extension", ["build.mjs"], { KURA_TEST_API: URLS.web, KURA_TEST_APP: URLS.web, KURA_OUT: `${LOCAL}extension` });
  run("packages/web", ["node_modules/vite/bin/vite.js", "build", "--outDir", `${LOCAL}site/app`, "--emptyOutDir"], { VITE_PUBLIC_SUPABASE_URL: URLS.supabase, VITE_PUBLIC_SUPABASE_ANON_KEY: ANON_KEY, VITE_OLD_APP_URL: URLS.old });
  run("packages/web", ["old-address/build.mjs"], { KURA_TEST_APP: URLS.web, KURA_TEST_OLD: URLS.old, KURA_OUT: `${LOCAL}old` });
  stack = await startLiveStack({ site: `${LOCAL}site`, old: `${LOCAL}old` });
  const executablePath = process.env.KURA_E2E_CHROMIUM || process.env.CHROME_PATH;
  browser = await chromium.launch(executablePath ? { executablePath } : {});
});
base.afterAll(async () => {
  await browser?.close();
  await stack?.close();
});

let n = 0;
const test = base.extend<{ someone: (name?: string) => string; web: (email: string | null, size?: { width: number; height: number }) => Promise<Page>; problems: string[] }>({
  someone: async ({}, use) => use((name = "person") => `${name}-${Date.now()}-${++n}@example.com`),
  problems: async ({}, use) => use([]),
  /** The web app in a browser of its own, signed in as `email`. */
  web: async ({ problems }, use) => {
    const contexts: BrowserContext[] = [];
    await use(async (email, viewport = { width: 1280, height: 800 }) => {
      const context = await browser.newContext({ viewport, permissions: ["clipboard-read", "clipboard-write"] });
      context.setDefaultTimeout(10_000);
      contexts.push(context);
      if (email) {
        await context.addInitScript(([key, session]) => {
          if (localStorage.getItem("test.session")) return;
          localStorage.setItem("test.session", "given once");
          localStorage.setItem(key, session);
        }, ["sb-localhost-auth-token", JSON.stringify(stack.supabase.signIn(email, email.split("-")[0]))]);
      }
      const page = await context.newPage();
      page.on("pageerror", (e) => problems.push(`web: ${e.message}`));
      page.on("console", (m) => m.type() === "error" && !/ERR_INTERNET_DISCONNECTED|status of 40[24]/.test(m.text()) && problems.push(`web: ${m.text()}`));
      await page.goto(`${URLS.web}/app`);
      if (email) await isLive(page);
      return page;
    });
    for (const c of contexts) await c.close();
  },
});
test.afterEach(({ problems }) => expect(problems).toEqual([]));

const isLive = (page: Page) => expect(page.locator('.k-live[data-state="live"]').first()).toBeVisible({ timeout: 10_000 });
const row = (page: Page, text: string) => page.locator("[data-row]").filter({ hasText: text });
async function add(page: Page, code: string, title: string) {
  await page.getByRole("button", { name: "New", exact: true }).click();
  await page.getByRole("dialog").getByRole("textbox", { name: "Code" }).fill(code);
  await page.getByRole("dialog").getByLabel("Title").fill(title);
  await page.keyboard.press("Control+Enter");
  await expect(row(page, title)).toBeVisible();
}

test("two devices follow each other live, and offline work arrives later", async ({ web, someone }) => {
  const me = someone();
  const [desk, laptop] = [await web(me), await web(me)];
  await add(desk, "SELECT 1;", "Ping");
  await expect(row(laptop, "Ping")).toBeVisible();
  await laptop.context().setOffline(true);
  await add(laptop, "SELECT 2;", "On the train");
  await expect(laptop.locator('.k-live[data-state="offline"]').first()).toBeVisible();
  await laptop.reload();
  await expect(row(laptop, "On the train")).toBeVisible();
  await expect(row(desk, "On the train")).toHaveCount(0);
  await laptop.context().setOffline(false);
  await expect(row(desk, "On the train")).toBeVisible({ timeout: 40_000 });
});

test("the extension signs in with a code and both sides stay in step", async ({ web, someone, problems }) => {
  const me = someone();
  const site = await web(me);
  const context = await launch(`${LOCAL}extension`);
  try {
    const worker: Worker = await workerOf(context);
    await dismissWelcome(context);
    const id = new URL(worker.url()).host;
    const page = await context.newPage();
    await page.goto("http://localhost:8931/stackoverflow.html");
    await expect(page.locator("pre[data-kuracode-ui]").first()).toBeAttached();
    await page.locator("pre code").first().selectText();
    await pressCapture(worker);

    const popup = await context.newPage();
    popup.on("pageerror", (e) => problems.push(`popup: ${e.message}`));
    await popup.setViewportSize({ width: 400, height: 600 });
    await popup.goto(`chrome-extension://${id}/popup.html`);
    await expect(popup.locator("[data-row]")).toHaveCount(1);
    await popup.getByRole("button", { name: /On this device/ }).click();
    const opened = context.waitForEvent("page");
    await popup.getByRole("button", { name: "Sign in", exact: true }).click();
    const code = new URL((await opened).url()).searchParams.get("code")!;
    await expect(popup.getByText(code)).toBeVisible();

    // Approved in the other browser, where this person is signed in.
    const approve = await site.context().newPage();
    await approve.goto(`${URLS.web}/device?code=${code}`);
    await expect(approve.getByText(me)).toBeVisible();
    await approve.getByRole("button", { name: "Approve" }).click();
    await expect(approve.getByRole("heading", { name: "Connected" })).toBeVisible();
    await isLive(popup);

    await expect(site.locator("[data-row]")).toHaveCount(1);
    await add(site, "docker ps", "From the web");
    await expect(row(popup, "From the web")).toBeVisible();

    // Signed out from the web app, the extension notices, keeps everything and offers to sign in again.
    await site.getByRole("button", { name: /person/ }).first().click();
    await expect(site.getByText("Signed-in extensions")).toBeVisible();
    await site.getByRole("dialog").getByRole("listitem").getByRole("button", { name: "Sign out" }).first().click();
    await expect(site.getByText(/^Signed out /)).toBeVisible();
    await site.keyboard.press("Escape");
    await add(site, "after", "Not for the extension");
    await expect(popup.getByRole("button", { name: /Sign in again/ })).toBeVisible();
    await expect(popup.locator("[data-row]")).toHaveCount(2);
  } finally {
    await context.close();
  }
});

test("a team: invite, join, edit together, change roles, leave", async ({ web, someone }) => {
  const [owner, guest] = [await web(someone("ana")), await web(someone("bilal"))];
  await owner.getByRole("button", { name: /^Workspace:/ }).click();
  await owner.getByRole("menuitem", { name: "New workspace" }).click();
  await owner.getByLabel("Name").fill("Platform team");
  await owner.keyboard.press("Enter");
  await add(owner, "deploy()", "How we deploy");
  await owner.getByRole("button", { name: /^Workspace:/ }).click();
  await owner.getByRole("menuitem", { name: "Invite people" }).click();
  await owner.getByRole("dialog").getByRole("button", { name: /Create|Invite/ }).last().click();
  const link = owner.getByRole("dialog").locator("input[readonly]").first();
  await expect(link).toHaveValue(/\/join\/[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/);

  await guest.goto(await link.inputValue());
  await expect(guest.getByText(/invited you to/)).toContainText("Platform team");
  await guest.getByRole("button", { name: "Join", exact: true }).click();
  await expect(guest.getByRole("button", { name: "Workspace: Platform team" })).toBeVisible();
  await row(guest, "How we deploy").click();
  await guest.getByRole("button", { name: "Edit code" }).click();
  await guest.getByRole("textbox", { name: "Code" }).fill("deploy(now)");
  await guest.keyboard.press("Control+Enter");
  await owner.keyboard.press("Escape");
  await expect(row(owner, "How we deploy")).toContainText("deploy(now)");

  await owner.getByRole("button", { name: /^Workspace:/ }).click();
  await owner.getByRole("menuitem", { name: "People" }).click();
  await expect(owner.getByRole("dialog").getByText("bilal", { exact: true })).toBeVisible();
  await owner.getByRole("button", { name: "Role of bilal" }).click();
  await owner.getByRole("menuitem", { name: /^Viewer/ }).or(owner.getByRole("menuitemradio", { name: /^Viewer|view/i })).first().click();
  await expect(guest.getByText("View only")).toBeVisible();
  await expect(guest.getByRole("button", { name: "New", exact: true })).toHaveCount(0);

  await guest.getByRole("button", { name: /^Workspace:/ }).click();
  await guest.getByRole("menuitem", { name: "People" }).click();
  await guest.getByRole("button", { name: "Leave workspace" }).click();
  await guest.getByRole("button", { name: "Leave", exact: true }).click();
  await expect(guest.getByRole("button", { name: "Workspace: Personal Space" })).toBeVisible();
  await expect(guest.locator("[data-row]")).toHaveCount(0);
  await expect(row(owner, "How we deploy")).toBeVisible();
});

test("cancelling at GitHub and trying again still leads back to where it started", async ({ web }) => {
  const page = await web(null);
  await page.evaluate(() => sessionStorage.setItem("kuracode.return_to", "/device?code=BCDF-GHJK"));
  await page.goto(`${URLS.web}/auth/callback?error=access_denied`);
  await expect(page.getByText("You cancelled signing in. Nothing changed.")).toBeVisible();
  await page.route(`${URLS.supabase}/auth/v1/authorize**`, (route) => route.fulfill({ body: "GitHub's own page" }));
  await page.getByRole("button", { name: "Continue with GitHub" }).click();
  await page.waitForURL(/authorize/);
  await page.goto(`${URLS.web}/app`);
  expect(await page.evaluate(() => sessionStorage.getItem("kuracode.return_to"))).toBe("/device?code=BCDF-GHJK");
});

test("links: one that carries the code, one that can be turned off", async ({ web, someone }) => {
  const me = await web(someone());
  await add(me, "const shared = true;", "Shared thing");
  await me.getByRole("button", { name: "Share", exact: true }).click();
  const dialog = me.getByRole("dialog");
  const free = await dialog.locator("input[readonly]").first().inputValue();
  await dialog.getByRole("button", { name: "Create link" }).click();
  const short = dialog.locator('input[readonly][value*="/s/"]').first();
  await expect(short).toBeVisible();

  const stranger = await web(null);
  for (const url of [free, await short.inputValue()]) {
    await stranger.goto("about:blank");
    await stranger.goto(url);
    await expect(stranger.getByRole("heading", { name: "Shared thing" })).toBeVisible();
    await stranger.getByRole("button", { name: "Copy", exact: true }).click();
    expect(await stranger.evaluate(() => navigator.clipboard.readText())).toBe("const shared = true;");
  }
  await stranger.getByRole("button", { name: "Save to your library" }).click();
  await expect(row(stranger, "Shared thing")).toBeVisible();

  await dialog.getByText(/Your active links/).click();
  const url = await short.inputValue();
  await dialog.getByRole("listitem").getByRole("button").first().click();
  await expect(me.getByText("Link switched off")).toBeVisible();
  await stranger.goto(url);
  await expect(stranger.getByRole("heading", { name: "This link doesn't work" })).toBeVisible();
});

test("signing out: keep a copy, or leave nothing behind", async ({ web, someone }) => {
  const me = someone();
  const page = await web(me);
  await add(page, "keep", "Mine");
  await isLive(page);
  const leave = async (choice: string) => {
    await page.getByRole("button", { name: /person/ }).first().click();
    await page.getByRole("button", { name: "Sign out…" }).click();
    await page.getByRole("radio", { name: choice }).check();
    await page.getByRole("dialog").getByRole("button", { name: "Sign out", exact: true }).click();
    await expect(page.getByRole("button", { name: /On this device/ })).toBeVisible();
  };
  await leave("Keep them");
  await expect(row(page, "Mine")).toBeVisible();
  await page.evaluate((s) => localStorage.setItem("sb-localhost-auth-token", s), JSON.stringify(stack.supabase.signIn(me, "person")));
  await page.reload();
  await isLive(page);
  await expect(page.locator("[data-row]")).toHaveCount(1);
  await leave("Remove them");
  await expect(page.locator("[data-row]")).toHaveCount(0);
  const left = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve) => { const r = indexedDB.open("kuracode"); r.onsuccess = () => resolve(r.result); });
    return new Promise((resolve) => { const r = db.transaction("kv").objectStore("kv").getAllKeys(); r.onsuccess = () => resolve(r.result.map(String).filter((k) => k.includes("/s/"))); });
  });
  expect(left).toEqual([]);
});

test("deleting the account erases it, keeps what is on the device, and says what is left", async ({ web, someone }) => {
  const me = someone();
  const page = await web(me);
  await add(page, "keep", "Mine");
  await isLive(page);
  await page.getByRole("button", { name: /person/ }).first().click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Delete account…" }).click();
  await dialog.getByRole("textbox").fill(me);
  await dialog.getByRole("button", { name: "Delete account", exact: true }).click();
  // The stand-in for Supabase keeps its people outside the database, so this one can't be deleted there.
  await expect(page.getByText(/Your name and email address are still in the sign-in service/)).toBeVisible();
  await expect(page.getByRole("button", { name: /On this device/ })).toBeVisible();
  await expect(row(page, "Mine")).toBeVisible();
  await expect((await web(me)).locator("[data-row]")).toHaveCount(0);
});

test("a phone gets the whole thing in one column", async ({ web, someone }) => {
  const page = await web(someone(), { width: 390, height: 844 });
  await page.getByRole("button", { name: "New", exact: true }).click();
  await page.getByRole("textbox", { name: "Code" }).fill("const a = 1;");
  await page.getByLabel("Title").fill("On the phone");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("heading", { name: "On the phone" })).toBeVisible();
  await page.getByRole("button", { name: "Back to the list" }).click();
  await expect(row(page, "On the phone")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

// ---- From the app's old address -----------------------------------------------------------------------------------

/** Snippets by their titles, as that library stored them for `who`. */
const kept = (who: string, titles: Record<string, object>) => Object.fromEntries(Object.entries(titles).map(([title, more]) => {
  const id = crypto.randomUUID();
  return [`kura/${who}/s/${id}`, { id, workspaceId: "ws_personal", title, code: `code of ${title}`, language: "bash", tags: [], note: "", pinned: false, domain: "", sourceUrl: "", pageTitle: "", heading: "", licenseHint: "", origin: "paste", createdAt: 1_798_000_000_000, updatedAt: 1_798_000_000_000, deletedAt: null, localOnly: null, dirty: true, ...more }];
}));
/** Puts a library where the app kept it at its old address. sw.js is a page there that doesn't lead anywhere. */
async function keptThere(page: Page, records: Record<string, unknown>, local: Record<string, string> = {}, address = URLS.old): Promise<void> {
  await page.goto(`${address}/sw.js`);
  await page.evaluate(async ([rows, entries]) => {
    for (const [key, value] of Object.entries(entries)) localStorage.setItem(key, value);
    await new Promise<void>((done, failed) => {
      const request = indexedDB.open("kuracode", 1);
      request.onupgradeneeded = () => request.result.createObjectStore("kv");
      request.onerror = () => failed(request.error);
      request.onsuccess = () => {
        const tx = request.result.transaction("kv", "readwrite");
        for (const [key, value] of Object.entries(rows)) tx.objectStore("kv").put(value, key);
        tx.oncomplete = () => (request.result.close(), done());
      };
    });
  }, [records, local] as const);
}
/** Presses the button there and returns the page that opens here. */
async function takeAlong(page: Page): Promise<Page> {
  await page.goto(URLS.old);
  const opened = page.waitForEvent("popup");
  await page.getByRole("button", { name: "Take everything along" }).click();
  const here = await opened;
  await expect(here.getByRole("heading", { name: "Your library is here" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Everything has arrived" })).toBeVisible();
  return here;
}

test("a library without an account comes along from the old address", async ({ web }) => {
  const page = await web(null);
  await keptThere(page, {
    "kura/owner": null, "kura/prefs": { theme: "light" }, "kura/local/w/w1": { id: "w1", name: "Client work", isPersonal: false, role: "owner", shared: false, memberCount: 1, createdAt: 1, updatedAt: 1, deletedAt: null, dirty: true },
    ...kept("local", { Deploy: {}, Backup: { workspaceId: "w1" }, "Thrown away": { deletedAt: Date.now() } }),
  }, { "kura:draft": JSON.stringify({ code: "half finished" }) });
  await page.goto(URLS.old);
  await expect(page.getByText("The 2 snippets you kept in this browser come with you.")).toBeVisible();
  const here = await takeAlong(page);
  await expect(here.getByText("2 snippets came along from the old address.")).toBeVisible();
  await here.getByRole("link", { name: "Open your library" }).click();
  await expect(row(here, "Deploy")).toBeVisible();
  expect(await here.evaluate(() => localStorage.getItem("kura:draft"))).toContain("half finished");
  await here.getByRole("button", { name: /^Workspace:/ }).click();
  await here.getByRole("menuitemradio", { name: /Client work/ }).or(here.getByRole("menuitem", { name: /Client work/ })).first().click();
  await expect(row(here, "Backup")).toBeVisible();
  // From now on the old address only forwards.
  await page.goto(URLS.old);
  await page.waitForURL(`${URLS.web}/app`);
  await expect(row(page, "Backup")).toBeVisible();
});

test("somebody who was signed in there still is, with what was never uploaded", async ({ web, someone }) => {
  const me = someone();
  const session = stack.supabase.signIn(me, "person");
  const personal = { workspaceId: getPersonalWorkspaceId(session.user.id) };
  const page = await web(null);
  await keptThere(page, { "kura/owner": { id: session.user.id, name: "person", email: me }, ...kept(session.user.id, { "On the train": personal, Token: { ...personal, localOnly: "secret" } }) }, { "sb-localhost-auth-token": JSON.stringify(session) });
  const here = await takeAlong(page);
  await here.getByRole("link", { name: "Open your library" }).click();
  await isLive(here);
  await expect(row(here, "Token")).toBeVisible();
  await expect(row(await web(me), "On the train")).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("sb-localhost-auth-token"))).toBeNull();
});

test("a library from before 0.10 comes along too, next to what is here already", async ({ web }) => {
  const page = await web(null);
  await add(page, "echo here", "Made here");
  await keptThere(page, {}, { kuracode_snippets: JSON.stringify([{ id: "x", title: "From long ago", code: "ls -la", language: "bash", tags: [], collection: "shell", workspaceId: "ws_personal", createdAt: 5, updatedAt: 6, deletedAt: null }]) });
  const here = await takeAlong(page);
  await here.getByRole("link", { name: "Open your library" }).click();
  await expect(row(here, "From long ago")).toBeVisible();
  await expect(row(here, "Made here")).toBeVisible();
});

test("from an address that can't hand it over, a library goes along as a file", async ({ web }) => {
  const other = URLS.old.replace("localhost", "other.localhost"); // like kuracode-web.vercel.app: the same page, another address
  const page = await web(null);
  await keptThere(page, kept("local", { Deploy: {}, "Thrown away": { deletedAt: Date.now() } }), {}, other);
  await page.goto(other);
  await expect(page.getByText("Save the snippet you kept in this browser as a file.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Take everything along" })).toHaveCount(0);
  const saving = page.waitForEvent("download");
  await page.getByRole("button", { name: "Save it as a file" }).click();
  const file = await (await saving).path();
  await page.getByRole("link", { name: "kuracode.wefik.world" }).click();
  await page.waitForURL(`${URLS.web}/app`);
  await page.getByRole("button", { name: "Import" }).first().click();
  await page.locator('input[type="file"]').setInputFiles({ name: "kuracode-library.json", mimeType: "application/json", buffer: readFileSync(file) });
  await page.getByRole("dialog").getByRole("button", { name: /^Import/ }).last().click();
  await expect(row(page, "Deploy")).toBeVisible();
  await expect(page.locator("[data-row]")).toHaveCount(1);
});

test("whoever kept nothing at the old address is taken straight here", async ({ web, someone }) => {
  const page = await web(null);
  await page.goto(URLS.old);
  await page.waitForURL(`${URLS.web}/app`);
  await page.goto(`${URLS.old}/s/ABCD-EFGH-JKMN`);
  await page.waitForURL(`${URLS.web}/s/ABCD-EFGH-JKMN`);
  await page.goto(`${URLS.old}/device?code=ABCD-EFGH`);
  await page.waitForURL(`${URLS.web}/device?code=ABCD-EFGH`);
  // Signing in can still end there, while Supabase only knows the old address.
  const { access_token, refresh_token } = stack.supabase.signIn(someone(), "person");
  await page.goto(`${URLS.old}/auth/callback#access_token=${access_token}&refresh_token=${refresh_token}&expires_in=3600&token_type=bearer`);
  await page.waitForURL(`${URLS.web}/app`);
  await isLive(page);
});
