/**
 * Local storage layer (PRIV-1/PRIV-2, WS-1..WS-3):
 * Local-first by default, uses chrome.storage.local via namespaced keys.
 * Supports workspace partitioning (null = Personal Space) and active workspace persistence.
 */
import type { Snippet, SnippetOrigin } from './types';
import type { Workspace, WorkspaceInvite } from './workspaces';
import { computeContentHash } from './hash';
import { getPersonalWorkspaceId } from '@kuracode/config/hash';
import { getAuthSession } from './auth';

const KEY = 'kuracode.snippets.v1';
const ACTIVE_WS_KEY = 'kuracode.active_workspace.v1';
const WORKSPACES_KEY = 'kuracode.workspaces.v1';
const INVITES_KEY = 'kuracode.invites.v1';
const MAX_SNIPPETS = 50_000;

export async function listStoredWorkspaces(): Promise<Workspace[]> {
  if (typeof chrome === 'undefined' || !chrome.storage?.local) return [];
  const data = (await chrome.storage.local.get(WORKSPACES_KEY)) as Record<string, unknown>;
  const raw = data[WORKSPACES_KEY] as Workspace[] | undefined;
  if (!Array.isArray(raw)) return [];
  return raw;
}

export async function saveStoredWorkspace(workspace: Workspace): Promise<void> {
  const all = await listStoredWorkspaces();
  const idx = all.findIndex((w) => w.id === workspace.id);
  if (idx >= 0) {
    all[idx] = workspace;
  } else {
    all.push(workspace);
  }
  await chrome.storage.local.set({ [WORKSPACES_KEY]: all });
}

export async function saveAllStoredWorkspaces(workspaces: Workspace[]): Promise<void> {
  if (typeof chrome === 'undefined' || !chrome.storage?.local) return;
  await chrome.storage.local.set({ [WORKSPACES_KEY]: workspaces });
}

export async function listStoredInvites(): Promise<WorkspaceInvite[]> {
  if (typeof chrome === 'undefined' || !chrome.storage?.local) return [];
  const data = (await chrome.storage.local.get(INVITES_KEY)) as Record<string, unknown>;
  const raw = data[INVITES_KEY] as WorkspaceInvite[] | undefined;
  if (!Array.isArray(raw)) return [];
  return raw;
}

export async function saveStoredInvite(invite: WorkspaceInvite): Promise<void> {
  const all = await listStoredInvites();
  const idx = all.findIndex((i) => i.id === invite.id);
  if (idx >= 0) {
    all[idx] = invite;
  } else {
    all.push(invite);
  }
  await chrome.storage.local.set({ [INVITES_KEY]: all });
}

export async function getActiveWorkspace(): Promise<string | null> {
  if (typeof chrome === 'undefined' || !chrome.storage?.local) return null;
  const data = (await chrome.storage.local.get(ACTIVE_WS_KEY)) as Record<string, unknown>;
  const val = data[ACTIVE_WS_KEY];
  return typeof val === 'string' ? val : null;
}

export async function setActiveWorkspace(id: string | null): Promise<void> {
  if (typeof chrome === 'undefined' || !chrome.storage?.local) return;
  await chrome.storage.local.set({ [ACTIVE_WS_KEY]: id });
}

export async function listAllSnippets(): Promise<Snippet[]> {
  if (typeof chrome === 'undefined' || !chrome.storage?.local) return [];
  const data = (await chrome.storage.local.get(KEY)) as Record<string, unknown>;
  const raw = data[KEY] as Snippet[] | undefined;
  if (!Array.isArray(raw)) return [];
  return [...raw].sort((a, b) => {
    // Pinned snippets first, then recent
    if (Boolean(a.pinned) !== Boolean(b.pinned)) {
      return a.pinned ? -1 : 1;
    }
    return b.updatedAt - a.updatedAt;
  });
}

export async function listSnippets(
  workspaceId?: string | null,
  includeTrash: boolean = false,
): Promise<Snippet[]> {
  const all = await listAllSnippets();
  const session = await getAuthSession();
  const personalWsId = session?.user?.id ? getPersonalWorkspaceId(session.user.id) : null;
  const targetId = workspaceId === undefined ? undefined : (workspaceId ?? null);

  return all.filter((s) => {
    if (!includeTrash && s.deletedAt) return false;
    if (targetId !== undefined) {
      if (targetId === null) {
        // Personal space: matches null, 'ws_personal', or user's deterministic personal workspace ID
        const sWs = s.workspaceId ?? null;
        if (sWs !== null && sWs !== 'ws_personal' && sWs !== personalWsId) return false;
      } else if (s.workspaceId !== targetId) {
        return false;
      }
    }
    return true;
  });
}

