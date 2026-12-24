/** A library that arrives from the app's old address. */
import { describe, expect, it } from "vitest";
import { getPersonalWorkspaceId } from "@kuracode/config/hash";
import { createEngine, memoryKv, receive, type Auth, type Person } from "../src/engine/index.ts";

const ana: Person = { id: "0b9f3c1e-0000-4000-8000-000000000001", name: "Ana", email: "ana@example.com" };
const ben: Person = { id: "0b9f3c1e-0000-4000-8000-000000000002", name: "Ben", email: "ben@example.com" };
const row = (id: string, updatedAt = 10, more: object = {}) => ({ id, workspaceId: "ws_personal", title: id, code: id, language: "plaintext", tags: [], note: "", pinned: false, domain: "", sourceUrl: "", pageTitle: "", heading: "", licenseHint: "", origin: "paste", createdAt: 1, updatedAt, deletedAt: null, localOnly: null, dirty: true, ...more });
const workspace = (id: string) => ({ id, name: id, isPersonal: false, role: "owner", shared: false, memberCount: 1, createdAt: 1, updatedAt: 1, deletedAt: null, dirty: true });
const store = (records: Record<string, unknown>) => {
  const data = new Map(Object.entries(records));
  return { data, kv: memoryKv(data) };
};
const has = (data: Map<string, unknown>, part = "/s/") => [...data.keys()].filter((k) => k.includes(part)).sort();
/** Signed in, but the server can't be reached. */
const session = (user: Person | null): Auth => ({ user: async () => user, token: async () => Promise.reject(new Error("offline")), onChange: () => {}, signOut: async () => {} });
const shows = async (data: Map<string, unknown>, user: Person | null) => {
  const e = createEngine({ kv: memoryKv(data), auth: session(user), apiBase: "http://localhost:1", live: false });
  await e.ready;
  await new Promise((r) => setTimeout(r, 20));
  const seen = e.getState().snippets.map((s) => s.title).sort();
  await e.close();
  return seen;
};

describe("an address nobody has used yet", () => {
  it("gets the library exactly as it was, with workspaces, trash, settings and account", async () => {
    const old = { "kura/owner": ana, "kura/client": "old", "kura/prefs": { theme: "dark" }, [`kura/${ana.id}/sync`]: { userId: ana.id, cursor: 7 }, [`kura/${ana.id}/s/a`]: row("a"), [`kura/${ana.id}/s/b`]: row("b", 9, { deletedAt: 5 }), [`kura/${ana.id}/w/w1`]: workspace("w1"), [`kura/${ana.id}/t/z`]: 3, [`kura/${ana.id}/active`]: "w1" };
    const { data, kv } = store({ "kura/owner": null, "kura/client": "new" });
    expect(await receive(kv, old)).toBe(1);
    expect(Object.fromEntries(data)).toEqual({ ...old, "kura/client": "new" });
  });

  it("takes nothing that isn't part of a library", async () => {
    const { data, kv } = store({});
    await receive(kv, { "kura/local/s/a": row("a"), "something-else": 1 });
    expect([...data.keys()]).toEqual(["kura/local/s/a"]);
  });
});

