/** The engine on one device, without a server: storage, tabs, rules and upgrades from older versions. */
import { afterEach, describe, expect, it } from "vitest";
import { getPersonalWorkspaceId } from "@kuracode/config/hash";
import { createEngine, fromLegacy, memoryKv, upgrade, type Auth, type Engine, type EngineOptions } from "../src/engine/index.ts";

const open: Engine[] = [];
const engine = async (options: Partial<EngineOptions> = {}) => {
  const e = createEngine({ kv: memoryKv(), auth: null, apiBase: "http://localhost:1", live: false, ...options });
  open.push(e);
  await e.ready;
  return e;
};
afterEach(() => open.splice(0).forEach((e) => e.close()));

const titles = (e: Engine) => e.getState().snippets.map((s) => s.title).sort();
const settle = () => new Promise((r) => setTimeout(r, 30));
const ana = { id: "0b9f3c1e-0000-4000-8000-000000000001", name: "Ana", email: "ana@example.com" };

describe("a library on this device", () => {
  it("keeps everything across restarts", async () => {
    const data = new Map<string, unknown>();
    const kv = memoryKv(data);
    const a = await engine({ kv });
    const [made] = await a.addSnippets([{ code: "function debounce(fn) {\n  return fn;\n}", language: "javascript", tags: ["ui"] }]);
    expect(made.title).toMatch(/debounce/i);
    await a.updateSnippet(made.id, { pinned: true, note: "for the search box" });
    const w = await a.createWorkspace("Client work");
    await a.moveSnippets([made.id], w.id);
    a.setPrefs({ theme: "dark" });
    await settle();

    const b = await engine({ kv: memoryKv(data) });
    const [s] = b.getState().snippets;
    expect(s).toMatchObject({ id: made.id, pinned: true, note: "for the search box", workspaceId: w.id });
    expect(b.getState()).toMatchObject({ ready: true, activeWorkspaceId: w.id, prefs: { theme: "dark" }, account: null, live: { state: "local" } });
  });

  it("shows a change made in one tab in the others, and loses none when both write at once", async () => {
    const kv = memoryKv();
    const [a, b] = [await engine({ kv }), await engine({ kv })];
    const [one] = await a.addSnippets([{ code: "let a = 1;", title: "One" }]);
    await settle();
    expect(titles(b)).toEqual(["One"]);
    await Promise.all([a.updateSnippet(one.id, { title: "Renamed" }), b.updateSnippet(one.id, { tags: ["both"] }), b.addSnippets([{ code: "let b = 2;", title: "Two" }])]);
    await settle();
    for (const tab of [a, b]) {
      expect(titles(tab)).toEqual(["Renamed", "Two"]);
      expect(tab.getState().snippets.find((s) => s.id === one.id)?.tags).toEqual(["both"]);
    }
  });

  it("hides a deleted workspace and brings it back with its snippets", async () => {
    const e = await engine();
    const w = await e.createWorkspace("Temp");
    await e.addSnippets([{ code: "x", title: "X" }]);
    await e.deleteWorkspace(w.id);
    expect(e.getState().activeWorkspaceId).toBe("ws_personal");
    await e.restoreWorkspace(w.id);
    expect(e.getState().workspaces.find((x) => x.id === w.id)?.deletedAt).toBeNull();
    expect(e.getState().snippets[0].workspaceId).toBe(w.id);
  });

  it("empties the trash after the chosen number of days, and only then", async () => {
    const data = new Map<string, unknown>();
    const a = await engine({ kv: memoryKv(data) });
    const made = await a.addSnippets([{ code: "old", title: "Old" }, { code: "new", title: "New" }]);
    await a.trashSnippets(made.map((s) => s.id));
    const key = `kura/local/s/${made[0].id}`;
    data.set(key, { ...(data.get(key) as object), deletedAt: Date.now() - 31 * 86_400_000 });
    expect(titles(await engine({ kv: memoryKv(data) }))).toEqual(["New"]);
  });

  it("marks anything that looks like a credential, wherever it is", async () => {
    const e = await engine();
    const token = `ghp_${"a1B2".repeat(9)}`;
    const [inCode, inLink, clean] = await e.addSnippets([{ code: `const t = "${token}"` }, { code: "ok", sourceUrl: `https://example.com/?t=${token}` }, { code: "ok" }]);
    expect([inCode.localOnly, inLink.localOnly, clean.localOnly]).toEqual(["secret", "secret", null]);
    await e.updateSnippet(inCode.id, { code: "const t = process.env.TOKEN" });
    expect(e.getState().snippets.find((s) => s.id === inCode.id)?.localOnly).toBeNull();
  });

  it("says so when the browser can't save, and keeps showing what is stored", async () => {
    const kv = memoryKv();
    const e = await engine({ kv });
    await e.addSnippets([{ code: "kept", title: "Kept" }]);
    const write = kv.write;
    kv.write = async () => {
      throw new DOMException("no room", "QuotaExceededError");
    };
    await expect(e.addSnippets([{ code: "lost" }])).rejects.toThrow(/out of storage/);
    expect(e.getState().storageError).toMatch(/out of storage/);
    expect(titles(e)).toEqual(["Kept"]);
    kv.write = write;
    await e.addSnippets([{ code: "fine", title: "Fine" }]);
    expect(e.getState().storageError).toBeNull();
  });
});

