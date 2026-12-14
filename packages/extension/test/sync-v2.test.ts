/**
 * Sync protocol v2 guarantees, end to end against the real API (in-memory store):
 * secrets never leave the device, permanent deletes propagate, expired access
 * tokens are refreshed, and a capture made mid-sync is not overwritten.
 */
import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import type { Server } from "node:http";
import { createApiServer } from "../../api/src/server";
import { mintTokensForTests } from "../../api/src/device-auth";
import { resetMemoryStoreForTests } from "../../api/src/sync";
import { saveAuthSession, getAuthSession, setLastSuccessfulApiBase } from "../src/shared/auth";
import { makeSnippet, saveSnippet, permanentDeleteSnippet, listAllSnippets, listPurgeTombstones } from "../src/shared/storage";
import { executeBidirectionalSync, getSyncStatus } from "../src/shared/sync-client";

const store = new Map<string, unknown>();
(globalThis as any).chrome = {
  storage: {
    local: {
      get: async (k: string | string[]) => Object.fromEntries((Array.isArray(k) ? k : [k]).map((key) => [key, structuredClone(store.get(key))])),
      set: async (items: Record<string, unknown>) => {
        for (const [k, v] of Object.entries(items)) store.set(k, structuredClone(v));
      },
      remove: async (k: string) => void store.delete(k),
    },
    onChanged: { addListener() {}, removeListener() {} },
  },
};

const user = { id: "user-carol", email: "carol@example.com", name: "Carol", provider: "github" };
let server: Server;
let BASE = "";

async function signIn(opts: { expired?: boolean } = {}) {
  const t = mintTokensForTests(user, "dev_carol");
  await saveAuthSession({
    accessToken: opts.expired ? "kura_at_expired.invalid.token" : t.accessToken,
    refreshToken: t.refreshToken,
    expiresAt: opts.expired ? Date.now() - 1000 : t.expiresAt,
    deviceId: "dev_carol",
    user: { id: user.id, email: user.email, name: user.name },
  });
}

async function serverSnippets() {
  const res = await fetch(`${BASE}/api/sync/pull`, { headers: { Authorization: `Bearer ${mintTokensForTests(user).accessToken}` } });
  return ((await res.json()) as any).snippets as any[];
}

beforeAll(async () => {
  server = createApiServer();
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const addr = server.address();
  BASE = `http://localhost:${typeof addr === "object" && addr ? addr.port : 0}`;
});
afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));
beforeEach(() => {
  store.clear();
  resetMemoryStoreForTests();
  setLastSuccessfulApiBase(BASE);
});

describe("sync v2", () => {
  it("never uploads a snippet that contains a credential", async () => {
    await signIn();
    await saveSnippet(makeSnippet({ title: "env", code: 'const key = "AKIA' + 'IOSFODNN7EXAMPLE";\nconst s = "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY";' }));
    await saveSnippet(makeSnippet({ title: "ok", code: "const sum = (a, b) => a + b;" }));

    const result = await executeBidirectionalSync();
    expect(result.success).toBe(true);

    const local = await listAllSnippets();
    expect(local.find((s) => s.title === "env")?.localOnly).toBe(true);
    expect((await serverSnippets()).map((s) => s.title)).toEqual(["ok"]);
  });

  it("propagates a permanent delete and clears the local tombstone once acknowledged", async () => {
    await signIn();
    const s = makeSnippet({ title: "temp", code: "console.log(1)" });
    await saveSnippet(s);
    await executeBidirectionalSync();

    await permanentDeleteSnippet(s.id);
    expect(await listPurgeTombstones()).toHaveLength(1);
    await executeBidirectionalSync();

    expect(await listPurgeTombstones()).toHaveLength(0);
    expect((await serverSnippets()).find((x) => x.id === s.id)).toMatchObject({ purged: true, code: "" });
  });

  it("refreshes an expired access token instead of failing", async () => {
    await signIn({ expired: true });
    await saveSnippet(makeSnippet({ title: "after refresh", code: "x()" }));
    const result = await executeBidirectionalSync();
    expect(result.success).toBe(true);
    expect((await getAuthSession())?.accessToken).toMatch(/^kura_at_/);
    expect((await serverSnippets()).map((s) => s.title)).toContain("after refresh");
  });

  it("signs out locally (keeping snippets) when the refresh token is rejected", async () => {
    await saveAuthSession({
      accessToken: "kura_at_bad.bad.bad",
      refreshToken: "kura_rt_bad.bad.bad",
      expiresAt: Date.now() - 1,
      deviceId: "dev_carol",
      user: { id: user.id, email: user.email, name: user.name },
    });
    await saveSnippet(makeSnippet({ title: "keep me", code: "1" }));
    const result = await executeBidirectionalSync();
    expect(result.success).toBe(false);
    expect(await getAuthSession()).toBeNull();
    expect((await getSyncStatus()).state).toBe("local_only");
    expect((await listAllSnippets()).map((s) => s.title)).toEqual(["keep me"]);
  });

  it("keeps a snippet captured while a sync is in flight", async () => {
    await signIn();
    await saveSnippet(makeSnippet({ title: "first", code: "a" }));
    const syncing = executeBidirectionalSync();
    await saveSnippet(makeSnippet({ title: "captured mid-sync", code: "b" }));
    await syncing;
    const titles = (await listAllSnippets()).map((s) => s.title);
    expect(titles).toContain("first");
    expect(titles).toContain("captured mid-sync");
  });
});
