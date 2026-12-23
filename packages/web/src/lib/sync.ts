/**
 * Web client for the v2 sync protocol (see packages/api/src/sync.ts):
 * push what changed since the last successful push plus permanent-delete
 * tombstones, then pull incrementally by cursor. Merging is pure so the UI can
 * apply it to its latest state (no lost updates from edits made mid-sync).
 */
import { LOCAL_PERSONAL_ID, type PurgeTombstone, type Snippet, type SyncState, type Workspace } from './library';

export class SyncAuthError extends Error {}

export interface SyncResult {
  remoteSnippets: any[];
  remoteWorkspaces: any[];
  state: SyncState;
  pushedTombstoneIds: string[];
}

const PUSH_CHUNK = 400;

async function call(apiBase: string, token: string, path: string, init: RequestInit = {}) {
  const res = await fetch(`${apiBase}${path}`, {
    ...init,
    headers: { ...(init.body ? { 'Content-Type': 'application/json' } : {}), Authorization: `Bearer ${token}` },
  });
  if (res.status === 401) throw new SyncAuthError('Your session expired. Sign in again to keep syncing.');
  if (!res.ok) throw new Error(`Sync failed (HTTP ${res.status})`);
  return res.json();
}

export async function runSync(opts: {
  apiBase: string;
  token: string;
  userId: string;
  personalWsId: string;
  snippets: Snippet[];
  workspaces: Workspace[];
  tombstones: PurgeTombstone[];
  state: SyncState | null;
  full: boolean;
}): Promise<SyncResult> {
  const { apiBase, token, userId, personalWsId } = opts;
  const prev = opts.state?.userId === userId ? opts.state : { userId, cursor: 0, lastPushedAt: 0 };
  const pushStartedAt = Date.now();
  const toWs = (id: string) => (id === LOCAL_PERSONAL_ID ? personalWsId : id);

  const workspaces = opts.workspaces
    .filter((w) => !w.isPersonal && w.updatedAt >= prev.lastPushedAt)
    .map((w) => ({ id: w.id, name: w.name, createdAt: w.createdAt, updatedAt: w.updatedAt, deletedAt: w.deletedAt }));
  const records = [
    ...opts.snippets
      .filter((s) => s.updatedAt >= prev.lastPushedAt)
      .map((s) => ({ ...s, workspaceId: toWs(s.workspaceId) })),
    ...opts.tombstones.map((t) => ({ id: t.id, purged: true, updatedAt: t.purgedAt })),
  ];
  for (let i = 0; i < Math.max(records.length, workspaces.length ? 1 : 0); i += PUSH_CHUNK) {
    await call(apiBase, token, '/api/sync/push', {
      method: 'POST',
      body: JSON.stringify({ workspaces: i === 0 ? workspaces : [], snippets: records.slice(i, i + PUSH_CHUNK) }),
    });
  }

  const remoteSnippets: any[] = [];
  const remoteWorkspaces: any[] = [];
  let cursor = opts.full ? 0 : prev.cursor;
  for (let page = 0; page < 200; page++) {
    const data = await call(apiBase, token, `/api/sync/pull?cursor=${cursor}`);
    remoteSnippets.push(...(data.snippets ?? []));
    remoteWorkspaces.push(...(data.workspaces ?? []));
    cursor = data.cursor ?? cursor;
    if (!data.hasMore) break;
  }

  return {
    remoteSnippets,
    remoteWorkspaces,
    state: { userId, cursor, lastPushedAt: pushStartedAt },
    pushedTombstoneIds: opts.tombstones.map((t) => t.id),
  };
}

/** Applies remote snippets (newer clock wins, purged = removed). Returns null when nothing changed. */
export function mergeSnippets(local: Snippet[], remote: any[], personalWsId: string): Snippet[] | null {
  if (remote.length === 0) return null;
  const byId = new Map(local.map((s) => [s.id, s]));
  let changed = false;
  for (const r of remote) {
    const cur = byId.get(r.id);
    if (r.purged) {
      changed = byId.delete(r.id) || changed;
      continue;
    }
    if (cur && cur.updatedAt >= r.updatedAt) continue;
    byId.set(r.id, {
      id: r.id,
      title: r.title,
      language: r.language,
      code: r.code,
      tags: Array.isArray(r.tags) ? r.tags : [],
      domain: r.domain ?? '',
      sourceUrl: r.sourceUrl || undefined,
      pageTitle: r.pageTitle || undefined,
      origin: r.origin,
      workspaceId: r.workspaceId || personalWsId,
      pinned: Boolean(r.pinned),
      createdAt: r.createdAt,
      updatedAt: r.updatedAt,
      deletedAt: r.deletedAt ?? null,
    });
    changed = true;
  }
  return changed ? [...byId.values()] : null;
}

/** Applies remote workspaces and adopts the account's personal workspace id. Returns null when nothing changed. */
export function mergeWorkspaces(local: Workspace[], remote: any[], personalWsId: string, userId: string): Workspace[] | null {
  let changed = false;
  const byId = new Map<string, Workspace>();
  for (const w of local) {
    if (w.isPersonal && w.id !== personalWsId) {
      changed = true;
      byId.set(personalWsId, { ...w, id: personalWsId, ownerId: userId });
    } else {
      byId.set(w.id, w);
    }
  }
  if (!byId.has(personalWsId)) {
    byId.set(personalWsId, { id: personalWsId, name: 'Personal Space', isPersonal: true, ownerId: userId, createdAt: 0, updatedAt: 0, deletedAt: null });
    changed = true;
  }
  for (const r of remote) {
    const cur = byId.get(r.id);
    if (r.isPersonal || (cur && cur.updatedAt >= r.updatedAt)) continue;
    byId.set(r.id, { id: r.id, name: r.name, isPersonal: false, ownerId: r.ownerId, createdAt: r.createdAt, updatedAt: r.updatedAt, deletedAt: r.deletedAt ?? null });
    changed = true;
  }
  return changed ? [...byId.values()] : null;
}