describe("a session that ended", () => {
  it("keeps the account's library and asks to sign in again", async () => {
    const data = new Map<string, unknown>([["kura/owner", ana], [`kura/${ana.id}/s/1`, { id: "1", workspaceId: getPersonalWorkspaceId(ana.id), title: "Mine", code: "x", tags: [], dirty: false, deletedAt: null, updatedAt: 5 }]]);
    const auth: Auth = { user: async () => null, token: async () => "", onChange: () => {}, signOut: async () => {} };
    const e = await engine({ kv: memoryKv(data), auth });
    await settle();
    expect(e.getState()).toMatchObject({ account: { email: ana.email }, live: { state: "expired" } });
    expect(titles(e)).toEqual(["Mine"]);
  });

  it("is not mistaken for being offline", async () => {
    const auth: Auth = { user: () => Promise.reject(new TypeError("Failed to fetch")), token: async () => "", onChange: () => {}, signOut: async () => {} };
    const e = await engine({ kv: memoryKv(new Map([["kura/owner", ana]])), auth });
    await settle();
    expect(e.getState().live.state).toBe("offline");
  });
});

describe("data from versions before 0.10", () => {
  const yesterday = Date.now() - 86_400_000;
  const old = {
    workspaces: [{ id: "ws_team", name: "Client", isPersonal: false, createdAt: 100, updatedAt: 100 }, { id: "ws_personal", name: "Personal Space", isPersonal: true }],
    snippets: [
      { id: "a", title: "Capture", code: "clean()", raw: "$ clean()", language: "ts", workspaceId: null, collection: "Utils", favorite: true, createdAt: 200, updatedAt: 300, context: { sourceUrl: "https://x.dev/a", domain: "x.dev", pageTitle: "X", heading: "Setup", capturedAt: 200 } },
      { id: "b", title: "In a workspace", code: "b", language: "text", workspaceId: "ws_team", createdAt: 1, updatedAt: 900 },
      { id: "c", title: "Its workspace is gone", code: "c", workspaceId: "ws_deleted_long_ago", updatedAt: "Just now" },
      { id: "d", title: "Over the old limit", code: "d", localOnly: true, updatedAt: 300 },
      { id: "e", title: "Has a key", code: `ghp_${"a1B2".repeat(9)}`, localOnly: true, hasSecretWarning: true, updatedAt: 300, deletedAt: yesterday },
      { id: "f", title: "Nothing in it", code: "", raw: "" },
      null,
      { title: "no id" },
    ],
    purged: [{ id: "z", purgedAt: 700 }],
  };

  it("arrives complete and visible", async () => {
    const data = new Map(Object.entries(fromLegacy({ ...old, owner: null, activeWorkspaceId: "ws_team" })));
    const e = await engine({ kv: memoryKv(data) });
    const by = Object.fromEntries(e.getState().snippets.map((s) => [s.id, s]));
    expect(Object.keys(by).sort()).toEqual(["a", "b", "c", "d", "e"]);
    expect(by.a).toMatchObject({ language: "typescript", tags: ["Utils"], pinned: true, workspaceId: "ws_personal", sourceUrl: "https://x.dev/a", domain: "x.dev", heading: "Setup", raw: "$ clean()", updatedAt: 300 });
    expect(by.b.workspaceId).toBe("ws_team");
    expect(by.c).toMatchObject({ workspaceId: "ws_personal", updatedAt: 1 });
    expect(by.d.localOnly).toBeNull();
    expect(by.e).toMatchObject({ localOnly: "secret", deletedAt: yesterday });
    expect(e.getState().activeWorkspaceId).toBe("ws_team");
  });

  it("can run twice without undoing what happened since", async () => {
    const kv = memoryKv();
    await upgrade(kv, { ...old, owner: null });
    const e = await engine({ kv });
    await e.updateSnippet("a", { title: "Renamed since" });
    await upgrade(kv, { ...old, owner: null, snippets: [...old.snippets, { id: "late", code: "added by an old tab", title: "Late", updatedAt: 400 }] });
    expect(titles(await engine({ kv }))).toEqual(["Has a key", "In a workspace", "Its workspace is gone", "Late", "Over the old limit", "Renamed since"]);
  });

  it("knows what the account already has", () => {
    const put = fromLegacy({ ...old, owner: ana, uploadedAt: 500 }) as Record<string, any>;
    const dirty = (id: string) => put[`kura/${ana.id}/s/${id}`].dirty;
    expect([dirty("a"), dirty("b"), dirty("d"), dirty("e")]).toEqual([false, true, true, true]);
    expect(put[`kura/${ana.id}/s/a`].workspaceId).toBe(getPersonalWorkspaceId(ana.id));
    expect(put[`kura/${ana.id}/t/z`]).toBe(700);
  });
});
