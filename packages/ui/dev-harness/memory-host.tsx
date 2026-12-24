/** An in-memory LibraryHost for development, screenshots and UI tests. Never shipped. */
import { computeContentHash } from "@kuracode/config/hash";
import { ApiError } from "@kuracode/config/sync-protocol";
import type { Account, LibraryHost, LibraryState, LiveStatus, Prefs, ShareLink, Snippet, SnippetDraft, Workspace } from "../src/types.ts";
import { SAMPLES } from "./samples.ts";

const HOUR = 3_600_000;
const pro = { plan: "pro", cloudSync: true, maxSyncedSnippets: 10_000 } as const;

export interface HarnessOptions {
  surface: LibraryHost["surface"];
  theme: Prefs["theme"];
  /** signedout | live | syncing | offline | paused | expired | error | trial | empty | loading | full | viewer | many */
  state: string;
}

export function createMemoryHost({ surface, theme, state: mode }: HarnessOptions): LibraryHost {
  const now = Date.now();
  const personal: Workspace = { id: "ws_personal", name: "Personal Space", isPersonal: true, role: "owner", shared: false, memberCount: 1, createdAt: 0, updatedAt: 0, deletedAt: null };
  const team: Workspace = { ...personal, id: "ws_team", name: "Platform team", isPersonal: false, role: mode === "viewer" ? "viewer" : "owner", shared: true, memberCount: 4 };
  const client: Workspace = { ...personal, id: "ws_client", name: "Client work", isPersonal: false };

  const make = (d: SnippetDraft, i: number): Snippet => ({
    id: `s${i}`, workspaceId: d.workspaceId ?? personal.id, title: d.title ?? "Untitled", code: d.code, language: d.language ?? "plaintext", tags: d.tags ?? [], note: d.note ?? "",
    pinned: d.pinned ?? false, domain: d.domain ?? "", sourceUrl: d.sourceUrl ?? "", pageTitle: d.pageTitle ?? "", heading: d.heading ?? "", licenseHint: "", origin: d.origin ?? "code_block",
    createdAt: now - i * 7 * HOUR, updatedAt: now - i * 7 * HOUR - 300_000, deletedAt: null, localOnly: null,
  });
  let snippets: Snippet[] = mode === "empty" || mode === "loading" ? [] : SAMPLES.map(make);
  if (mode === "many") snippets = Array.from({ length: 5_000 }, (_, i) => ({ ...make(SAMPLES[i % SAMPLES.length], i), title: `${SAMPLES[i % SAMPLES.length].title} ${i + 1}` }));
  if (snippets.length) {
    snippets = snippets.map((s, i) => (s.title.startsWith("Stripe") ? { ...s, localOnly: "secret" as const } : i === 6 ? { ...s, deletedAt: now - 2 * HOUR } : i >= 9 && mode !== "many" ? { ...s, workspaceId: team.id } : s));
  }

  const signedOut = mode === "signedout" || mode === "empty" || mode === "loading";
  const account: Account | null = signedOut
    ? null
    : {
        id: "u1", name: "Ana Ruiz", email: "ana@example.com",
        entitlements: mode === "paused" ? { plan: "free", status: "ended", cloudSync: false, maxSyncedSnippets: 0, endsAt: now - 86_400_000 } : mode === "trial" ? { ...pro, status: "trial", endsAt: now + 9 * 86_400_000 } : { ...pro, status: "early_access", endsAt: null },
      };
  const LIVE: Record<string, LiveStatus> = {
    signedout: { state: "local", lastSyncedAt: null, pending: 0, message: null },
    syncing: { state: "syncing", lastSyncedAt: now - 60_000, pending: 2, message: null },
    offline: { state: "offline", lastSyncedAt: now - 20 * 60_000, pending: 3, message: "You're offline. 3 changes will upload when you reconnect." },
    paused: { state: "paused", lastSyncedAt: now - 86_400_000, pending: 5, message: "Live sync is paused. Everything on this device keeps working." },
    error: { state: "error", lastSyncedAt: now - HOUR, pending: 1, message: "KuraCode has a problem on its side. Your changes are safe on this device." },
    expired: { state: "expired", lastSyncedAt: now - HOUR, pending: 1, message: null },
  };

  let state: LibraryState = {
    ready: mode !== "loading", snippets, workspaces: signedOut ? [personal] : [personal, team, client],
    activeWorkspaceId: mode === "viewer" ? team.id : personal.id, account,
    live: LIVE[signedOut ? "signedout" : mode] ?? { state: "live", lastSyncedAt: now - 4_000, pending: 0, message: null },
    prefs: { theme, wrap: false, lineNumbers: true, tabSize: 2, sort: "recent", duplicates: "ask", trashDays: 30 },
    storageError: mode === "full" ? "This browser is out of storage, so the last change couldn't be saved. Export your snippets or free up space." : null,
  };
  const listeners = new Set<() => void>();
  const set = (patch: Partial<LibraryState>) => {
    state = { ...state, ...patch };
    listeners.forEach((l) => l());
  };
  const patchAll = (ids: string[], patch: Partial<Snippet>) => {
    const pick = new Set(ids);
    set({ snippets: state.snippets.map((s) => (pick.has(s.id) ? { ...s, ...patch, updatedAt: Date.now() } : s)) });
  };
  const wait = (ms = 250) => new Promise((r) => setTimeout(r, ms));
  let nextId = 0;
  const day = 86_400_000;
  const shares: ShareLink[] = [
    { id: "BCDF-GHJK-MNPQ", url: "https://app.example/s/BCDF-GHJK-MNPQ", title: "Debounce with trailing call", language: "typescript", createdAt: now - 2 * day, expiresAt: now + 5 * day, views: 12 },
  ];
  let invites = [{ code: "WXYZ-2345-BCDF", url: "https://app.example/join/WXYZ-2345-BCDF", role: "editor" as const, expiresAt: now + 6 * day, uses: 2, maxUses: 25 }];

  const api = async (path: string, init: { method?: string; body?: any } = {}): Promise<any> => {
    await wait();
    const key = `${init.method ?? "GET"} ${path}`;
    if (key === "GET /api/account")
      return {
        user: account, entitlements: account?.entitlements, upgradeUrl: "https://example.com/upgrade", usage: { snippets: state.snippets.length, bytes: 1_840_000 },
        devices: [
          { id: "d1", name: "Google Chrome", platform: "extension", lastSeenAt: now - 60_000, createdAt: now - 30 * day, current: surface !== "web" },
          { id: "d2", name: "Mozilla Firefox", platform: "extension", lastSeenAt: now - 3 * day, createdAt: now - 80 * day, current: false },
        ],
      };
    if (key === "GET /api/shares") return { shares };
    if (key === "POST /api/shares") {
      const created = { ...shares[0], id: "NEWS-HARE-LINK", url: "https://app.example/s/NEWS-HARE-LINK", title: init.body.snippet.title, createdAt: Date.now(), expiresAt: init.body.expiresInDays ? Date.now() + init.body.expiresInDays * day : null, views: 0 };
      shares.unshift(created);
      return created;
    }
    if (key.endsWith("/members") && key.startsWith("GET"))
      return {
        role: state.workspaces.find((w) => path.includes(w.id))?.role ?? "owner", invites,
        members: [
          { userId: "u1", name: "Ana Ruiz", email: "ana@example.com", role: "owner", joinedAt: now - 90 * day, you: true },
          { userId: "u2", name: "Bilal Khan", email: "bilal@example.com", role: "admin", joinedAt: now - 40 * day, you: false },
          { userId: "u3", name: "Chidi Okafor", email: "chidi@example.com", role: "editor", joinedAt: now - 12 * day, you: false },
          { userId: "u4", name: "Dara Lindqvist", email: "dara@example.com", role: "viewer", joinedAt: now - day, you: false },
        ],
      };
    if (key.endsWith("/invites")) {
      const invite = { code: "FRSH-CODE-2222", url: "https://app.example/join/FRSH-CODE-2222", role: init.body.role, expiresAt: now + 7 * day, uses: 0, maxUses: 25 };
      invites = [invite, ...invites];
      return invite;
    }
    if (key.startsWith("GET /api/invites/")) {
      if (!path.includes("WXYZ")) throw new ApiError(404, "This invite has expired, was revoked, or never existed. Ask for a new one.", "not_found");
      return { workspaceName: "Design systems", inviterName: "Bilal Khan", role: "editor", expiresAt: now + 3 * day };
    }
    return { success: true, workspaceId: team.id, workspaceName: "Design systems", role: "editor" };
  };

  return {
    surface, version: "0.10.0", appUrl: "https://app.example",
    getState: () => state,
    subscribe: (l) => (listeners.add(l), () => void listeners.delete(l)),
    async addSnippets(drafts) {
      const created = drafts.map((d) => ({ ...make({ ...d, workspaceId: d.workspaceId ?? state.activeWorkspaceId }, 0), id: `n${++nextId}`, createdAt: Date.now(), updatedAt: Date.now(), title: d.title || "Untitled snippet", hash: computeContentHash(d.code) }));
      set({ snippets: [...created, ...state.snippets] });
      return created;
    },
    updateSnippet: async (id, patch) => patchAll([id], patch),
    moveSnippets: async (ids, workspaceId) => patchAll(ids, { workspaceId }),
    trashSnippets: async (ids) => patchAll(ids, { deletedAt: Date.now() }),
    restoreSnippets: async (ids) => patchAll(ids, { deletedAt: null }),
    deleteForever: async (ids) => set({ snippets: state.snippets.filter((s) => !ids.includes(s.id)) }),
    retryUpload: async (ids) => patchAll(ids, { localOnly: null }),
    async createWorkspace(name) {
      const ws = { ...client, id: `w${++nextId}`, name, createdAt: Date.now(), updatedAt: Date.now() };
      set({ workspaces: [...state.workspaces, ws], activeWorkspaceId: ws.id });
      return ws;
    },
    renameWorkspace: async (id, name) => set({ workspaces: state.workspaces.map((w) => (w.id === id ? { ...w, name } : w)) }),
    deleteWorkspace: async (id) => set({ workspaces: state.workspaces.map((w) => (w.id === id ? { ...w, deletedAt: Date.now() } : w)), activeWorkspaceId: personal.id }),
    restoreWorkspace: async (id) => set({ workspaces: state.workspaces.map((w) => (w.id === id ? { ...w, deletedAt: null } : w)) }),
    setActiveWorkspace: (id) => set({ activeWorkspaceId: id }),
    setPrefs: (patch) => set({ prefs: { ...state.prefs, ...patch } }),
    api,
    async syncNow() {
      const before = state.live;
      set({ live: { ...before, state: "syncing" } });
      await wait(600);
      set({ live: before.state === "offline" || before.state === "paused" ? before : { state: "live", lastSyncedAt: Date.now(), pending: 0, message: null } });
    },
    SignIn: ({ onDone }) => (
      <div style={{ display: "grid", gap: 8 }}>
        <button type="button" className="k-btn k-btn-primary" onClick={onDone}>Continue with GitHub</button>
        <button type="button" className="k-btn" onClick={onDone}>Continue with Google</button>
      </div>
    ),
    signOut: async () => set({ account: null, live: LIVE.signedout }),
    eraseAccount: async () => (set({ account: null, live: LIVE.signedout }), { signInRemoved: true }),
    copyImage: async () => {},
    copyText: (text) => navigator.clipboard.writeText(text).catch(() => {}),
    readClipboard: async () => "const pasted = await fetch('/api/items').then((r) => r.json());",
    openUrl: (url) => console.info("open", url),
    downloadFile: (name, content) => console.info("download", name, typeof content === "string" ? content.length : content.size),
    ...(surface === "popup" ? { openSidePanel: async () => {} } : {}),
    ...(surface !== "web" ? { openSettings: () => {} } : {}),
  };
}