export async function listTrash(workspaceId?: string | null): Promise<Snippet[]> {
  const all = await listAllSnippets();
  const session = await getAuthSession();
  const personalWsId = session?.user?.id ? getPersonalWorkspaceId(session.user.id) : null;
  const targetId = workspaceId === undefined ? undefined : (workspaceId ?? null);

  return all.filter((s) => {
    if (!s.deletedAt) return false;
    if (targetId !== undefined) {
      if (targetId === null) {
        const sWs = s.workspaceId ?? null;
        if (sWs !== null && sWs !== 'ws_personal' && sWs !== personalWsId) return false;
      } else if (s.workspaceId !== targetId) {
        return false;
      }
    }
    return true;
  });
}

export async function moveToTrash(id: string): Promise<Snippet | undefined> {
  return updateSnippet(id, { deletedAt: Date.now() });
}

export async function restoreFromTrash(id: string): Promise<Snippet | undefined> {
  const cur = await getSnippet(id);
  if (!cur) return undefined;
  const next: Snippet = { ...cur, deletedAt: null, updatedAt: Date.now() };
  await saveSnippet(next);
  return next;
}

export async function permanentDeleteSnippet(id: string): Promise<void> {
  const all = await listAllSnippets();
  await chrome.storage.local.set({ [KEY]: all.filter((s) => s.id !== id) });
}

export async function emptyTrash(workspaceId?: string | null): Promise<number> {
  const all = await listAllSnippets();
  const targetId = workspaceId === undefined ? undefined : (workspaceId ?? null);
  const remaining = all.filter((s) => {
    if (!s.deletedAt) return true;
    if (targetId !== undefined && (s.workspaceId ?? null) !== targetId) return true;
    return false;
  });
  const removed = all.length - remaining.length;
  await chrome.storage.local.set({ [KEY]: remaining });
  return removed;
}

export async function purgeExpiredTrash(retentionDays: number = 30): Promise<number> {
  const all = await listAllSnippets();
  const cutoff = Date.now() - retentionDays * 86400000;
  const remaining = all.filter((s) => !s.deletedAt || s.deletedAt > cutoff);
  const purged = all.length - remaining.length;
  if (purged > 0) {
    await chrome.storage.local.set({ [KEY]: remaining });
  }
  return purged;
}

export async function getSnippet(id: string): Promise<Snippet | undefined> {
  const all = await listAllSnippets();
  return all.find((s) => s.id === id);
}

export async function saveSnippet(snippet: Snippet): Promise<void> {
  const all = await listAllSnippets();
  const session = await getAuthSession();
  const personalWsId = session?.user?.id ? getPersonalWorkspaceId(session.user.id) : null;
  const idx = all.findIndex((s) => s.id === snippet.id);

  let targetWsId = snippet.workspaceId ?? null;
  if ((targetWsId === null || targetWsId === 'ws_personal') && personalWsId) {
    targetWsId = personalWsId;
  }

  const normalized: Snippet = {
    ...snippet,
    workspaceId: targetWsId,
    contentHash: snippet.contentHash || computeContentHash(snippet.code || snippet.raw || ''),
  };

  if (idx >= 0) {
    all[idx] = normalized;
  } else {
    all.unshift(normalized);
    if (all.length > MAX_SNIPPETS) all.length = MAX_SNIPPETS;
  }
  await chrome.storage.local.set({ [KEY]: all });
}

export async function deleteSnippet(id: string): Promise<void> {
  await moveToTrash(id);
}

export async function updateSnippet(
  id: string,
  patch: Partial<Snippet>,
): Promise<Snippet | undefined> {
  const cur = await getSnippet(id);
  if (!cur) return undefined;
  const next: Snippet = { ...cur, ...patch, updatedAt: Date.now() };
  await saveSnippet(next);
  return next;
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
    hasSecretWarning: partial.hasSecretWarning ?? false,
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
