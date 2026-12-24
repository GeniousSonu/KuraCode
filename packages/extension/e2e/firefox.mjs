/**
 * The Firefox build in a real Firefox, against the live system for one machine. Playwright can't
 * load extensions there, so this speaks WebDriver to geckodriver directly.
 *
 *   node e2e/firefox.mjs        needs Firefox and geckodriver
 */
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { setTimeout as wait } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { ANON_KEY, URLS, startLiveStack } from "../../test-fixtures/live-stack.mjs";

const DRIVER = "http://127.0.0.1:4445";
const HOME = "moz-extension://6d2f7a52-3a10-4c0e-9b1c-6f6b6e0d9a11";
const ENTER = "\uE007";
const CONTROL = "\uE009";
const ESCAPE = "\uE00C";
const packages = fileURLToPath(new URL("../../", import.meta.url));
const local = `${packages}extension/.e2e/`;
const build = (cwd, args, env) => execFileSync(process.execPath, args, { cwd: packages + cwd, env: { ...process.env, ...env }, stdio: "pipe" });

build("extension", ["build.mjs", "--target", "firefox"], { KURA_TEST_API: URLS.api, KURA_TEST_APP: URLS.web, KURA_OUT: `${local}firefox` });
build("web", ["node_modules/vite/bin/vite.js", "build", "--outDir", `${local}web`, "--emptyOutDir"], { VITE_PUBLIC_SUPABASE_URL: URLS.supabase, VITE_PUBLIC_SUPABASE_ANON_KEY: ANON_KEY, VITE_API_BASE_URL: URLS.api });
const stack = await startLiveStack({ webDist: `${local}web` });
const running = [
  // Without this flag Firefox lets nobody into an extension's own pages.
  spawn("geckodriver", ["--port", "4445", "--allow-system-access"], { stdio: "ignore" }),
  spawn(process.execPath, [fileURLToPath(new URL("server.mjs", import.meta.url))], { stdio: "ignore" }),
];
running.forEach((p) => p.on("error", () => {})); // a driver from a snap may refuse to be stopped from here

let session = "";
async function send(method, path, body) {
  const res = await fetch(`${DRIVER}${session && `/session/${session}`}${path}`, { method, headers: { "Content-Type": "application/json" }, body: method === "POST" ? JSON.stringify(body ?? {}) : undefined });
  const { value } = await res.json();
  if (value?.error) throw new Error(`${path}: ${value.message}`);
  return value;
}
/** Runs in the page. `script` is the body of an async function. */
async function run(script, ...args) {
  const answer = await send("POST", "/execute/async", { script: `const done = arguments[arguments.length - 1]; (async (...args) => { ${script} })(...arguments).then((v) => done({ v }), (e) => done({ e: String(e) }));`, args });
  if (answer.e) throw new Error(answer.e);
  return answer.v;
}
async function until(what, look) {
  for (let i = 0; i < 100; i++, await wait(100)) {
    const value = await look().catch(() => null);
    if (value) return value;
  }
  throw new Error(`Waited in vain for ${what}`);
}
const shows = (selector, text = "") => until(`${selector} ${text}`, () => run(`return [...document.querySelectorAll(args[0])].some((e) => e.textContent.includes(args[1]));`, selector, text));
/** A real click, the kind that counts as somebody's decision. */
async function click(text) {
  const element = await until(`the button "${text}"`, () => send("POST", "/element", { using: "xpath", value: `//button[normalize-space(.)=${JSON.stringify(text)} or contains(@aria-label, ${JSON.stringify(text)})]` }));
  await send("POST", `/element/${Object.values(element)[0]}/click`);
}
const press = (...keys) => send("POST", "/actions", { actions: [{ type: "key", id: "keys", actions: [...keys.map((value) => ({ type: "keyDown", value })), ...keys.toReversed().map((value) => ({ type: "keyUp", value }))] }] });
/** Goes to the tab whose address starts with `url`. */
const tab = (url) => until(`a tab with ${url}`, async () => {
  for (const handle of await send("GET", "/window/handles")) {
    await send("POST", "/window", { handle });
    if ((await send("GET", "/url")).startsWith(url)) return true;
  }
});
/** WebDriver may not open an extension's pages, but the library tab that opens on installing can go to the others. */
async function own(page) {
  await tab(HOME);
  await run(`location.href = args[0];`, `${HOME}/${page}`);
  await until(page, () => run(`return location.pathname === args[0] && document.readyState === "complete";`, `/${page}`));
}
const step = async (name, work) => {
  await work();
  console.info(`✔ ${name}`);
};

