/** What people have in version 0.9.1 arrives in this one. The shapes below were written by the released extension. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getPersonalWorkspaceId } from "@kuracode/config/hash";
import { createEngine, type Auth } from "@kuracode/ui/engine";
import { getInlineSettings } from "../src/shared/inline-settings";
import { chromeKv, moveOldLibrary } from "../src/shared/store";
import { fakeChrome } from "./fake-chrome";

const now = Date.now();
const snippet = (id: string, over = {}) => ({
  id, workspaceId: null, title: `Snippet ${id}`, code: `code(${id})`, raw: `code(${id})`, language: "javascript", tags: [], favorite: false, pinned: false, origin: "paste", contentHash: "h_1", deletedAt: null, localOnly: false,
  hasSecretWarning: false, context: { sourceUrl: "https://x.dev/a", pageTitle: "A", domain: "x.dev", capturedAt: now - 5000, origin: "paste" }, status: "draft", createdAt: now - 5000, updatedAt: now - 4000, ...over,
});

let data: Record<string, any>;
let fresh: ReturnType<typeof fakeChrome>;
beforeEach(() => {
  const fake = fakeChrome();
  data = fake.data;
  fresh = fakeChrome(data);
  vi.stubGlobal("chrome", fake.chrome);
});
afterEach(() => vi.unstubAllGlobals());

const open = async () => {
  const engine = createEngine({ kv: chromeKv, auth: null, apiBase: "http://localhost:1", live: false, migrate: moveOldLibrary });
  await engine.ready;
  const state = engine.getState();
  await engine.close();
  return state;
};

it("without an account", async () => {
  Object.assign(data, {
    "kuracode.snippets.v1": [snippet("1", { pinned: true }), snippet("2", { workspaceId: "ws_a" }), snippet("3", { deletedAt: now - 1000 })],
    "kuracode.workspaces.v1": [{ id: "ws_a", name: "Client", slug: "client", ownerId: "", createdAt: now, members: [], settings: {}, updatedAt: now }],
    "kuracode.active_workspace.v1": "ws_a",
    "kuracode.settings.v1": { wrapLines: false, tabSize: 4, lineNumbers: true, omitSourcePage: true },
    "kuracode.inline_settings.v1": { mode: "always", disabledHosts: ["example.com"] },
    "kuracode.clipboard_items": [
      { id: "clip_1", text: "kept because it is pinned", pinned: true, capturedAt: now - 9000, expiresAt: now - 1 },
      { id: "clip_2", text: "expired", pinned: false, capturedAt: now - 9000, expiresAt: now - 1 },
    ],
  });
  const state = await open();
  expect(state.snippets.map((s) => s.id).sort()).toEqual(["1", "2", "3", "snip_mig_1"]);
  expect(state.snippets.find((s) => s.id === "2")).toMatchObject({ workspaceId: "ws_a", domain: "x.dev", sourceUrl: "https://x.dev/a", pageTitle: "A", updatedAt: now - 4000 });
  expect(state).toMatchObject({ activeWorkspaceId: "ws_a", account: null, prefs: { wrap: false, tabSize: 4, lineNumbers: true } });
  expect(await getInlineSettings()).toEqual({ mode: "always", disabledHosts: ["example.com"], omitSourcePage: true });
  expect(Object.keys(data).filter((k) => !k.startsWith("kura/")).sort()).toEqual(["kuracode.inline_settings.v1"]);
  expect((await open()).snippets).toHaveLength(4);
});

it("with an account, keeping its place in the sync", async () => {
  const user = { id: "0b9f3c1e-0000-4000-8000-000000000001", name: "Ana", email: "ana@example.com" };
  const personal = getPersonalWorkspaceId(user.id);
  Object.assign(data, {
    "kuracode.auth_session.v1": { accessToken: "a", refreshToken: "r", expiresAt: now, user },
    "kuracode.snippets.v1": [snippet("sent", { workspaceId: personal, updatedAt: now - 9000 }), snippet("edited since", { workspaceId: personal }), snippet("never sent", { workspaceId: personal, updatedAt: now - 9000, localOnly: true })],
    "kuracode.workspaces.v1": [{ id: personal, name: "Personal Space", isPersonal: true, ownerId: user.id, createdAt: 1, members: [], settings: {} }],
    "kuracode.purged.v1": [{ id: "gone", purgedAt: now - 3000 }],
    "kuracode.sync_state.v2": { userId: user.id, cursor: 12, lastPushedAt: now - 6000 },
    "kuracode.sync_status.v1": { state: "synced" },
  });
  const state = await open();
  expect(state).toMatchObject({ account: { email: user.email }, activeWorkspaceId: personal });
  // Two snippets and one deletion are still to go up.
  expect(state.live.pending).toBe(3);
  expect(data["kuracode.auth_session.v1"].user).toEqual(user);
});

it("leaves a fresh install alone", async () => {
  await open();
  expect(Object.keys(data)).toEqual(["kura/client"]);
});

describe("the browser stops the extension in the middle of a move", () => {
  const person = { id: "0b9f3c1e-0000-4000-8000-000000000001", name: "Ana", email: "ana@example.com" };
  const auth = (user: () => typeof person | null, signOut = async () => {}): Auth => ({ user: async () => user(), token: () => Promise.reject(new TypeError("offline")), onChange() {}, signOut });
  let restarts = 0;
  /** A new process: nothing is left of the old one but what it had stored. */
  const restart = async (user: typeof person | null) => {
    const engine = createEngine({ kv: { ...chromeKv, name: `restart-${++restarts}` }, auth: auth(() => user), apiBase: "http://localhost:1", live: false });
    await engine.ready;
    await vi.waitFor(() => expect(engine.getState().account?.id).toBe(user?.id));
    await engine.close();
    return engine.getState().snippets.map((s) => s.title);
  };
  /** Lets `n` more writes through. After that the process is as good as dead. */
  const dieAfter = (n: number) => {
    const { local } = chrome.storage;
    for (const call of ["set", "remove"] as const) {
      const real = local[call].bind(local) as (x: any) => Promise<void>;
      local[call] = ((x: any) => (n-- > 0 ? real(x) : new Promise(() => {}))) as never;
    }
    return () => void Object.assign(local, fresh.chrome.storage.local);
  };

  it.each([0, 1, 2, 3])("signing in, after %i writes", async (writes) => {
    const first = createEngine({ kv: chromeKv, auth: null, apiBase: "http://localhost:1", live: false });
    await first.addSnippets([{ code: "1", title: "One" }, { code: "2", title: "Two" }]);
    await first.close();
    const live = dieAfter(writes);
    createEngine({ kv: { ...chromeKv, name: `dying-${++restarts}` }, auth: auth(() => person), apiBase: "http://localhost:1", live: false });
    await new Promise((r) => setTimeout(r, 30));
    live();
    expect((await restart(person)).sort()).toEqual(["One", "Two"]);
    expect(Object.keys(data).filter((k) => k.startsWith("kura/local/"))).toEqual([]);
  });

  it.each([0, 1, 2, 3])("signing out and keeping a copy, after %i writes", async (writes) => {
    let user: typeof person | null = person;
    const engine = createEngine({ kv: { ...chromeKv, name: `dying-${++restarts}` }, auth: auth(() => user, async () => void (user = null)), apiBase: "http://localhost:1", live: false });
    await engine.ready;
    await vi.waitFor(() => expect(engine.getState().account?.id).toBe(person.id));
    await engine.addSnippets([{ code: "1", title: "One" }]);
    const live = dieAfter(writes);
    void engine.signOut(true);
    await new Promise((r) => setTimeout(r, 30));
    live();
    const signedOut = data["kura/owner"] === null;
    expect(await restart(signedOut ? null : person)).toEqual(["One"]);
    if (signedOut) expect(Object.keys(data).filter((k) => k.startsWith(`kura/${person.id}/`))).toEqual([]);
  });
});
