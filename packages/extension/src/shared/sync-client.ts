/**
 * Cloud sync for the extension (protocol v2, see packages/api/src/sync.ts).
 *
 *  push: only records changed since the last successful push, never `localOnly`
 *        snippets (secrets), plus tombstones for permanently deleted ids.
 *  pull: incremental by server cursor; full pull once per service-worker lifetime.
 *  merge: newer `updatedAt` wins, applied to a fresh read of local storage under
 *        the snippet lock, so captures made during the network round-trip survive.
 *  auth: refreshes the 1-hour access token before it expires and once on 401.
 */
import { getAppUrls } from "@kuracode/config/urls";
import { getPersonalWorkspaceId } from "@kuracode/config/hash";
import { EXTENSION_VERSION } from "./version";
import {
  clearAuthSession,
  getAuthSession,
  getLastSuccessfulApiBase,
  refreshAuthSession,
  saveAuthSession,
  type AuthSession,
} from "./auth";
import {
  PURGED_KEY,
  SNIPPETS_KEY,
  WORKSPACES_KEY,
  listAllSnippets,
  listPurgeTombstones,
  listStoredWorkspaces,
  withSnippetLock,
} from "./storage";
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

export interface ClientSyncDiagnostics {
  extensionVersion: string;
  state: string;
  lastSyncedAt: number | null;
  activeSnippetCount: number;
  localOnlySnippetCount: number;
  pendingDeletes: number;
  activeWorkspaceCount: number;
  apiBase: string;
  authenticated: boolean;
  cursor: number;
  lastError: string | null;
  serverDiagnostics?: unknown;
}

interface SyncCursorState {
  userId: string;
  cursor: number;
  lastPushedAt: number;
}

const SYNC_STATUS_KEY = "kuracode.sync_status.v1";
const SYNC_STATE_KEY = "kuracode.sync_state.v2";
const PUSH_CHUNK = 400;
const REFRESH_MARGIN_MS = 2 * 60_000;
const LEGACY_PERSONAL_IDS = new Set(["ws_personal", "ws-personal"]);

const hasStorage = () => typeof chrome !== "undefined" && !!chrome.storage?.local;

async function readKey<T>(key: string): Promise<T | undefined> {
  if (!hasStorage()) return undefined;
  const data = (await chrome.storage.local.get(key)) as Record<string, unknown>;
  return data[key] as T | undefined;
}

export async function getSyncStatus(): Promise<SyncStatusRecord> {
  return (
    (await readKey<SyncStatusRecord>(SYNC_STATUS_KEY)) ?? {
      state: "local_only",
      lastSyncedAt: null,
      syncedSnippetCount: 0,
      syncedWorkspaceCount: 1,
      errorMessage: null,
    }
  );
}

export async function saveSyncStatus(status: SyncStatusRecord): Promise<void> {
  if (hasStorage()) await chrome.storage.local.set({ [SYNC_STATUS_KEY]: status });
}

function apiHost(): string {
  return (getLastSuccessfulApiBase() || getAppUrls().apiBaseUrl || "").replace(/\/$/, "");
}

class SessionExpiredError extends Error {}

/** Returns a session whose access token is valid for at least REFRESH_MARGIN_MS, refreshing if needed. */
async function freshSession(session: AuthSession, force = false): Promise<AuthSession> {
  if (!force && session.expiresAt - Date.now() > REFRESH_MARGIN_MS) return session;
  const r = await refreshAuthSession(session.refreshToken);
  if (!r.ok || !r.accessToken || !r.refreshToken) {
    // 401 means the refresh token is dead (expired/revoked). Network errors are retried next cycle.
    if (r.error === "HTTP 401") throw new SessionExpiredError("Your session expired. Sign in again to resume sync.");
    throw new Error(r.error || "Could not refresh session");
  }
  const next = { ...session, accessToken: r.accessToken, refreshToken: r.refreshToken, expiresAt: r.expiresAt ?? Date.now() + 3_600_000 };
  await saveAuthSession(next);
  return next;
}

async function api(session: { current: AuthSession }, path: string, init: RequestInit = {}): Promise<any> {
  const send = () =>
    fetch(`${apiHost()}${path}`, {
      ...init,
      headers: {
        ...(init.body ? { "Content-Type": "application/json" } : {}),
        Authorization: `Bearer ${session.current.accessToken}`,
        "X-KuraCode-Version": EXTENSION_VERSION,
      },
    });
  let res = await send();
  if (res.status === 401) {
    session.current = await freshSession(session.current, true);
    res = await send();
    if (res.status === 401) throw new SessionExpiredError("Your session expired. Sign in again to resume sync.");
  }
  if (!res.ok) throw new Error(`${path} failed (HTTP ${res.status})`);
  return res.json();
}

