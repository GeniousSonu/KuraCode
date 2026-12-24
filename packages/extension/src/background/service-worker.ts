/**
 * The background worker. The browser stops it when idle and starts it again for any event, so
 * nothing here may depend on memory: the library and a sign-in in progress are both in storage.
 */
import { computeContentHash } from "@kuracode/config/hash";
import type { Engine } from "@kuracode/ui/engine";
import { matches, parseQuery, sortSnippets } from "@kuracode/ui/search";
import type { Snippet, SnippetDraft } from "@kuracode/ui/types";
import { toggleHostDisabled } from "../shared/inline-settings.ts";
import { openLibrary } from "../shared/library.ts";
import type { PageMessage, SaveAnswer, WorkerMessage } from "../shared/messages.ts";
import { beginSignIn, collectSignIn, pendingSignIn } from "../shared/session.ts";
import { LIBRARY_PAGE } from "../shared/side-panel.ts";

let opened: Engine | undefined;
async function library(): Promise<Engine> {
  if (!opened) {
    opened = openLibrary(false);
    opened.subscribe(menusSoon);
  }
  await opened.ready;
  return opened;
}
const syncQuietly = async () => (await library()).syncNow().catch(() => {}); // the pages show what went wrong
const openTab = (path: string) => chrome.tabs.create({ url: chrome.runtime.getURL(path) });

// ---- Saving from pages ---------------------------------------------------------------------------

async function save(draft: SnippetDraft): Promise<SaveAnswer> {
  const lib = await library();
  const { workspaces, activeWorkspaceId, snippets, prefs } = lib.getState();
  // A workspace that can only be viewed can't take it. The personal space always can.
  const into = workspaces.find((w) => w.id === activeWorkspaceId && w.role !== "viewer") ?? workspaces.find((w) => w.isPersonal)!;
  const hash = computeContentHash(draft.code);
  if (prefs.duplicates !== "allow" && snippets.some((s) => s.workspaceId === into.id && s.deletedAt === null && computeContentHash(s.code) === hash)) return { result: "duplicate", workspace: into.name };
  await lib.addSnippets([{ ...draft, workspaceId: into.id }]);
  void syncQuietly();
  return { result: "saved", workspace: into.name };
}

// ---- Signing in ------------------------------------------------------------------------------------

let waiting = false;
/** Asks every few seconds whether the code was approved. Reading storage each time keeps the worker awake. */
async function waitForApproval(): Promise<void> {
  if (waiting) return;
  waiting = true;
  try {
    for (;;) {
      const pending = await pendingSignIn();
      if (!pending) return;
      const answer = await collectSignIn();
      if (answer === "done") return void (await syncQuietly());
      if (answer === "over") return;
      await new Promise((resolve) => setTimeout(resolve, pending.interval * 1000));
    }
  } finally {
    waiting = false;
  }
}

async function signIn(): Promise<void> {
  const pending = await beginSignIn().catch((err) => {
    throw err instanceof TypeError ? new Error("Can't reach KuraCode. Check your connection or content blocker, then try again.") : err;
  });
  await chrome.tabs.create({ url: pending.verificationUrl });
  void waitForApproval();
}
// Only Firefox adds this one: the person pressed "Sign in" and then allowed uploads.
chrome.permissions.onAdded.addListener((added) => {
  if ((added as { data_collection?: string[] }).data_collection?.length) void signIn().catch(() => {});
});

// ---- Menus -----------------------------------------------------------------------------------------

const INSERT = "insert:";
const MENU_PINNED = 12;
let menuTimer: ReturnType<typeof setTimeout> | undefined;
let shownMenu = "";

