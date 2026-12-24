import { beforeEach, expect, it, vi } from "vitest";
import { memoryKv } from "@kuracode/ui/engine";

const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  vi.stubGlobal("location", { origin: "https://app.example", pathname: "/", search: "", hash: "" });
  vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k) });
});
const move = async () => {
  const { moveOldLibrary } = await import("../old-address/library");
  const kv = memoryKv();
  await moveOldLibrary(kv);
  return kv.all();
};

it("moves the library of an older version, and only then lets go of it", async () => {
  store.set("kuracode_snippets", JSON.stringify([{ id: "a", title: "A", code: "a", language: "typescript", tags: [], workspaceId: "ws_personal", createdAt: 5, updatedAt: 6, deletedAt: null }]));
  store.set("kuracode_sync_state_v2", JSON.stringify({ userId: "u1", cursor: 9, lastPushedAt: 7 }));
  store.set("kuracode_purged", JSON.stringify([{ id: "z", purgedAt: 8 }]));
  const all = await move();
  expect(all["kura/owner"]).toMatchObject({ id: "u1" });
  expect(all["kura/u1/s/a"]).toMatchObject({ code: "a", dirty: false });
  expect(all["kura/u1/t/z"]).toBe(8);
  expect(store.size).toBe(0);
});

it("leaves damaged data where it is instead of losing it", async () => {
  store.set("kuracode_snippets", '[{"id":"a","code":"cut o');
  expect(await move()).toEqual({});
  expect(store.has("kuracode_snippets")).toBe(true);
});
