/**
 * Remote Sync Client for KuraCode Extension (TASK FIX-WORKSPACE-SYNC-001)
 * Bidirectional synchronization with the KuraCode Cloud API (/api/sync/pull and /api/sync/push).
 * Enforces strict workspace isolation, workspace collection synchronization,
 * deterministic Personal Workspace invariant, and resilient offline/online transitions.
 */
import { getAppUrls } from "@kuracode/config/urls";
import { getPersonalWorkspaceId } from "@kuracode/config/hash";
import { EXTENSION_VERSION } from "./version";
import { getAuthSession, getLastSuccessfulApiBase, setLastSuccessfulApiBase } from "./auth";
import { listAllSnippets, listStoredWorkspaces, saveAllStoredWorkspaces } from "./storage";
import type { Snippet } from "./types";
import type { Workspace } from "./workspaces";

export interface SyncStatusRecord {
  state: "synced" | "syncing" | "offline" | "error" | "local_only";
  lastSyncedAt: number | null;
  syncedSnippetCount: number;
  syncedWorkspaceCount?: number;
  errorMessage?: string | null;
  personalWorkspaceId?: string;
}

const SYNC_STATUS_KEY = "kuracode.sync_status.v1";
const SNIPPETS_STORAGE_KEY = "kuracode.snippets.v1";

export async function getSyncStatus(): Promise<SyncStatusRecord> {
  try {
    if (typeof chrome !== "undefined" && chrome.storage?.local) {
      const data = (await chrome.storage.local.get(SYNC_STATUS_KEY)) as Record<string, unknown>;
      const record = data[SYNC_STATUS_KEY] as SyncStatusRecord | undefined;
      if (record) return record;
    }
  } catch {
    // ignore
  }
  return {
    state: "local_only",
    lastSyncedAt: null,
    syncedSnippetCount: 0,
    syncedWorkspaceCount: 1,
    errorMessage: null,
  };
}

export async function saveSyncStatus(status: SyncStatusRecord): Promise<void> {
  try {
    if (typeof chrome !== "undefined" && chrome.storage?.local) {
      await chrome.storage.local.set({ [SYNC_STATUS_KEY]: status });
    }
  } catch {
    // ignore
  }
}

function getSyncApiHost(): string {
  const lastBase = getLastSuccessfulApiBase();
  if (lastBase) return lastBase.replace(/\/$/, "");
  const urls = getAppUrls();
  return (urls.apiBaseUrl || "").replace(/\/$/, "");
}

/**
 * Executes a full bidirectional sync:
 * 1. Validates authentication session.
 * 2. Pushes local snippets and workspaces to cloud (/api/sync/push).
 * 3. Pulls cloud state and merges workspaces + snippets locally (/api/sync/pull).
 * 4. Normalizes personal workspace IDs and persists changes.
 */
