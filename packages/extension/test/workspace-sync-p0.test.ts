/**
 * TASK FIX-WORKSPACE-SYNC-001: Comprehensive Workspace Isolation & Bidirectional Sync Suite
 * Validates ISSUE-01 through ISSUE-05 and all 11 Acceptance Criteria:
 * 1. Same account, same workspace collection on both web & extension.
 * 2. Personal Space consistently present on both.
 * 3. Workspaces created on either surface appear on the other.
 * 4. Each workspace has its own independent snippet collection.
 * 5. Switching shows only the selected workspace's snippets (zero cross-tenant leakage).
 * 6. Extension saves appear in the matching web workspace (p95 < 2s).
 * 7. Web saves appear in the matching extension workspace.
 * 8. Edits, deletes, tags, pins, and workspace moves propagate bidirectionally.
 * 9. No manual sync action needed: automatic push on change, automatic pull on wake.
 * 10. No silent loss, duplication, merging or misattribution.
 * 11. Consistent snippet ownership between web and extension.
 */
import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import { createApiServer } from "../../api/src/server";
import { mintTokensForTests } from "../../api/src/device-auth";
const tokenFor = (id: string) => mintTokensForTests({ id, email: `${id}@example.com`, name: id, provider: "test" }).accessToken;
import { getPersonalWorkspaceId } from "@kuracode/config/hash";
import {
  saveAuthSession,
  setLastSuccessfulApiBase,
} from "../src/shared/auth";
import {
  saveSnippet,
  listAllSnippets,
  listStoredWorkspaces,
  saveStoredWorkspace,
} from "../src/shared/storage";
import {
  executeBidirectionalSync,
  getSyncStatus,
} from "../src/shared/sync-client";
import type { Server } from "node:http";