function toWire(s: Snippet, personalWsId: string) {
  return {
    id: s.id,
    workspaceId: !s.workspaceId || LEGACY_PERSONAL_IDS.has(s.workspaceId) ? personalWsId : s.workspaceId,
    title: s.title,
    code: s.code,
    raw: s.raw,
    language: s.language,
    tags: s.tags ?? [],
    pinned: Boolean(s.pinned),
    origin: s.origin,
    contentHash: s.contentHash,
    domain: s.context?.domain ?? "",
    sourceUrl: s.context?.sourceUrl ?? "",
    pageTitle: s.context?.pageTitle ?? "",
    deletedAt: s.deletedAt ?? null,
    createdAt: s.createdAt,
    updatedAt: s.updatedAt,
  };
}

function fromWire(r: any, local: Snippet | undefined): Snippet {
  return {
    ...local,
    id: r.id,
    workspaceId: r.workspaceId,
    title: r.title,
    code: r.code,
    raw: r.raw || r.code,
    language: r.language,
    tags: Array.isArray(r.tags) ? r.tags : [],
    pinned: Boolean(r.pinned),
    favorite: local?.favorite ?? false,
    origin: r.origin,
    contentHash: r.contentHash,
    deletedAt: r.deletedAt ?? null,
    localOnly: false,
    status: local?.status ?? "approved",
    context: {
      ...local?.context,
      domain: r.domain ?? "",
      sourceUrl: r.sourceUrl ?? "",
      pageTitle: r.pageTitle ?? "",
      capturedAt: local?.context?.capturedAt ?? r.createdAt,
      origin: r.origin,
    },
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
  } as Snippet;
}

function workspaceFromWire(r: any, local: Workspace | undefined, userId: string): Workspace {
  return {
    slug: (r.name || "workspace").toLowerCase().replace(/[^a-z0-9]+/g, "-"),
    icon: "📁",
    members: [{ userId, email: "", name: "", role: "owner", joinedAt: r.createdAt }],
    settings: { stripUrlsByDefault: false, allowMemberInvites: false, retentionDays: 30 },
    ...local,
    id: r.id,
    name: r.isPersonal ? "Personal Space" : r.name,
    ownerId: r.ownerId,
    isPersonal: Boolean(r.isPersonal),
    deletedAt: r.deletedAt ?? null,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
  };
}

let fullPullDone = false;
let inFlight: Promise<SyncResult> | null = null;
let rerunRequested = false;

type SyncResult = { success: boolean; syncedCount: number; syncedWorkspaces?: number; error?: string };

/**
 * Runs one push+pull cycle. Concurrent callers share the running cycle and
 * trigger exactly one follow-up, so bursts of local edits coalesce.
 */
export function executeBidirectionalSync(): Promise<SyncResult> {
  if (inFlight) {
    rerunRequested = true;
    return inFlight;
  }
  inFlight = runSync().finally(() => {
    inFlight = null;
    if (rerunRequested) {
      rerunRequested = false;
      void executeBidirectionalSync();
    }
  });
  return inFlight;
}

