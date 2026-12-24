/**
 * The contract between the library UI and the place it runs (docs/LIVE.md).
 *
 * The UI renders `LibraryState` and calls `LibraryHost`. A host owns storage, sync, sign-in
 * and platform features: packages/web/src/host (IndexedDB) and packages/extension/src/shared/host
 * (chrome.storage). The UI never touches storage, fetch or chrome.* itself.
 */
import type { ComponentType } from "react";
import type { DuplicateHandlingMode, Entitlements, SnippetOrigin } from "@kuracode/config/plans";

export interface Snippet {
  id: string;
  workspaceId: string;
  title: string;
  code: string;
  /** Canonical id from @kuracode/config/highlight. */
  language: string;
  tags: string[];
  note: string;
  pinned: boolean;
  /** Where it came from. Empty strings when unknown. */
  domain: string;
  sourceUrl: string;
  pageTitle: string;
  heading: string;
  licenseHint: string;
  origin: SnippetOrigin;
  createdAt: number;
  updatedAt: number;
  /** In the trash since. */
  deletedAt: number | null;
  /**
   * Why it is only on this device although the account syncs, or null:
   * "secret" (looks like it holds a credential, never uploaded), or why the server refused it.
   */
  localOnly: "secret" | "code_too_large" | "limit_reached" | "read_only" | null;
}

export type Role = "owner" | "admin" | "editor" | "viewer";

export interface Workspace {
  id: string;
  name: string;
  isPersonal: boolean;
  role: Role;
  /** Other people are in it. */
  shared: boolean;
  memberCount: number;
  createdAt: number;
  updatedAt: number;
  deletedAt: number | null;
}

export interface SnippetDraft {
  code: string;
  title?: string;
  language?: string;
  tags?: string[];
  note?: string;
  domain?: string;
  sourceUrl?: string;
  pageTitle?: string;
  heading?: string;
  licenseHint?: string;
  /** The text before clean-up. */
  raw?: string;
  origin?: SnippetOrigin;
  pinned?: boolean;
  /** Defaults to the active workspace. */
  workspaceId?: string;
  createdAt?: number;
}

export type SnippetPatch = Partial<Pick<Snippet, "title" | "code" | "language" | "tags" | "note" | "pinned">>;

export interface LiveStatus {
  /**
   * local:      signed out; everything stays on this device
   * connecting: signed in, first sync not finished
   * syncing:    a sync is running
   * live:       up to date, changes elsewhere arrive within seconds
   * synced:     up to date, checking periodically (live connection unavailable)
   * offline:    no network; changes wait here
   * paused:     the plan doesn't include sync any more; downloads still work
   * expired:    the sign-in ended; everything stays here and syncs again after signing in
   * error:      something else is wrong; `message` says what to do
   */
  state: "local" | "connecting" | "syncing" | "live" | "synced" | "offline" | "paused" | "expired" | "error";
  lastSyncedAt: number | null;
  /** Changes on this device the server doesn't have yet. */
  pending: number;
  message: string | null;
}

export interface Account {
  id: string;
  name: string;
  email: string;
  entitlements: Entitlements | null;
}

export interface Prefs {
  theme: "system" | "light" | "dark";
  wrap: boolean;
  lineNumbers: boolean;
  tabSize: 2 | 4 | 8;
  sort: "recent" | "oldest" | "title";
  duplicates: DuplicateHandlingMode;
  trashDays: 7 | 30 | 90;
}

export interface LibraryState {
  /** False until storage has been read. Show a skeleton, never an empty library. */
  ready: boolean;
  /** Everything on this device in every workspace, including the trash. New arrays on every change. */
  snippets: readonly Snippet[];
  /** Including deleted ones that can still be restored. Always contains the personal space. */
  workspaces: readonly Workspace[];
  activeWorkspaceId: string;
  account: Account | null;
  live: LiveStatus;
  prefs: Prefs;
  /** Set when the device can't store more or storage failed. Nothing is dropped silently. */
  storageError: string | null;
}

export interface LibraryHost {
  readonly surface: "web" | "popup" | "sidepanel";
  readonly version: string;
  /** Origin of the web app, for share and join links and help pages. */
  readonly appUrl: string;

  getState(): LibraryState;
  subscribe(listener: () => void): () => void;

  // Library: works offline; every promise resolves once the change is stored on this device.
  addSnippets(drafts: SnippetDraft[]): Promise<Snippet[]>;
  updateSnippet(id: string, patch: SnippetPatch): Promise<void>;
  /** Across a shared boundary this copies to the destination and trashes the original. */
  moveSnippets(ids: string[], workspaceId: string): Promise<void>;
  trashSnippets(ids: string[]): Promise<void>;
  restoreSnippets(ids: string[]): Promise<void>;
  /** Permanent, on every device. The UI has asked first. */
  deleteForever(ids: string[]): Promise<void>;
  /** Tries again to upload snippets the server refused. */
  retryUpload(ids: string[]): Promise<void>;
  createWorkspace(name: string): Promise<Workspace>;
  renameWorkspace(id: string, name: string): Promise<void>;
  /** Hides it and its snippets; restoreWorkspace brings both back. */
  deleteWorkspace(id: string): Promise<void>;
  restoreWorkspace(id: string): Promise<void>;
  setActiveWorkspace(id: string): void;
  setPrefs(patch: Partial<Prefs>): void;

  // Live
  /** An API call as the signed-in user. Rejects with ApiError from @kuracode/config/sync-protocol. */
  api<T>(path: string, init?: { method?: "GET" | "POST" | "PATCH" | "DELETE"; body?: unknown }): Promise<T>;
  syncNow(): Promise<void>;
  /** The host's own sign-in screen, shown inside a dialog. Null when sign-in isn't available. */
  SignIn: ComponentType<{ onDone: () => void }> | null;
  /** Keeps a copy of the library on this device, or only what the server doesn't have. */
  signOut(keep: boolean): Promise<void>;
  /** Deletes the account and everything stored in it, then keeps a copy on this device. `confirm` is its email address. */
  eraseAccount(confirm: string): Promise<{ signInRemoved: boolean }>;

  // Platform
  copyText(text: string): Promise<void>;
  copyImage(png: Blob): Promise<void>;
  /** Rejects when the browser refuses clipboard access. */
  readClipboard(): Promise<string>;
  openUrl(url: string): void;
  downloadFile(name: string, content: string | Blob, type: string): void;
  openSidePanel?: () => Promise<void>;
  /** The extension's own settings page (capture button, sites). */
  openSettings?: () => void;
  /** The same library with the whole window to itself. */
  openInTab?: () => void;
  /** The site in the current tab and whether the save button shows there. Null where it can't. */
  currentSite?: () => Promise<{ name: string; on: boolean; toggle: () => Promise<void> } | null>;
}

/** Answers from the API that the UI renders. */
export interface Device { id: string; name: string; platform: string; lastSeenAt: number; createdAt: number; current: boolean }
export interface ShareLink { id: string; url: string; title: string; language: string; createdAt: number; expiresAt: number | null; views: number }
export interface Member { userId: string; name: string; email: string; role: Role; joinedAt: number; you: boolean }
export interface Invite { code: string; url: string; role: Exclude<Role, "owner">; expiresAt: number; uses: number; maxUses: number }
export interface MembersResponse { role: Role; members: Member[]; invites: Invite[] }
export interface AccountResponse {
  user: { id: string; name: string; email: string };
  entitlements: Entitlements;
  upgradeUrl: string;
  usage: { snippets: number; bytes: number };
  devices: Device[];
}
