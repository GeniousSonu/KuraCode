/**
 * Local storage layer (PRIV-1/PRIV-2, WS-1..WS-3):
 * Local-first by default, uses chrome.storage.local via namespaced keys.
 * Supports workspace partitioning (null = Personal Space) and active workspace persistence.
 *
 * Every mutation of the snippet list runs under one lock so two writers (popup,
 * side panel, service-worker sync, inline capture) can't read the same array and
 * drop each other's changes.
 */
import type { Snippet, SnippetOrigin } from './types';
import type { Workspace, WorkspaceInvite } from './workspaces';
import { computeContentHash } from './hash';
import { containsSecrets } from './secret-scanner';
import { getPersonalWorkspaceId } from '@kuracode/config/hash';
import { getAuthSession } from './auth';

export const SNIPPETS_KEY = 'kuracode.snippets.v1';
export const WORKSPACES_KEY = 'kuracode.workspaces.v1';
/** Ids permanently deleted locally that the server has not acknowledged yet. */
export const PURGED_KEY = 'kuracode.purged.v1';
const KEY = SNIPPETS_KEY;
const ACTIVE_WS_KEY = 'kuracode.active_workspace.v1';
const INVITES_KEY = 'kuracode.invites.v1';
const MAX_SNIPPETS = 50_000;
const MAX_TOMBSTONES = 5_000;
const LEGACY_PERSONAL_IDS = new Set(['ws_personal', 'ws-personal']);

export interface PurgeTombstone {
  id: string;
  purgedAt: number;
}

const hasStorage = () => typeof chrome !== 'undefined' && !!chrome.storage?.local;

let localChain: Promise<unknown> = Promise.resolve();
/**
 * Serialises read-modify-write cycles on the snippet list. Web Locks coordinate
 * extension pages and the service worker (same origin).
 * ponytail: content scripts run in the host page's origin, so their saves only
 * serialise within the tab; route them through the service worker if that ever bites.
 */
export function withSnippetLock<T>(fn: () => Promise<T>): Promise<T> {
  const extOrigin = typeof location !== 'undefined' && /^(chrome|moz|safari-web)-extension:$|^extension:$/.test(location.protocol);
  if (extOrigin && typeof navigator !== 'undefined' && navigator.locks?.request) {
    return navigator.locks.request('kuracode.snippets', fn) as Promise<T>;
  }
  const run = localChain.then(fn, fn);
  localChain = run.catch(() => undefined);
  return run;
}

async function readSnippets(): Promise<Snippet[]> {
  if (!hasStorage()) return [];
  const data = (await chrome.storage.local.get(KEY)) as Record<string, unknown>;
  const raw = data[KEY];
  return Array.isArray(raw) ? (raw as Snippet[]) : [];
}

async function personalWorkspaceId(): Promise<string | null> {
  const session = await getAuthSession();
  return session?.user?.id ? getPersonalWorkspaceId(session.user.id) : null;
}

/** True when `s` belongs to `targetId` (null = Personal Space, including its legacy/synced aliases). */
export function inWorkspace(s: Pick<Snippet, 'workspaceId'>, targetId: string | null | undefined, personalWsId: string | null): boolean {
  if (targetId === undefined) return true;
  const ws = s.workspaceId ?? null;
  if (targetId === null || LEGACY_PERSONAL_IDS.has(targetId) || targetId === personalWsId) {
    return ws === null || LEGACY_PERSONAL_IDS.has(ws) || ws === personalWsId;
  }
  return ws === targetId;
}

export async function listPurgeTombstones(): Promise<PurgeTombstone[]> {
  if (!hasStorage()) return [];
  const data = (await chrome.storage.local.get(PURGED_KEY)) as Record<string, unknown>;
  return Array.isArray(data[PURGED_KEY]) ? (data[PURGED_KEY] as PurgeTombstone[]) : [];
}

/** Removes snippets matching `predicate`, leaving tombstones so the delete syncs. Caller holds the lock. */
async function purgeWhere(predicate: (s: Snippet) => boolean): Promise<number> {
  const all = await readSnippets();
  const removed = all.filter(predicate);
  if (removed.length === 0) return 0;
  const now = Date.now();
  const tombstones = [...(await listPurgeTombstones()), ...removed.map((s) => ({ id: s.id, purgedAt: now }))].slice(-MAX_TOMBSTONES);
  await chrome.storage.local.set({ [KEY]: all.filter((s) => !predicate(s)), [PURGED_KEY]: tombstones });
  return removed.length;
}