async function runSync(): Promise<SyncResult> {
  const stored = await getAuthSession();
  if (!stored?.accessToken || !stored.user?.id) {
    await saveSyncStatus({ state: "local_only", lastSyncedAt: null, syncedSnippetCount: 0, errorMessage: null });
    return { success: false, syncedCount: 0, error: "Not signed in" };
  }

  const userId = stored.user.id;
  const personalWsId = getPersonalWorkspaceId(userId);
  const previous = await getSyncStatus();
  await saveSyncStatus({ ...previous, state: "syncing", personalWorkspaceId: personalWsId });

  try {
    const session = { current: await freshSession(stored) };
    let state = (await readKey<SyncCursorState>(SYNC_STATE_KEY)) ?? { userId, cursor: 0, lastPushedAt: 0 };
    if (state.userId !== userId) state = { userId, cursor: 0, lastPushedAt: 0 }; // different account: start over
    if (!fullPullDone) state = { ...state, cursor: 0 };

    // ---- push -------------------------------------------------------------
    const pushStartedAt = Date.now();
    const [localSnippets, localWorkspaces, tombstones] = await Promise.all([
      listAllSnippets(),
      listStoredWorkspaces(),
      listPurgeTombstones(),
    ]);
    const changedSnippets = localSnippets
      .filter((s) => !s.localOnly && s.updatedAt >= state.lastPushedAt)
      .map((s) => toWire(s, personalWsId));
    const purges = tombstones.map((t) => ({ id: t.id, purged: true, updatedAt: t.purgedAt }));
    const changedWorkspaces = localWorkspaces
      .filter((w) => !w.isPersonal && !LEGACY_PERSONAL_IDS.has(w.id) && w.id !== personalWsId)
      .filter((w) => (w.updatedAt ?? w.createdAt ?? 0) >= state.lastPushedAt)
      .map((w) => ({ id: w.id, name: w.name, deletedAt: w.deletedAt ?? null, createdAt: w.createdAt, updatedAt: w.updatedAt ?? w.createdAt }));

    const records = [...changedSnippets, ...purges];
    // Workspaces go in the first request so snippets can be filed into them.
    for (let i = 0; i < Math.max(records.length, changedWorkspaces.length ? 1 : 0); i += PUSH_CHUNK) {
      await api(session, "/api/sync/push", {
        method: "POST",
        body: JSON.stringify({ workspaces: i === 0 ? changedWorkspaces : [], snippets: records.slice(i, i + PUSH_CHUNK) }),
      });
    }

    // ---- pull -------------------------------------------------------------
    const remoteSnippets: any[] = [];
    const remoteWorkspaces: any[] = [];
    let cursor = state.cursor;
    for (let page = 0; page < 200; page++) {
      const data = await api(session, `/api/sync/pull?cursor=${cursor}`);
      remoteSnippets.push(...(data.snippets ?? []));
      remoteWorkspaces.push(...(data.workspaces ?? []));
      cursor = data.cursor ?? cursor;
      if (!data.hasMore) break;
    }

    // ---- merge (fresh read, under the lock) ----------------------------------
    const pushedTombstones = new Set(purges.map((p) => p.id));
    const { activeCount, workspaceCount } = await withSnippetLock(async () => {
      const current = await listAllSnippets();
      const byId = new Map(current.map((s) => [s.id, s]));
      let changed = false;
      for (const r of remoteSnippets) {
        const local = byId.get(r.id);
        if (r.purged) {
          if (local) {
            byId.delete(r.id);
            changed = true;
          }
          continue;
        }
        if (local && local.updatedAt >= r.updatedAt) continue;
        byId.set(r.id, fromWire(r, local));
        changed = true;
      }

      const wsById = new Map((await listStoredWorkspaces()).map((w) => [w.id, w]));
      let wsChanged = false;
      for (const r of remoteWorkspaces) {
        const local = wsById.get(r.id);
        if (local && (local.updatedAt ?? 0) >= r.updatedAt && !r.isPersonal) continue;
        wsById.set(r.id, workspaceFromWire(r, local, userId));
        wsChanged = true;
      }

      const remainingTombstones = (await listPurgeTombstones()).filter((t) => !pushedTombstones.has(t.id));
      const writes: Record<string, unknown> = {};
      if (changed) writes[SNIPPETS_KEY] = [...byId.values()];
      if (wsChanged) writes[WORKSPACES_KEY] = [...wsById.values()];
      if (pushedTombstones.size) writes[PURGED_KEY] = remainingTombstones;
      writes[SYNC_STATE_KEY] = { userId, cursor, lastPushedAt: pushStartedAt } satisfies SyncCursorState;
      await chrome.storage.local.set(writes);

      return {
        activeCount: [...byId.values()].filter((s) => !s.deletedAt).length,
        workspaceCount: [...wsById.values()].filter((w) => !w.deletedAt).length,
      };
    });
    fullPullDone = true;

    await saveSyncStatus({
      state: "synced",
      lastSyncedAt: Date.now(),
      syncedSnippetCount: activeCount,
      syncedWorkspaceCount: workspaceCount,
      personalWorkspaceId: personalWsId,
      errorMessage: null,
    });
    return { success: true, syncedCount: activeCount, syncedWorkspaces: workspaceCount };
  } catch (err: any) {
    const expired = err instanceof SessionExpiredError;
    if (expired) await clearAuthSession();
    const offline = !expired && (err instanceof TypeError || (typeof navigator !== "undefined" && navigator.onLine === false));
    await saveSyncStatus({
      ...previous,
      state: expired ? "local_only" : offline ? "offline" : "error",
      personalWorkspaceId: personalWsId,
      errorMessage: offline ? "Offline. Changes are saved locally and will sync when you reconnect." : err.message || "Sync failed",
    });
    return { success: false, syncedCount: 0, error: err.message };
  }
}

/** Diagnostics for the Options page. Content-free: never includes code, titles, or tokens. */
export async function getSyncDiagnostics(): Promise<ClientSyncDiagnostics> {
  const [status, session, snippets, workspaces, tombstones, state] = await Promise.all([
    getSyncStatus(),
    getAuthSession(),
    listAllSnippets(),
    listStoredWorkspaces(),
    listPurgeTombstones(),
    readKey<SyncCursorState>(SYNC_STATE_KEY),
  ]);

  let serverDiagnostics: unknown = null;
  if (session?.accessToken) {
    try {
      serverDiagnostics = await api({ current: session }, "/api/sync/diagnostics");
    } catch (err: any) {
      serverDiagnostics = { error: err.message };
    }
  }

  return {
    extensionVersion: EXTENSION_VERSION,
    state: status.state,
    lastSyncedAt: status.lastSyncedAt,
    activeSnippetCount: snippets.filter((s) => !s.deletedAt).length,
    localOnlySnippetCount: snippets.filter((s) => s.localOnly).length,
    pendingDeletes: tombstones.length,
    activeWorkspaceCount: workspaces.filter((w) => !w.deletedAt).length,
    apiBase: apiHost(),
    authenticated: Boolean(session?.accessToken),
    cursor: state?.cursor ?? 0,
    lastError: status.errorMessage || null,
    serverDiagnostics,
  };
}

export async function copySyncDiagnostics(): Promise<string> {
  const json = JSON.stringify(await getSyncDiagnostics(), null, 2);
  try {
    await navigator.clipboard?.writeText(json);
  } catch {
    // Clipboard may be unavailable; the caller still gets the JSON.
  }
  return json;
}
