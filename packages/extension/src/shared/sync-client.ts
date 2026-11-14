/**
 * Remote Sync Client for KuraCode Extension (TASK FIX-SESSION-SYNC-001)
 * Bidirectional synchronization with the KuraCode Cloud API (/api/sync/pull and /api/sync/push).
 * Enforces the deterministic Personal Workspace ID invariant and handles offline/online transitions.
 */
import { getAppUrls } from "@kuracode/config/urls";
import { getPersonalWorkspaceId } from "@kuracode/config/hash";
import { EXTENSION_VERSION } from "./version";
import { getAuthSession, getLastSuccessfulApiBase, setLastSuccessfulApiBase } from "./auth";
import { listAllSnippets } from "./storage";
import type { Snippet } from "./types";

export interface SyncStatusRecord {
  state: "synced" | "syncing" | "offline" | "error" | "local_only";
  lastSyncedAt: number | null;
  syncedSnippetCount: number;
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
 * 2. Pushes local snippets to cloud (/api/sync/push).
 * 3. Pulls cloud snippets and merges locally (/api/sync/pull).
 * 4. Normalizes personal workspace IDs.
 */
export async function executeBidirectionalSync(): Promise<{
  success: boolean;
  syncedCount: number;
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
    // 1. Get current local snippets
    const localSnippets = await listAllSnippets();

    // Map any unassigned or null workspace to personal workspace ID
    const normalizedLocal = localSnippets.map((s) => ({
      ...s,
      workspaceId: s.workspaceId || personalWsId,
    }));

    // 2. Push local snippets to server
    if (normalizedLocal.length > 0) {
      const pushRes = await fetch(`${host}/api/sync/push`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.accessToken}`,
          "X-KuraCode-Version": EXTENSION_VERSION,
        },
        body: JSON.stringify({
          snippets: normalizedLocal,
        }),
      });

      if (pushRes.ok) {
        setLastSuccessfulApiBase(host);
      }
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

    // 4. Merge remote snippets with local store (newer updatedAt wins)
    const localMap = new Map<string, Snippet>();
    for (const s of normalizedLocal) {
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

    const merged = Array.from(localMap.values());
    // Persist merged snippets to chrome.storage.local
    if (typeof chrome !== "undefined" && chrome.storage?.local) {
      await chrome.storage.local.set({ [SNIPPETS_STORAGE_KEY]: merged });
    }

    const activeCount = merged.filter((s) => !s.deletedAt).length;

    await saveSyncStatus({
      state: "synced",
      lastSyncedAt: Date.now(),
      syncedSnippetCount: activeCount,
      personalWorkspaceId: personalWsId,
      errorMessage: null,
    });

    return { success: true, syncedCount: activeCount };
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