export async function executeBidirectionalSync(): Promise<{
  success: boolean;
  syncedCount: number;
  syncedWorkspaces?: number;
  error?: string;
}> {
  const session = await getAuthSession();
  if (!session || !session.accessToken || !session.user?.id) {
    await saveSyncStatus({
      state: "local_only",
      lastSyncedAt: null,
      syncedSnippetCount: 0,
      errorMessage: null,
    });
    return { success: false, syncedCount: 0, error: "Not signed in" };
  }

  const userId = session.user.id;
  const personalWsId = getPersonalWorkspaceId(userId);
  const host = getSyncApiHost();

  await saveSyncStatus({
    state: "syncing",
    lastSyncedAt: Date.now(),
    syncedSnippetCount: 0,
    personalWorkspaceId: personalWsId,
  });

  try {
    // 1. Get current local snippets and workspaces
    const localSnippets = await listAllSnippets();
    const localWorkspaces = await listStoredWorkspaces();

    // Map any unassigned or null workspace to personal workspace ID
    const normalizedLocalSnippets = localSnippets.map((s) => ({
      ...s,
      workspaceId: s.workspaceId || personalWsId,
    }));

    // 2. Push local state (both snippets and workspaces) to server
    const pushPayload = {
      snippets: normalizedLocalSnippets,
      workspaces: localWorkspaces.map((w) => ({
        id: w.id === "ws-personal" ? personalWsId : w.id,
        name: w.name,
        ownerId: w.ownerId || userId,
        isPersonal: Boolean(w.isPersonal || w.id === personalWsId || w.id === "ws-personal"),
        deletedAt: w.deletedAt || null,
        createdAt: w.createdAt || Date.now(),
      })),
    };

    const pushRes = await fetch(`${host}/api/sync/push`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.accessToken}`,
        "X-KuraCode-Version": EXTENSION_VERSION,
      },
      body: JSON.stringify(pushPayload),
    });

    if (pushRes.ok) {
      setLastSuccessfulApiBase(host);
    }

    // 3. Pull remote state from server
    const pullRes = await fetch(`${host}/api/sync/pull`, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${session.accessToken}`,
        "X-KuraCode-Version": EXTENSION_VERSION,
      },
    });

    if (!pullRes.ok) {
      throw new Error(`Sync pull failed with HTTP ${pullRes.status}`);
    }

    setLastSuccessfulApiBase(host);
    const pullData = await pullRes.json();
    const remoteSnippets: any[] = Array.isArray(pullData.snippets) ? pullData.snippets : [];
    const remoteWorkspaces: any[] = Array.isArray(pullData.workspaces) ? pullData.workspaces : [];

    // 4. Merge Workspaces
    const wsMap = new Map<string, Workspace>();
    for (const w of localWorkspaces) {
      const canonicalId = w.id === "ws-personal" ? personalWsId : w.id;
      wsMap.set(canonicalId, { ...w, id: canonicalId });
    }

    // Ensure deterministic Personal workspace exists
    if (!wsMap.has(personalWsId)) {
      wsMap.set(personalWsId, {
        id: personalWsId,
        name: "Personal Space",
        slug: "personal",
        icon: "📁",
        ownerId: userId,
        createdAt: Date.now(),
        isPersonal: true,
        deletedAt: null,
        members: [{ userId, email: session.user.email || "", name: session.user.name || "", role: "owner", joinedAt: Date.now() }],
        settings: { stripUrlsByDefault: false, allowMemberInvites: false, retentionDays: 365 },
      });
    }

    for (const rw of remoteWorkspaces) {
      if (!rw || !rw.id) continue;
      const existing = wsMap.get(rw.id);
      if (!existing) {
        wsMap.set(rw.id, {
          id: rw.id,
          name: rw.name || "Untitled Workspace",
          slug: (rw.name || "workspace").toLowerCase().replace(/[^a-z0-9]+/g, "-"),
          icon: "📁",
          ownerId: rw.ownerId || userId,
          createdAt: rw.createdAt || Date.now(),
          isPersonal: Boolean(rw.isPersonal || rw.id === personalWsId),
          deletedAt: rw.deletedAt || null,
          members: [{ userId: rw.ownerId || userId, email: "", name: "", role: "owner", joinedAt: Date.now() }],
          settings: { stripUrlsByDefault: false, allowMemberInvites: true, retentionDays: 365 },
        });
      } else {
        existing.name = rw.name || existing.name;
        existing.deletedAt = rw.deletedAt || null;
      }
    }

    const mergedWorkspaces = Array.from(wsMap.values());
    await saveAllStoredWorkspaces(mergedWorkspaces);

    // 5. Merge remote snippets with local store (newer updatedAt wins)
    const localMap = new Map<string, Snippet>();
    for (const s of normalizedLocalSnippets) {
      localMap.set(s.id, s);
    }

    for (const r of remoteSnippets) {
      const existing = localMap.get(r.id);
      if (!existing || (r.updatedAt || 0) >= existing.updatedAt) {
        // Convert server format to Snippet format
        const converted: Snippet = {
          id: r.id,
          title: r.title || "Untitled",
          code: r.code || "",
          raw: r.raw || r.code || "",
          language: r.language || "plaintext",
          origin: r.origin || "paste",
          contentHash: r.contentHash || "",
          tags: Array.isArray(r.tags) ? r.tags : [],
          workspaceId: r.workspaceId || personalWsId,
          favorite: Boolean(r.favorite || r.pinned),
          pinned: Boolean(r.pinned),
          localOnly: false,
          deletedAt: r.deletedAt || null,
          status: "approved",
          context: {
            domain: r.domain || "cloud",
            capturedAt: r.createdAt || Date.now(),
            origin: "paste",
            sourceUrl: r.sourceUrl || "",
            pageTitle: r.pageTitle || "",
          },
          createdAt: r.createdAt || Date.now(),
          updatedAt: r.updatedAt || Date.now(),
        };
        localMap.set(r.id, converted);
      }
    }

    const mergedSnippets = Array.from(localMap.values());
    // Persist merged snippets to chrome.storage.local
    if (typeof chrome !== "undefined" && chrome.storage?.local) {
      await chrome.storage.local.set({ [SNIPPETS_STORAGE_KEY]: mergedSnippets });
    }

    const activeCount = mergedSnippets.filter((s) => !s.deletedAt).length;

    await saveSyncStatus({
      state: "synced",
      lastSyncedAt: Date.now(),
      syncedSnippetCount: activeCount,
      syncedWorkspaceCount: mergedWorkspaces.filter((w) => !w.deletedAt).length,
      personalWorkspaceId: personalWsId,
      errorMessage: null,
    });

    return {
      success: true,
      syncedCount: activeCount,
      syncedWorkspaces: mergedWorkspaces.filter((w) => !w.deletedAt).length,
    };
  } catch (err: any) {
    await saveSyncStatus({
      state: "error",
      lastSyncedAt: null,
      syncedSnippetCount: 0,
      personalWorkspaceId: personalWsId,
      errorMessage: err.message || "Failed to synchronize snippets",
    });
    return { success: false, syncedCount: 0, error: err.message };
  }
}