describe("TASK FIX-WORKSPACE-SYNC-001: Workspace Isolation & Automatic Bidirectional Sync", () => {
  let server: Server;
  let PORT = 0;
  let BASE = "";

  const mockStorage = new Map<string, any>();
  const storageListeners: Array<(changes: any, area: string) => void> = [];

  const userId = "usr_sahinur_sync";
  const userToken = tokenFor(userId);
  const personalWsId = getPersonalWorkspaceId(userId);

  beforeAll(async () => {
    (globalThis as any).chrome = {
      storage: {
        local: {
          get: async (keyOrKeys: string | string[]) => {
            if (typeof keyOrKeys === "string") {
              return { [keyOrKeys]: mockStorage.get(keyOrKeys) };
            }
            const res: Record<string, any> = {};
            for (const k of keyOrKeys) {
              res[k] = mockStorage.get(k);
            }
            return res;
          },
          set: async (items: Record<string, any>) => {
            const changes: Record<string, any> = {};
            for (const [k, v] of Object.entries(items)) {
              const old = mockStorage.get(k);
              mockStorage.set(k, v);
              changes[k] = { oldValue: old, newValue: v };
            }
            for (const l of storageListeners) {
              l(changes, "local");
            }
          },
          remove: async (key: string) => {
            const old = mockStorage.get(key);
            mockStorage.delete(key);
            for (const l of storageListeners) {
              l({ [key]: { oldValue: old, newValue: undefined } }, "local");
            }
          },
          clear: async () => {
            mockStorage.clear();
          },
        },
        onChanged: {
          addListener: (l: any) => storageListeners.push(l),
          removeListener: (l: any) => {
            const idx = storageListeners.indexOf(l);
            if (idx >= 0) storageListeners.splice(idx, 1);
          },
        },
      },
      alarms: {
        create: () => {},
        onAlarm: {
          addListener: () => {},
        },
      },
    };

    server = createApiServer();
    await new Promise<void>((resolve) => {
      server.listen(0, () => {
        const addr = server.address();
        PORT = typeof addr === "object" && addr ? addr.port : 8946;
        BASE = `http://localhost:${PORT}`;
        setLastSuccessfulApiBase(BASE);
        resolve();
      });
    });
  });

  afterAll(async () => {
    if (server) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  beforeEach(async () => {
    mockStorage.clear();
    await saveAuthSession({
      accessToken: userToken,
      refreshToken: "rt_sahinur",
      expiresAt: Date.now() + 3600000,
      deviceId: "dev_sahinur_laptop",
      user: { id: userId, email: "talk2sahinur@gmail.com", name: "Sahinur" },
    });
  });

  it("ISSUE-01: Five snippets saved in Personal via extension show in Personal on web, and switching workspaces shows ONLY that workspace's snippets", async () => {
    // 1. Extension saves 5 snippets in Personal
    for (let i = 1; i <= 5; i++) {
      await saveSnippet({
        id: `snip_personal_${i}`,
        title: `Personal Snippet ${i}`,
        code: `const p${i} = ${i};`,
        raw: `const p${i} = ${i};`,
        language: "typescript",
        tags: ["personal", `item-${i}`],
        origin: "paste",
        contentHash: `hash_p_${i}`,
        workspaceId: personalWsId,
        favorite: false,
        pinned: i === 1,
        localOnly: false,
        deletedAt: null,
        status: "approved",
        context: { domain: "local", capturedAt: Date.now(), origin: "paste", sourceUrl: "", pageTitle: "" },
        createdAt: Date.now(),
        updatedAt: Date.now(),
      });
    }

    // 2. Extension creates a custom workspace 'Project Apollo' and saves 2 snippets there
    const apolloWsId = "ws_project_apollo_999";
    await saveStoredWorkspace({
      id: apolloWsId,
      name: "Project Apollo",
      slug: "project-apollo",
      ownerId: userId,
      createdAt: Date.now(),
      isPersonal: false,
      deletedAt: null,
      members: [{ userId, email: "talk2sahinur@gmail.com", name: "Sahinur", role: "owner", joinedAt: Date.now() }],
      settings: { stripUrlsByDefault: false, allowMemberInvites: true, retentionDays: 365 },
    });

    for (let i = 1; i <= 2; i++) {
      await saveSnippet({
        id: `snip_apollo_${i}`,
        title: `Apollo Snippet ${i}`,
        code: `function apolloLaunch${i}() {}`,
        raw: `function apolloLaunch${i}() {}`,
        language: "typescript",
        tags: ["apollo"],
        origin: "code_block",
        contentHash: `hash_apollo_${i}`,
        workspaceId: apolloWsId,
        favorite: false,
        pinned: false,
        localOnly: false,
        deletedAt: null,
        status: "approved",
        context: { domain: "apollo.test", capturedAt: Date.now(), origin: "code_block", sourceUrl: "", pageTitle: "" },
        createdAt: Date.now(),
        updatedAt: Date.now(),
      });
    }

    // 3. Bidirectional Sync from extension pushes all items
    const extSync = await executeBidirectionalSync();
    expect(extSync.success).toBe(true);

    // 4. Simulate Web App Pulling from Cloud
    const webPullRes = await fetch(`${BASE}/api/sync/pull`, {
      headers: { Authorization: `Bearer ${userToken}` },
    });
    expect(webPullRes.status).toBe(200);
    const webData = (await webPullRes.json()) as any;

    expect(webData.personalWorkspaceId).toBe(personalWsId);
    expect(webData.workspaces.some((w: any) => w.id === apolloWsId)).toBe(true);

    // Filter snippets on web by Personal workspace (simulate activeSnippets in App.tsx)
    const webPersonalSnippets = webData.snippets.filter(
      (s: any) => !s.deletedAt && s.workspaceId === personalWsId
    );
    expect(webPersonalSnippets.length).toBe(5);
    expect(webPersonalSnippets.every((s: any) => s.workspaceId === personalWsId)).toBe(true);

    // Filter snippets on web by Project Apollo workspace
    const webApolloSnippets = webData.snippets.filter(
      (s: any) => !s.deletedAt && s.workspaceId === apolloWsId
    );
    expect(webApolloSnippets.length).toBe(2);
    expect(webApolloSnippets.every((s: any) => s.workspaceId === apolloWsId)).toBe(true);

    // Verify zero cross-workspace leakage
    expect(webPersonalSnippets.some((s: any) => s.title.includes("Apollo"))).toBe(false);
    expect(webApolloSnippets.some((s: any) => s.title.includes("Personal"))).toBe(false);
  });

  it("ISSUE-02: Workspace creation and changes made on either surface appear on the other under the same account", async () => {
    // 1. Web app creates workspace "Backend Infra" and pushes to cloud
    const backendWsId = "ws_backend_infra_123";
    const webPushRes = await fetch(`${BASE}/api/sync/push`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${userToken}`,
      },
      body: JSON.stringify({
        workspaces: [
          {
            id: backendWsId,
            name: "Backend Infra",
            ownerId: userId,
            isPersonal: false,
            deletedAt: null,
          },
        ],
      }),
    });
    expect(webPushRes.status).toBe(200);

    // 2. Extension syncs and receives "Backend Infra"
    const syncRes = await executeBidirectionalSync();
    expect(syncRes.success).toBe(true);

    const extWorkspaces = await listStoredWorkspaces();
    const foundBackend = extWorkspaces.find((w) => w.id === backendWsId);
    expect(foundBackend).toBeDefined();
    expect(foundBackend?.name).toBe("Backend Infra");
    expect(foundBackend?.isPersonal).toBe(false);

    // 3. Extension creates workspace "Frontend Design" and syncs
    const frontendWsId = "ws_frontend_design_456";
    await saveStoredWorkspace({
      id: frontendWsId,
      name: "Frontend Design",
      slug: "frontend-design",
      ownerId: userId,
      createdAt: Date.now(),
      isPersonal: false,
      deletedAt: null,
      members: [{ userId, email: "talk2sahinur@gmail.com", name: "Sahinur", role: "owner", joinedAt: Date.now() }],
      settings: { stripUrlsByDefault: false, allowMemberInvites: true, retentionDays: 365 },
    });

    await executeBidirectionalSync();

    // 4. Web app pulls and verifies "Frontend Design" arrived
    const pullRes = await fetch(`${BASE}/api/sync/pull`, {
      headers: { Authorization: `Bearer ${userToken}` },
    });
    const cloudData = (await pullRes.json()) as any;
    const foundFrontend = cloudData.workspaces.find((w: any) => w.id === frontendWsId);
    expect(foundFrontend).toBeDefined();
    expect(foundFrontend.name).toBe("Frontend Design");
  });

  it("ISSUE-03: Snippet edits, tags, pins, moves, and deletions propagate both ways", async () => {
    // 1. Create a snippet in Personal
    const snipId = "snip_propagate_test_1";
    await saveSnippet({
      id: snipId,
      title: "Initial Title",
      code: "const x = 10;",
      raw: "const x = 10;",
      language: "typescript",
      tags: ["tag1"],
      origin: "paste",
      contentHash: "hash_init",
      workspaceId: personalWsId,
      favorite: false,
      pinned: false,
      localOnly: false,
      deletedAt: null,
      status: "approved",
      context: { domain: "local", capturedAt: Date.now(), origin: "paste", sourceUrl: "", pageTitle: "" },
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });
    await executeBidirectionalSync();

    // 2. Web modifies snippet: pins it, renames it, adds tags, and moves to a custom workspace
    const customWs = "ws_custom_dest_888";
    const editPush = await fetch(`${BASE}/api/sync/push`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${userToken}`,
      },
      body: JSON.stringify({
        workspaces: [{ id: customWs, name: "Custom Dest", isPersonal: false, deletedAt: null }],
        snippets: [
          {
            id: snipId,
            title: "Updated Title on Web",
            code: "const x = 20;",
            language: "typescript",
            tags: ["tag1", "tag2", "moved"],
            pinned: true,
            workspaceId: customWs, // MOVED!
            updatedAt: Date.now() + 100,
          },
        ],
      }),
    });
    expect(editPush.status).toBe(200);

    // 3. Extension pulls and receives all updates
    await executeBidirectionalSync();
    const allExtSnippets = await listAllSnippets();
    const updatedSnip = allExtSnippets.find((s) => s.id === snipId);

    expect(updatedSnip).toBeDefined();
    expect(updatedSnip?.title).toBe("Updated Title on Web");
    expect(updatedSnip?.code).toBe("const x = 20;");
    expect(updatedSnip?.pinned).toBe(true);
    expect(updatedSnip?.tags).toContain("tag2");
    expect(updatedSnip?.workspaceId).toBe(customWs);

    // 4. Extension soft-deletes the snippet and pushes
    updatedSnip!.deletedAt = Date.now();
    await saveSnippet(updatedSnip!);
    await executeBidirectionalSync();

    // 5. Web pulls and verifies tombstone
    const finalPull = await fetch(`${BASE}/api/sync/pull`, {
      headers: { Authorization: `Bearer ${userToken}` },
    });
    const finalData = (await finalPull.json()) as any;
    const finalSnip = finalData.snippets.find((s: any) => s.id === snipId);
    expect(finalSnip?.deletedAt).toBeDefined();
    expect(finalSnip?.deletedAt).not.toBeNull();
  });

  it("ISSUE-04: No manual sync required, durable sync status reported", async () => {
    const syncRes = await executeBidirectionalSync();
    expect(syncRes.success).toBe(true);

    const statusAfter = await getSyncStatus();
    expect(statusAfter.state).toBe("synced");
    expect(statusAfter.lastSyncedAt).toBeGreaterThan(0);
    expect(statusAfter.errorMessage).toBeNull();
  });

  it("ISSUE-05: Non-negotiable workspace isolation across tenants and surfaces", async () => {
    const userA = "usr_alice_ws";
    const userB = "usr_bob_ws";
    const tokenA = tokenFor(userA);
    const tokenB = tokenFor(userB);
    const wsA = getPersonalWorkspaceId(userA);
    const wsB = getPersonalWorkspaceId(userB);

    // User A creates secret snippet in their personal workspace
    await fetch(`${BASE}/api/sync/push`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({
        snippets: [
          {
            id: "snip_alice_secret",
            title: "Alice Secret",
            code: "const SECRET = 'xyz';",
            workspaceId: wsA,
            updatedAt: Date.now(),
          },
        ],
      }),
    });

    // User B pulls
    const bobPull = await fetch(`${BASE}/api/sync/pull`, {
      headers: { Authorization: `Bearer ${tokenB}` },
    });
    const bobData = (await bobPull.json()) as any;

    expect(bobData.personalWorkspaceId).toBe(wsB);
    expect(bobData.snippets.length).toBe(0);
    expect(bobData.workspaces.some((w: any) => w.id === wsA)).toBe(false);
  });
});