async function buildMenus(): Promise<void> {
  const { snippets, workspaces } = (await library()).getState();
  const here = new Set(workspaces.filter((w) => w.deletedAt === null).map((w) => w.id));
  const pinned = sortSnippets(snippets.filter((s) => s.pinned && s.deletedAt === null && here.has(s.workspaceId)), "recent", "all").slice(0, MENU_PINNED);
  const menu = JSON.stringify(pinned.map((s) => [s.id, s.title]));
  if (menu === shownMenu) return;
  shownMenu = menu;
  await chrome.contextMenus.removeAll();
  const add = (item: chrome.contextMenus.CreateProperties) => chrome.contextMenus.create(item, () => void chrome.runtime.lastError);
  add({ id: "save", title: "Save selection to KuraCode", contexts: ["selection"] });
  add({ id: "site", title: "Save button on this site: on or off", contexts: ["action"] });
  add({ id: "library", title: "Open the library in a tab", contexts: ["action"] });
  if (!pinned.length) return;
  add({ id: "insert", title: "Insert a pinned snippet", contexts: ["editable"] });
  // & marks a keyboard shortcut in menus.
  for (const s of pinned) add({ id: INSERT + s.id, parentId: "insert", title: s.title.slice(0, 60).replace(/&/g, "&&"), contexts: ["editable"] });
}
function menusSoon(): void {
  clearTimeout(menuTimer);
  menuTimer = setTimeout(() => void buildMenus().catch(() => {}), 400);
}

const tellTab = (tabId: number, message: PageMessage) => chrome.tabs.sendMessage(tabId, message, { frameId: 0 }).catch(() => {}); // browser pages have no content script
async function captureInActiveTab(): Promise<void> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab?.id) await tellTab(tab.id, { kind: "kuracode:capture-selection" });
}

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId === "library") return void openTab(LIBRARY_PAGE);
  if (!tab?.id) return;
  const id = String(info.menuItemId);
  if (id === "save") await tellTab(tab.id, { kind: "kuracode:capture-selection" });
  else if (id === "site" && tab.url?.startsWith("http")) {
    await toggleHostDisabled(new URL(tab.url).hostname);
    await tellTab(tab.id, { kind: "kuracode:site-toggled" });
  } else if (id.startsWith(INSERT)) {
    const s = (await library()).getState().snippets.find((x) => x.id === id.slice(INSERT.length));
    if (s) await tellTab(tab.id, { kind: "kuracode:insert", text: s.code });
  }
});

chrome.commands.onCommand.addListener((command) => {
  if (command === "capture-selection") void captureInActiveTab();
});

// ---- "kura" in the address bar ------------------------------------------------------------------------

const search = async (text: string): Promise<Snippet[]> => {
  const { snippets, prefs } = (await library()).getState();
  const query = parseQuery(text);
  return sortSnippets(snippets.filter((s) => s.deletedAt === null && matches(s, query)), prefs.sort, "all").slice(0, 6);
};
const xml = (text: string) => text.replace(/[<>&'"]/g, (c) => `&#${c.charCodeAt(0)};`);

chrome.omnibox?.onInputChanged.addListener(async (text, suggest) => {
  const found = await search(text);
  // Firefox shows descriptions as they are; Chrome reads them as XML.
  const clean = chrome.runtime.getURL("").startsWith("moz") ? (t: string) => t : xml;
  suggest(found.map((s) => ({ content: s.id, description: clean(`${s.title}  ${s.code.trim().split("\n")[0].slice(0, 80)}`) })));
});
chrome.omnibox?.onInputEntered.addListener(async (text) => {
  const lib = await library();
  const id = lib.getState().snippets.some((s) => s.id === text) ? text : (await search(text))[0]?.id;
  await openTab(id ? `${LIBRARY_PAGE}#open=${encodeURIComponent(id)}` : LIBRARY_PAGE);
});

// ---- Events --------------------------------------------------------------------------------------------

chrome.runtime.onMessage.addListener((message: WorkerMessage, sender, answer) => {
  if (sender.id !== chrome.runtime.id) return false;
  const reply = (work: Promise<unknown>) => {
    work.then(answer, (err) => answer({ error: err instanceof Error ? err.message : "That didn't work." }));
    return true;
  };
  switch (message?.kind) {
    case "kuracode:save": return reply(save(message.draft));
    case "kuracode:sync": return reply(syncQuietly().then(() => ({})));
    case "kuracode:sign-in": return reply(signIn().then(() => ({})));
    default: return false;
  }
});

const ALARM = "kuracode_periodic_sync";
chrome.alarms.create(ALARM, { periodInMinutes: 5 });
chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === ALARM) void syncQuietly();
});

chrome.runtime.onInstalled.addListener(({ reason }) => {
  menusSoon();
  if (reason === "install") void openTab(LIBRARY_PAGE);
});
chrome.runtime.onStartup.addListener(menusSoon);

void waitForApproval(); // the browser may have stopped the worker in the middle of one