// ---------------------------------------------------------------------------
// Workspaces & invites
// ---------------------------------------------------------------------------

export async function listStoredWorkspaces(): Promise<Workspace[]> {
  if (!hasStorage()) return [];
  const data = (await chrome.storage.local.get(WORKSPACES_KEY)) as Record<string, unknown>;
  const raw = data[WORKSPACES_KEY] as Workspace[] | undefined;
  return Array.isArray(raw) ? raw : [];
}

export async function saveStoredWorkspace(workspace: Workspace): Promise<void> {
  const all = await listStoredWorkspaces();
  const next = { ...workspace, updatedAt: Date.now() };
  const idx = all.findIndex((w) => w.id === workspace.id);
  if (idx >= 0) all[idx] = next;
  else all.push(next);
  await chrome.storage.local.set({ [WORKSPACES_KEY]: all });
}

/** Saves the whole list, stamping `updatedAt` on workspaces whose user-visible fields changed (so the edit syncs). */
export async function saveAllStoredWorkspaces(workspaces: Workspace[]): Promise<void> {
  if (!hasStorage()) return;
  const before = new Map((await listStoredWorkspaces()).map((w) => [w.id, w]));
  const now = Date.now();
  const stamped = workspaces.map((w) => {
    const prev = before.get(w.id);
    const changed = !prev || prev.name !== w.name || (prev.deletedAt ?? null) !== (w.deletedAt ?? null);
    return changed ? { ...w, updatedAt: now } : w;
  });
  await chrome.storage.local.set({ [WORKSPACES_KEY]: stamped });
}

export async function listStoredInvites(): Promise<WorkspaceInvite[]> {
  if (!hasStorage()) return [];
  const data = (await chrome.storage.local.get(INVITES_KEY)) as Record<string, unknown>;
  const raw = data[INVITES_KEY] as WorkspaceInvite[] | undefined;
  return Array.isArray(raw) ? raw : [];
}

export async function saveStoredInvite(invite: WorkspaceInvite): Promise<void> {
  const all = await listStoredInvites();
  const idx = all.findIndex((i) => i.id === invite.id);
  if (idx >= 0) all[idx] = invite;
  else all.push(invite);
  await chrome.storage.local.set({ [INVITES_KEY]: all });
}

export async function getActiveWorkspace(): Promise<string | null> {
  if (!hasStorage()) return null;
  const data = (await chrome.storage.local.get(ACTIVE_WS_KEY)) as Record<string, unknown>;
  const val = data[ACTIVE_WS_KEY];
  return typeof val === 'string' ? val : null;
}

export async function setActiveWorkspace(id: string | null): Promise<void> {
  if (!hasStorage()) return;
  await chrome.storage.local.set({ [ACTIVE_WS_KEY]: id });
}

// ---------------------------------------------------------------------------
// Snippets
// ---------------------------------------------------------------------------

export async function listAllSnippets(): Promise<Snippet[]> {
  return [...(await readSnippets())].sort((a, b) => {
    // Pinned snippets first, then recent
    if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
    return b.updatedAt - a.updatedAt;
  });
}

export async function listSnippets(workspaceId?: string | null, includeTrash: boolean = false): Promise<Snippet[]> {
  const [all, personalWsId] = await Promise.all([listAllSnippets(), personalWorkspaceId()]);
  return all.filter((s) => (includeTrash || !s.deletedAt) && inWorkspace(s, workspaceId, personalWsId));
}

export async function listTrash(workspaceId?: string | null): Promise<Snippet[]> {
  const [all, personalWsId] = await Promise.all([listAllSnippets(), personalWorkspaceId()]);
  return all.filter((s) => s.deletedAt && inWorkspace(s, workspaceId, personalWsId));
}

export async function moveToTrash(id: string): Promise<Snippet | undefined> {
  return updateSnippet(id, { deletedAt: Date.now() });
}

export async function restoreFromTrash(id: string): Promise<Snippet | undefined> {
  return updateSnippet(id, { deletedAt: null });
}

export async function permanentDeleteSnippet(id: string): Promise<void> {
  await withSnippetLock(() => purgeWhere((s) => s.id === id));
}

export async function emptyTrash(workspaceId?: string | null): Promise<number> {
  const personalWsId = await personalWorkspaceId();
  return withSnippetLock(() => purgeWhere((s) => Boolean(s.deletedAt) && inWorkspace(s, workspaceId, personalWsId)));
}