describe("an address that is in use already", () => {
  it("keeps what is newer on either side, and changes nothing the second time", async () => {
    const old = { "kura/owner": null, "kura/prefs": { theme: "dark" }, "kura/local/s/a": row("a", 20, { title: "newer" }), "kura/local/s/b": row("b", 5), "kura/local/s/c": row("c"), "kura/local/w/w1": workspace("w1") };
    const { data, kv } = store({ "kura/owner": null, "kura/prefs": { theme: "light" }, "kura/local/s/a": row("a", 10), "kura/local/s/b": row("b", 6, { title: "edited here" }), "kura/local/s/d": row("d") });
    expect(await receive(kv, old)).toBe(2);
    expect(await shows(new Map(data), null)).toEqual(["c", "d", "edited here", "newer"]);
    expect(data.get("kura/prefs")).toEqual({ theme: "light" });
    const before = structuredClone(Object.fromEntries(data));
    expect(await receive(kv, old)).toBe(0);
    expect(Object.fromEntries(data)).toEqual(before);
  });

  it("files what was kept without an account in the account that is open here, and it stays there", async () => {
    const old = { "kura/owner": null, "kura/local/s/a": row("a", 10, { dirty: false }), "kura/local/s/b": row("b", 10, { workspaceId: "w1" }), "kura/local/s/c": row("c", 10, { workspaceId: "gone" }), "kura/local/w/w1": workspace("w1") };
    const { data, kv } = store({ "kura/owner": ana, [`kura/${ana.id}/s/mine`]: row("mine", 10, { workspaceId: getPersonalWorkspaceId(ana.id) }) });
    await receive(kv, old);
    expect(has(data)).toEqual(["a", "b", "c", "mine"].map((id) => `kura/${ana.id}/s/${id}`));
    expect(data.get(`kura/${ana.id}/s/a`)).toMatchObject({ dirty: true, workspaceId: getPersonalWorkspaceId(ana.id) });
    expect(data.get(`kura/${ana.id}/s/b`)).toMatchObject({ workspaceId: "w1" });
    expect(data.get(`kura/${ana.id}/s/c`)).toMatchObject({ workspaceId: getPersonalWorkspaceId(ana.id) });
    // Starting the app must not take it for the rest of a move and clear it away.
    expect(await shows(data, ana)).toEqual(["a", "b", "c", "mine"]);
    expect(await shows(data, ana)).toEqual(["a", "b", "c", "mine"]);
  });

  it("keeps two people's snippets apart", async () => {
    // At the old address: kept after Ben signed out, one of them Ana's. Here: Ana is signed in.
    const old = { "kura/owner": null, "kura/local/from": ben.id, "kura/local/s/ben": row("ben"), "kura/local/s/ana": row("ana", 10, { of: ana.id }), "kura/local/t/z": 4 };
    const { data, kv } = store({ "kura/owner": ana, [`kura/${ana.id}/s/mine`]: row("mine") });
    await receive(kv, old);
    expect(has(data)).toEqual([`kura/${ana.id}/s/ana`, `kura/${ana.id}/s/mine`, "kura/local/s/ben"]);
    expect(data.get("kura/local/s/ben")).toMatchObject({ of: ben.id });
    expect(has(data, "/t/")).toEqual([`kura/${ben.id}/t/z`]);
    expect(await shows(data, ana)).toEqual(["ana", "mine"]);
    expect(await shows(data, ben)).toEqual(["ben"]);
  });

  it("remembers whose the arrivals are when nobody is signed in", async () => {
    const { data, kv } = store({ "kura/owner": null, "kura/local/s/here": row("here") });
    await receive(kv, { "kura/owner": null, "kura/local/from": ben.id, "kura/local/s/ben": row("ben") });
    expect(await shows(new Map(data), null)).toEqual(["ben", "here"]);
    expect(await shows(new Map(data), ana)).toEqual(["here"]);
    expect(await shows(new Map(data), ben)).toEqual(["ben", "here"]);
  });

  it("only needs what the server doesn't have when both addresses sync with the same account", async () => {
    const at = (id: string) => `kura/${ana.id}/s/${id}`;
    const old = { "kura/owner": ana, [`kura/${ana.id}/sync`]: { cursor: 5 }, [at("synced")]: row("synced", 10, { dirty: false }), [at("waiting")]: row("waiting"), [at("key")]: row("key", 10, { localOnly: "secret" }) };
    const { data, kv } = store({ "kura/owner": ana, [`kura/${ana.id}/sync`]: { cursor: 9 } });
    expect(await receive(kv, old)).toBe(2);
    expect(has(data)).toEqual([at("key"), at("waiting")]);
    expect(data.get(`kura/${ana.id}/sync`)).toEqual({ cursor: 9 });
  });

  it("brings another account's library along without opening it", async () => {
    const { data, kv } = store({ "kura/owner": ana, [`kura/${ana.id}/s/mine`]: row("mine") });
    await receive(kv, { "kura/owner": ben, [`kura/${ben.id}/sync`]: { userId: ben.id, cursor: 5 }, [`kura/${ben.id}/s/his`]: row("his") });
    expect(data.get("kura/owner")).toEqual(ana);
    expect(await shows(data, ana)).toEqual(["mine"]);
  });
});
