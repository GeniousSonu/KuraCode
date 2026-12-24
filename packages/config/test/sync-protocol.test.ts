import { describe, expect, it } from "vitest";
import { ApiError, newSyncState, syncOnce, type PulledChanges, type RejectReason, type SyncHost, type SyncState, type WireSnippet } from "../src/sync-protocol.ts";

const snippet = (id: string, over: Partial<WireSnippet> = {}): WireSnippet => ({
  id, workspaceId: "ws", title: id, code: id, raw: "", note: "", heading: "", language: "ts", tags: [], domain: "", sourceUrl: "", pageTitle: "",
  pinned: false, origin: "paste", deletedAt: null, createdAt: 1, updatedAt: 10, ...over,
});
const entitlements = { plan: "pro", status: "early_access", cloudSync: true, maxSyncedSnippets: 10, endsAt: null };
const pull = (over: object = {}) => ({ snippets: [], workspaces: [], personalWorkspaceId: "p", cursor: 5, scope: "s1", hasMore: false, reset: false, workspaceIds: ["p"], realtime: null, entitlements, ...over });

function fakeHost(answers: { push?: (body: any) => any; pulls: object[] }, dirty: any[] = [], workspaces: any[] = []) {
  const log = { pushes: [] as any[], pullPaths: [] as string[], settled: [] as Array<[any[], Map<string, RejectReason>]>, merges: [] as Array<[PulledChanges, SyncState]> };
  const host: SyncHost = {
    call: async (path, init) => {
      if (path === "/api/sync/push") {
        log.pushes.push(init!.body);
        return answers.push?.(init!.body) ?? { rejected: [] };
      }
      log.pullPaths.push(path);
      return answers.pulls[log.pullPaths.length - 1];
    },
    outgoing: async () => ({ snippets: dirty, workspaces }),
    settle: async (sent, rejected) => void log.settled.push([sent, rejected]),
    merge: async (changes, state) => void log.merges.push([changes, state]),
  };
  return { host, log };
}

describe("syncOnce", () => {
  it("sends workspaces before snippets, then pulls every page and saves the state with each", async () => {
    const { host, log } = fakeHost({ pulls: [pull({ cursor: 7, hasMore: true }), pull({ cursor: 9 })] }, [snippet("a")], [{ id: "w1", name: "W", updatedAt: 3 }]);
    const result = await syncOnce(host, newSyncState("u1"), "client-1");
    expect(log.pushes.map((p) => [p.clientId, p.workspaces.length, p.snippets.length])).toEqual([["client-1", 1, 0], ["client-1", 0, 1]]);
    expect(log.pullPaths).toEqual(["/api/sync/pull?cursor=0&scope=", "/api/sync/pull?cursor=7&scope=s1"]);
    expect(log.merges.map(([, s]) => s.cursor)).toEqual([7, 9]);
    expect(result).toMatchObject({ uploaded: true, state: { userId: "u1", cursor: 9, scope: "s1" } });
  });

  it("settles exactly the versions it sent, with the reasons for refused ones", async () => {
    const { host, log } = fakeHost({ push: () => ({ rejected: [{ id: "b", reason: "limit_reached" }] }), pulls: [pull()] }, [snippet("a", { updatedAt: 11 }), snippet("b")]);
    await syncOnce(host, newSyncState("u1"), "c");
    expect(log.settled).toEqual([[[{ id: "a", updatedAt: 11 }, { id: "b", updatedAt: 10 }], new Map([["b", "limit_reached"]])]]);
  });

  it("splits big uploads and settles each part, so a later failure keeps earlier progress", async () => {
    let calls = 0;
    const { host, log } = fakeHost(
      { push: () => { if (++calls === 3) throw new TypeError("offline"); return { rejected: [] }; }, pulls: [] },
      Array.from({ length: 8 }, (_, i) => snippet(`s${i}`, { code: "x".repeat(250_000) }))
    );
    await expect(syncOnce(host, newSyncState("u1"), "c")).rejects.toThrow("offline");
    expect(log.pushes[0].snippets.length).toBeLessThan(5);
    expect(JSON.stringify(log.pushes[0]).length).toBeLessThan(2_000_000);
    expect(log.settled).toHaveLength(2);
    expect(log.merges).toHaveLength(0);
  });

  it("still downloads when the plan has ended", async () => {
    const { host, log } = fakeHost({ push: () => { throw new ApiError(402, "Pro", "plan_required"); }, pulls: [pull({ snippets: [snippet("r")] })] }, [snippet("a")]);
    expect((await syncOnce(host, newSyncState("u1"), "c")).uploaded).toBe(false);
    expect(log.settled).toHaveLength(0); // the change is still waiting
    expect(log.merges[0][0].snippets).toHaveLength(1);
  });

  it("passes on which workspaces to keep only when access changed", async () => {
    const { host, log } = fakeHost({ pulls: [pull({ reset: true, workspaceIds: ["p", "w2"], hasMore: true, cursor: 6 }), pull({ cursor: 8 })] });
    await syncOnce(host, { userId: "u1", cursor: 99, scope: "old" }, "c");
    expect(log.merges.map(([c]) => c.keepWorkspaceIds)).toEqual([["p", "w2"], null]);
  });

  it("stops paging when the server makes no progress", async () => {
    const { host, log } = fakeHost({ pulls: [pull({ cursor: 4, hasMore: true }), pull({ cursor: 4, hasMore: true })] });
    await syncOnce(host, newSyncState("u1"), "c");
    expect(log.pullPaths).toHaveLength(2);
  });
});