export async function purgeExpiredTrash(retentionDays: number = 30): Promise<number> {
  const cutoff = Date.now() - retentionDays * 86_400_000;
  return withSnippetLock(() => purgeWhere((s) => Boolean(s.deletedAt) && (s.deletedAt as number) <= cutoff));
}

export async function getSnippet(id: string): Promise<Snippet | undefined> {
  return (await readSnippets()).find((s) => s.id === id);
}

function normalizeForSave(snippet: Snippet, personalWsId: string | null): Snippet {
  let workspaceId = snippet.workspaceId ?? null;
  if ((workspaceId === null || LEGACY_PERSONAL_IDS.has(workspaceId)) && personalWsId) workspaceId = personalWsId;
  const text = snippet.code || snippet.raw || '';
  // PRIV-3: anything that looks like a credential never leaves this device.
  const secret = snippet.hasSecretWarning ?? containsSecrets(text);
  return {
    ...snippet,
    workspaceId,
    contentHash: snippet.contentHash || computeContentHash(text),
    hasSecretWarning: secret,
    localOnly: snippet.localOnly || secret,
  };
}

export async function saveSnippet(snippet: Snippet): Promise<void> {
  const personalWsId = await personalWorkspaceId();
  const normalized = normalizeForSave(snippet, personalWsId);
  await withSnippetLock(async () => {
    const all = await readSnippets();
    const idx = all.findIndex((s) => s.id === snippet.id);
    if (idx >= 0) {
      // Any local edit must carry a newer clock than the stored copy, or sync would treat it as stale.
      const prev = all[idx];
      const same = JSON.stringify({ ...prev, updatedAt: 0 }) === JSON.stringify({ ...normalized, updatedAt: 0 });
      all[idx] = same ? prev : { ...normalized, updatedAt: Math.max(Date.now(), prev.updatedAt + 1, normalized.updatedAt) };
    } else {
      all.unshift(normalized);
      if (all.length > MAX_SNIPPETS) all.length = MAX_SNIPPETS;
    }
    await chrome.storage.local.set({ [KEY]: all });
  });
}

export async function deleteSnippet(id: string): Promise<void> {
  await moveToTrash(id);
}

export async function updateSnippet(id: string, patch: Partial<Snippet>): Promise<Snippet | undefined> {
  const personalWsId = await personalWorkspaceId();
  return withSnippetLock(async () => {
    const all = await readSnippets();
    const idx = all.findIndex((s) => s.id === id);
    if (idx < 0) return undefined;
    const merged: Snippet = { ...all[idx], ...patch, updatedAt: Math.max(Date.now(), all[idx].updatedAt + 1) };
    if (patch.code !== undefined || patch.raw !== undefined) {
      // Edited content: re-hash and re-scan for secrets.
      merged.contentHash = patch.contentHash;
      merged.hasSecretWarning = patch.hasSecretWarning;
    }
    const next = normalizeForSave(merged, personalWsId);
    all[idx] = next;
    await chrome.storage.local.set({ [KEY]: all });
    return next;
  });
}

export function newId(): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `snip_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export function makeSnippet(partial: {
  title: string;
  code: string;
  raw?: string;
  language?: string;
  context?: Snippet['context'];
  workspaceId?: string | null;
  tags?: string[];
  pinned?: boolean;
  origin?: SnippetOrigin;
  contentHash?: string;
  deletedAt?: number | null;
  localOnly?: boolean;
  hasSecretWarning?: boolean;
}): Snippet {
  const now = Date.now();
  const code = partial.code || '';
  return {
    id: newId(),
    workspaceId: partial.workspaceId ?? null,
    title: partial.title || 'Untitled snippet',
    code,
    raw: partial.raw || code,
    language: partial.language || 'text',
    note: undefined,
    tags: partial.tags ?? [],
    collection: undefined,
    favorite: false,
    pinned: partial.pinned ?? false,
    origin: partial.origin || 'paste',
    contentHash: partial.contentHash || computeContentHash(code),
    deletedAt: partial.deletedAt ?? null,
    localOnly: partial.localOnly ?? false,
    hasSecretWarning: partial.hasSecretWarning,
    context: {
      sourceUrl: partial.context?.sourceUrl || '',
      pageTitle: partial.context?.pageTitle || '',
      domain: partial.context?.domain || '',
      capturedAt: partial.context?.capturedAt || now,
      ...partial.context,
      origin: partial.origin || partial.context?.origin || 'paste',
    },
    status: 'draft',
    createdAt: now,
    updatedAt: now,
  };
}