try {
  await until("geckodriver", () => fetch(`${DRIVER}/status`).then((r) => r.ok));
  session = (await send("POST", "/session", { capabilities: { alwaysMatch: { "moz:firefoxOptions": { args: ["-headless"], prefs: {
    "extensions.webextensions.uuids": JSON.stringify({ "kuracode@sahinur.islam": new URL(HOME).host }), // an address known beforehand
    "extensions.webextOptionalPermissionPrompts": false, // answers "allow" when the extension asks
  } } } } })).sessionId;
  await send("POST", "/moz/addon/install", { path: `${local}firefox`, temporary: true });

  await step("the Save button appears on a page and saves", async () => {
    await send("POST", "/window/new", { type: "tab" }).then(({ handle }) => send("POST", "/window", { handle }));
    await send("POST", "/url", { url: "http://localhost:8931/github.html" });
    const button = `[...document.querySelectorAll("*")].map((e) => e.shadowRoot?.querySelector("button")).find(Boolean)`;
    const element = await until("the button", () => run(`return ${button};`));
    await send("POST", `/element/${Object.values(element)[0]}/click`);
    await until("its answer", () => run(`return /Saved/.test(${button}.textContent);`));
  });

  await step("the popup has it, and takes another one from the keyboard alone", async () => {
    await own("popup.html");
    await shows("[data-row]", "localhost");
    await press(ESCAPE); // out of the search box
    await press("n");
    await shows("[role=dialog], dialog", "New snippet");
    await send("POST", `/element/${Object.values(await send("GET", "/element/active"))[0]}/value`, { text: "SELECT id FROM users WHERE active;" });
    await press(CONTROL, ENTER);
    await until("both in storage", () => run(`return Object.keys(await browser.storage.local.get(null)).filter((k) => /^kura\\/local\\/s\\//.test(k)).length === 2;`));
  });

  await step("the settings open", async () => {
    await own("options.html");
    await shows("[role=switch]");
  });

  await step("signing in asks Firefox's own question, then syncs live", async () => {
    await own("sidepanel.html");
    await click("On this device");
    assert.equal(await run(`return browser.permissions.contains({ data_collection: ["websiteContent"] });`), false);
    const tabs = (await send("GET", "/window/handles")).length;
    await click("Sign in");
    await tab(`${URLS.web}/device?code=`);
    assert.equal((await send("GET", "/window/handles")).length, tabs + 1, "one tab to approve in, not two");
    await run(`localStorage.setItem("sb-localhost-auth-token", args[0]); location.reload();`, JSON.stringify(stack.supabase.signIn("fox@example.com", "Fox"))).catch(() => {});
    await click("Approve");
    await shows("h1, h2", "Connected");
    await tab(HOME);
    await shows('.k-live[data-state="live"]');
    await tab(URLS.web);
    await send("POST", "/url", { url: URLS.web });
    await until("both snippets in the web app", () => run(`return document.querySelectorAll("[data-row]").length === 2;`));
  });
  console.info("Firefox: all good");
} catch (err) {
  console.error(`✘ ${err.message}`);
  process.exitCode = 1;
} finally {
  if (session) await send("DELETE", "").catch(() => {});
  running.forEach((p) => p.kill());
  await stack.close();
  process.exit();
}
