/**
 * The library engine: storage, edits, sync and live updates behind `LibraryHost`.
 *
 * The web app and the extension run the same engine and differ only in where they store things
 * (`KeyValue`), how they sign in (`Auth`) and a few platform calls. Rules it keeps:
 *
 *  - Every change is stored on this device before anything else happens. No network, no account needed.
 *  - Each account has its own library here. Signing in moves the signed-out library into the account;
 *    a library kept from another account stays separate.
 *  - A lost session never hides or removes anything. Only signing out does, and that keeps whatever
 *    the server doesn't have.
 *  - When the same code was changed in two places, the newer edit wins and the other one is kept as a copy.
 */
import { connectRealtime, type RealtimeConfig } from "@kuracode/config/realtime";
import { ApiError, apiFetch, newSyncState, syncOnce, type PulledChanges, type RejectReason, type SyncHost, type SyncState } from "@kuracode/config/sync-protocol";
import type { LibraryHost, LibraryState, LiveStatus, Prefs, SnippetDraft } from "../types.ts";
import { withLock, type KeyValue } from "./kv.ts";
import {
  DEFAULT_PREFS, LOCAL, edited, fromDraft, fromWire, newId, personalIdOf, personalWorkspace, toWire, workspaceFromWire, workspaceToWire,
  type Person, type StoredSnippet, type StoredWorkspace, type SyncPosition,
} from "./records.ts";

export { receive } from "./carry.ts";
export { memoryKv, withLock, type KeyValue } from "./kv.ts";
export { fromLegacy, upgrade, type LegacyLibrary, type Person } from "./records.ts";

export interface Auth {
  /** Who has a session here, or null. Rejects when that can't be known right now. */
  user(): Promise<Person | null>;
  /** A token the API accepts; `refresh` asks for a new one. Rejects with ApiError 401 when the session is over. */
  token(refresh: boolean): Promise<string>;
  /** Someone signed in or out, here or in another tab. */
  onChange(listener: () => void): void;
  /** Ends the session here and on the server. Must work offline. */
  signOut(): Promise<void>;
}

export interface EngineOptions {
  kv: KeyValue;
  /** Null when this build has no sign-in. */
  auth: Auth | null;
  apiBase: string;
  /** Keep a live connection and check regularly. Off in the extension's worker, which syncs on demand. */
  live: boolean;
  /** Moves an older version's data into `kv`. Runs before the first read and must be safe to repeat. */
  migrate?: (kv: KeyValue) => Promise<void>;
  /** Set when nothing can be stored in this browser, in words. */
  storageError?: string;
}

export type Engine = Pick<
  LibraryHost,
  | "getState" | "subscribe" | "addSnippets" | "updateSnippet" | "moveSnippets" | "trashSnippets" | "restoreSnippets" | "deleteForever" | "retryUpload"
  | "createWorkspace" | "renameWorkspace" | "deleteWorkspace" | "restoreWorkspace" | "setActiveWorkspace" | "setPrefs" | "api" | "syncNow" | "signOut" | "eraseAccount"
> & {
  /** Storage has been read. */
  ready: Promise<void>;
  /** Resolves once nothing of it is running any more. */
  close(): Promise<void>;
};

const PUSH_DELAY = 700;
const PING_DELAY = 150;
const POLL_LIVE = 5 * 60_000;
const POLL_ALONE = 30_000;
const DAY = 86_400_000;
const READ_ONLY = "You can only view this workspace.";

export function createEngine({ kv, auth, apiBase, live, migrate, storageError }: EngineOptions): Engine {
  // ---- What this device knows ------------------------------------------------------------------
  let owner: Person | null = null;
  let snippets = new Map<string, StoredSnippet>();
  let workspaces = new Map([[personalIdOf(LOCAL), personalWorkspace(LOCAL)]]);
  let tombstones = new Map<string, number>();
  let position: SyncPosition | null = null;
  let active: string | null = null;
  let from: string | null = null;
  /** Email addresses of the accounts that left something here. Who deleted theirs comes back with another id. */
  let mails = new Map<string, string>();
  let prefs: Prefs = DEFAULT_PREFS;
  let clientId = "";

  // ---- What is going on --------------------------------------------------------------------------
  let ready = false;
  let closed = false;
  let syncing = false;
  let expired = false;
  let leaving = false;
  let trouble: Pick<LiveStatus, "state" | "message"> | null = null;
  let storageTrouble: string | null = storageError ?? null;
  let failures = 0;
  let socket: { url: string; topic: string; close(): void } | null = null;
  let socketLive = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let due = Infinity;
  /** Counts the libraries opened here: signing in, signing out and changing accounts each open another one. */
  let library = 0;
  /** The library the running sync started in. Once another one is open, that sync sends and stores nothing more. */
  let syncOf = 0;
  const overtaken = () => syncOf !== library;
  /** Goes up whenever a session is found here. A request from before that can't say that this one has ended. */
  let sessions = 0;

  const who = () => owner?.id ?? LOCAL;
  const at = (kind: "s" | "w" | "t", id: string) => `kura/${who()}/${kind}/${id}`;
  const personalId = () => personalIdOf(who());
  /** Whether something in the signed-out library goes along when `user` signs in: it was made here without an account, or kept from theirs. */
  const joins = (user: Person, r?: unknown) => {
    const of = (r as { of?: string } | null | undefined)?.of ?? from;
    return of === null || of === user.id || (Boolean(user.email) && mails.get(of) === user.email);
  };

  // ---- State for the UI --------------------------------------------------------------------------
  const listeners = new Set<() => void>();
  let lists: Pick<LibraryState, "snippets" | "workspaces"> | null = null;
  let state = build();

  function build(): LibraryState {
    lists ??= {
      workspaces: [...workspaces.values()],
      snippets: [...snippets.values()].map((s) => (workspaces.has(s.workspaceId) ? s : { ...s, workspaceId: personalId() })),
    };
    const open = active !== null && workspaces.get(active)?.deletedAt === null ? active : personalId();
    return {
      ready, ...lists, activeWorkspaceId: open, prefs, storageError: storageTrouble, live: liveStatus(),
      account: owner && { ...owner, entitlements: position?.entitlements ?? null },
    };
  }
  function emit(): void {
    state = build();
    for (const l of listeners) l();
  }
  function liveStatus(): LiveStatus {
    const lastSyncedAt = position?.lastSyncedAt ?? null;
    if (!owner) return { state: "local", lastSyncedAt: null, pending: 0, message: null };
    let pending = tombstones.size;
    for (const s of snippets.values()) if (s.dirty && !s.localOnly) pending++;
    for (const w of workspaces.values()) if (w.dirty && !w.refused) pending++;
    const is = (state: LiveStatus["state"], message: string | null = null): LiveStatus => ({ state, lastSyncedAt, pending, message });
    if (expired) return is("expired");
    if (syncing && pending > 0) return is("syncing");
    if (trouble) return is(trouble.state, trouble.message);
    if (lastSyncedAt === null) return is("connecting");
    if (position?.entitlements && !position.entitlements.cloudSync) return is("paused");
    return is(socketLive ? "live" : "synced");
  }

  // ---- Storage -----------------------------------------------------------------------------------
  const channel = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel(kv.name);
  if (channel) {
    // Only the keys travel. Reading them under the lock means an older message can't undo a newer write.
    channel.onmessage = ({ data: keys }: MessageEvent<string[]>) => {
      if (closed) return;
      if (keys.includes("kura/owner")) void reload();
      else void locked(() => keys, async () => emit()).catch(() => {});
    };
    (channel as { unref?: () => void }).unref?.(); // Node: don't keep a test process alive
  }

  function remember(put: Record<string, unknown>, remove: string[] = []): void {
    for (const key of remove) rememberOne(key, undefined);
    for (const [key, value] of Object.entries(put)) rememberOne(key, value);
  }
  function rememberOne(key: string, value: any): void {
    const [root, scope, kind, ...rest] = key.split("/");
    if (root !== "kura") return;
    if (key === "kura/prefs") prefs = { ...DEFAULT_PREFS, ...value };
    else if (key === "kura/client") clientId = value ?? "";
    else if (key === "kura/local/from") from = value ?? null;
    else if (scope === LOCAL && kind === "mail" && value) mails.set(rest.join("/"), value);
    if (scope !== who()) return;
    const id = rest.join("/");
    if (kind === "sync") position = value ?? null;
    else if (kind === "active") active = value ?? null;
    else if (kind === "t" && value === undefined) tombstones.delete(id);
    else if (kind === "t") tombstones.set(id, value);
    else if (kind === "s" || kind === "w") {
      const map: Map<string, unknown> = kind === "s" ? snippets : workspaces;
      if (value !== undefined) map.set(id, value);
      else if (id === personalId()) workspaces.set(id, personalWorkspace(who())); // there always is one
      else if (!map.delete(id)) return;
      lists = null;
    }
  }

  async function read(): Promise<Record<string, unknown>> {
    const all = await kv.all();
    library++;
    owner = (all["kura/owner"] as Person | undefined) ?? null;
    snippets = new Map();
    workspaces = new Map([[personalId(), personalWorkspace(who())]]);
    tombstones = new Map();
    position = active = from = null;
    mails = new Map();
    lists = null;
    remember(all);
    return all;
  }

  /** The device now belongs to someone else, or to nobody. */
  async function reload(): Promise<void> {
    await read();
    disconnect();
    trouble = null;
    failures = 0;
    emit();
    await follow();
  }

  /** Puts records in storage and tells the other tabs. */
  async function store(put: Record<string, unknown>, remove: string[]): Promise<void> {
    try {
      await kv.write(put, remove);
      storageTrouble = storageError ?? null;
    } catch (err) {
      const full = err instanceof Error && /quota/i.test(`${err.name} ${err.message}`);
      storageTrouble = full
        ? "This browser is out of storage, so the last change couldn't be saved. Export your snippets or free up space."
        : "This browser couldn't save the last change. Export your snippets, then reload the page.";
      emit();
      throw new Error(storageTrouble, { cause: err });
    }
    if (!closed) channel?.postMessage([...Object.keys(put), ...remove]);
  }

  async function write(put: Record<string, unknown>, remove: string[] = []): Promise<void> {
    if (!Object.keys(put).length && !remove.length) return;
    await store(put, remove);
    remember(put, remove);
    emit();
  }

  /** Runs with every other tab, popup and worker locked out, on records as storage has them now. */
  const locked = <T>(keys: () => string[], work: () => Promise<T>): Promise<T> =>
    withLock(`${kv.name}.library`, async () => {
      const wanted = ["kura/owner", ...keys()];
      let fresh = await kv.get(wanted);
      if (((fresh["kura/owner"] as Person | null | undefined)?.id ?? null) !== (owner?.id ?? null)) {
        await read();
        fresh = await kv.get(["kura/owner", ...keys()]);
      }
      remember(fresh, wanted.filter((k) => k !== "kura/owner" && !(k in fresh)));
      return work();
    });

  // ---- Edits ---------------------------------------------------------------------------------------
  const writable = (workspaceId: string): void => {
    if (workspaces.get(workspaceId)?.role === "viewer") throw new Error(READ_ONLY);
  };
  const editSnippets = async (ids: string[], change: (s: StoredSnippet) => Partial<StoredSnippet>): Promise<void> => {
    await locked(() => ids.map((id) => at("s", id)), async () => {
      const put: Record<string, unknown> = {};
      for (const id of ids) {
        const s = snippets.get(id);
        if (!s) continue;
        writable(s.workspaceId);
        put[at("s", id)] = edited({ ...s, ...change(s) }, s);
      }
      await write(put);
    });
    changed();
  };
  const editWorkspace = async (id: string, patch: Partial<StoredWorkspace>): Promise<void> => {
    await locked(() => [at("w", id)], async () => {
      const w = workspaces.get(id);
      if (!w || w.isPersonal) return;
      if (w.role !== "owner" && w.role !== "admin") throw new Error("Only an owner or admin can change this workspace.");
      await write({ [at("w", id)]: { ...w, ...patch, updatedAt: Math.max(Date.now(), w.updatedAt + 1), dirty: true, refused: undefined } });
    });
    changed();
  };
  /** Keys and tombstones for removing snippets everywhere. Without an account there is nobody to tell. */
  const removal = (ids: string[]): [Record<string, unknown>, string[]] => {
    const put: Record<string, unknown> = {};
    for (const id of ids) {
      const of = snippets.get(id)?.of;
      if (of) put[`kura/${of}/t/${id}`] = Date.now(); // told when that person signs in again
      else if (owner || from) put[at("t", id)] = Date.now();
    }
    return [put, ids.map((id) => at("s", id))];
  };

  async function expireTrash(): Promise<void> {
    const cutoff = Date.now() - prefs.trashDays * DAY;
    const old = [...snippets.values()].filter((s) => s.deletedAt !== null && s.deletedAt < cutoff && (workspaces.get(s.workspaceId)?.role ?? "owner") === "owner").map((s) => s.id);
    if (old.length) await locked(() => [], () => write(...removal(old)));
  }

  // ---- Sync ------------------------------------------------------------------------------------------
  /** What the server had a newer version of when we sent ours. The pull that follows says which. */
  let outdated = new Map<string, StoredSnippet>();
  /** Every id the server sent since it started from the beginning, or null while it only sends changes. */
  let seen: Set<string> | null = null;

  async function call(path: string, init: { method?: string; body?: unknown } = {}, check?: () => Promise<void>): Promise<any> {
    if (!auth) throw new ApiError(401, "Sign in first.");
    const session = sessions;
    const send = async (refresh: boolean) => {
      const token = await auth.token(refresh);
      await check?.();
      return apiFetch(apiBase, path, token, init);
    };
    try {
      return await send(false);
    } catch (err) {
      if (!signedOut(err)) throw err;
    }
    try {
      return await send(true);
    } catch (err) {
      if (signedOut(err) && owner && !leaving && session === sessions) {
        expired = true;
        disconnect();
        emit();
      }
      throw err;
    }
  }

  /** This device's version of a snippet that lost to a newer one. Filed where its author can edit it. */
  function copyOf(s: StoredSnippet): StoredSnippet {
    const w = workspaces.get(s.workspaceId);
    return edited({ ...s, id: newId(), workspaceId: w && w.role !== "viewer" ? w.id : personalId(), title: `${s.title} (my version)`.slice(0, 300) });
  }

  const syncHost: SyncHost = {
    call,
    outgoing: async () => ({
      workspaces: [...workspaces.values()].filter((w) => w.dirty && !w.refused && !w.isPersonal).map(workspaceToWire),
      snippets: [
        ...[...snippets.values()].filter((s) => s.dirty && !s.localOnly).map(toWire),
        ...[...tombstones].map(([id, updatedAt]) => ({ id, purged: true as const, updatedAt })),
      ],
    }),
    settle: (sent, rejected, stale) =>
      locked(() => sent.flatMap(({ id }) => [at("s", id), at("w", id)]), async () => {
        const put: Record<string, unknown> = {};
        const remove: string[] = [];
        for (const { id, updatedAt } of sent) {
          const reason: RejectReason | undefined = rejected.get(id);
          const s = snippets.get(id);
          const w = workspaces.get(id);
          if (tombstones.get(id) === updatedAt) remove.push(at("t", id));
          else if (s?.updatedAt === updatedAt) {
            if (stale.has(id)) outdated.set(id, s);
            else if (reason === "id_taken") {
              const own = { ...copyOf(s), title: s.title };
              put[at("s", own.id)] = own;
              remove.push(at("s", id));
              again = true;
            } else put[at("s", id)] = reason ? { ...s, localOnly: reason } : { ...s, dirty: false };
          } else if (w?.updatedAt === updatedAt) put[at("w", id)] = reason ? { ...w, refused: true } : { ...w, dirty: false };
        }
        await write(put, remove);
      }),
    merge: (changes, next) => locked(() => [...changes.snippets.map((r) => at("s", r.id)), ...changes.workspaces.map((r) => at("w", r.id))], () => merge(changes, next)),
  };

  async function merge(changes: PulledChanges, next: SyncState): Promise<void> {
    if (overtaken()) return;
    const put: Record<string, unknown> = {};
    const remove: string[] = [];
    const keepCopy = (s: StoredSnippet) => {
      const copy = copyOf(s);
      put[at("s", copy.id)] = copy;
      again = true; // it goes up in a second round
    };

    for (const r of changes.workspaces) put[at("w", r.id)] = workspaceFromWire(r, workspaces.get(r.id));
    if (changes.keepWorkspaceIds) {
      seen = new Set();
      const keep = new Set([personalId(), ...changes.keepWorkspaceIds, ...changes.workspaces.map((w) => w.id)]);
      const gone = new Set([...workspaces.values()].filter((w) => !keep.has(w.id) && !w.dirty).map((w) => w.id));
      gone.forEach((id) => remove.push(at("w", id)));
      for (const s of snippets.values()) {
        if (!gone.has(s.workspaceId)) continue;
        remove.push(at("s", s.id));
        if (s.dirty) keepCopy({ ...s, workspaceId: personalId() });
      }
    }

    for (const r of changes.snippets) {
      seen?.add(r.id);
      const key = at("s", r.id);
      const mine = snippets.get(r.id);
      const unsent = mine?.dirty ? mine : undefined;
      if (r.purged) {
        if (mine) remove.push(key);
        // Whoever deleted it for good didn't know about this edit.
        if (unsent && unsent.deletedAt === null) keepCopy(unsent);
      } else if (tombstones.has(r.id) || (unsent && unsent.updatedAt > r.updatedAt)) {
        continue; // ours is newer and goes up next
      } else {
        const theirs = fromWire(r, mine);
        if (mine && same(mine, theirs)) continue;
        put[key] = theirs;
        if (unsent && unsent.code !== r.code) keepCopy(unsent);
      }
    }
    put[`kura/${who()}/sync`] = { ...(position ?? { lastSyncedAt: null, entitlements: null }), ...next } satisfies SyncPosition;
    await write(put, remove);
  }

  /** One round against the server. Only one tab does this at a time; the others see its results in storage. */
  const round = (me: Person) =>
    withLock(`${kv.name}.sync`, async () => {
      const stored = (await kv.get([`kura/${me.id}/sync`]))[`kura/${me.id}/sync`] as SyncPosition | undefined;
      const start = stored?.userId === me.id ? { userId: me.id, cursor: stored.cursor, scope: stored.scope } : newSyncState(me.id);
      outdated = new Map();
      seen = start.cursor === 0 ? new Set() : null;
      // What goes up was collected before the token arrived. By then the session may be somebody else's.
      const check = async () => {
        if (overtaken() || (await auth?.user())?.id !== me.id) throw new Error("Another account is open now.");
      };
      const result = await syncOnce({ ...syncHost, call: (path, init) => call(path, init, check) }, start, clientId);
      await locked(() => [...outdated.keys()].map((id) => at("s", id)), async () => {
        if (overtaken()) return;
        const put: Record<string, unknown> = {};
        // The server had these already.
        for (const [id, s] of outdated) if (snippets.get(id)?.updatedAt === s.updatedAt) put[at("s", id)] = { ...s, dirty: false };
        // It sent everything it has, and these weren't there. They go up again rather than exist in one place only.
        for (const s of seen ? snippets.values() : []) {
          if (s.dirty || seen!.has(s.id) || outdated.has(s.id)) continue;
          put[at("s", s.id)] = { ...s, dirty: true };
          again = true;
        }
        put[`kura/${me.id}/sync`] = { ...result.state, lastSyncedAt: Date.now(), entitlements: result.entitlements } satisfies SyncPosition;
        await write(put);
      });
      if (!overtaken()) connect(result.realtime);
    });

  let running: Promise<void> | null = null;
  let again = false;
  /** Syncs now. Changes made while it runs go out in a second round. */
  function sync(): Promise<void> {
    if (!auth || !owner || expired || closed) return Promise.resolve();
    if (running) {
      if (overtaken()) return running.then(sync, sync);
      again = true;
      return running;
    }
    clearTimeout(timer);
    due = Infinity;
    const me = owner;
    syncOf = library;
    syncing = true;
    emit();
    running = (async () => {
      try {
        do {
          again = false;
          await round(me);
        } while (again && !overtaken());
        if (overtaken()) return;
        failures = 0;
        trouble = null;
      } catch (err) {
        if (overtaken()) return;
        failures++;
        if (err instanceof ApiError) trouble = { state: "error", message: err.status === 429 ? "KuraCode is busy. Your changes are safe here and go up in a few minutes." : `${err.message} Your changes are safe on this device.` };
        else if (storageTrouble) trouble = { state: "error", message: storageTrouble };
        else trouble = { state: "offline", message: null };
        throw err;
      } finally {
        syncing = false;
        running = null;
        emit();
        if (!expired) plan(failures ? Math.min(POLL_ALONE * 2 ** (failures - 1), POLL_LIVE) : socketLive ? POLL_LIVE : POLL_ALONE);
      }
    })();
    return running;
  }
  const quietly = () => void sync().catch(() => {});

  /** Syncs within `ms`, or sooner if something already asked for that. */
  function plan(ms: number): void {
    if (!live || closed || !owner || expired || Date.now() + ms >= due) return;
    clearTimeout(timer);
    due = Date.now() + ms;
    timer = setTimeout(() => {
      due = Infinity;
      if (globalThis.document?.visibilityState === "hidden" && ms > PUSH_DELAY) return; // picked up when the tab is looked at again
      quietly();
    }, ms);
    (timer as { unref?: () => void }).unref?.();
  }
  function changed(): void {
    if (running) again = true;
    else plan(PUSH_DELAY);
  }

  function connect(config: RealtimeConfig | null): void {
    if (!live || closed || (config && socket?.url === config.url && socket.topic === config.topic)) return;
    disconnect();
    if (!config) return;
    const { close } = connectRealtime(config, {
      onChange: (sender) => sender !== clientId && (running ? (again = true) : plan(PING_DELAY)),
      onStatus: (on) => {
        socketLive = on;
        emit();
        if (on) plan(PING_DELAY); // something may have changed while nobody was listening
      },
    });
    socket = { ...config, close };
  }
  function disconnect(): void {
    socket?.close();
    socket = null;
    socketLive = false;
    clearTimeout(timer);
    due = Infinity;
  }

  // ---- Who is signed in --------------------------------------------------------------------------------
  async function follow(): Promise<void> {
    if (!auth || closed || leaving) return;
    let user: Person | null;
    try {
      user = await auth.user();
    } catch {
      trouble = { state: "offline", message: null };
      emit();
      return plan(POLL_ALONE);
    }
    if (!user) {
      if (!owner || expired) return;
      expired = true;
      disconnect();
      return emit();
    }
    expired = false;
    sessions++;
    if (user.id !== owner?.id || user.name !== owner.name || user.email !== owner.email) await adopt(user);
    if (live) quietly();
  }

  async function adopt(user: Person): Promise<void> {
    // The same person under another id: the account was deleted and made anew. What is still here goes along.
    if (owner && owner.id !== user.id && owner.email && owner.email === user.email) await handOver(true);
    await withLock(`${kv.name}.library`, async () => {
      const all = await read();
      const put: Record<string, unknown> = { "kura/owner": user };
      const local = `kura/${LOCAL}/`;
      const along = new Map<string, any>(Object.entries(all).filter(([key, value]) => key.startsWith(local) && !key.startsWith(`${local}mail/`) && joins(user, value)).map(([key, value]) => [key.slice(local.length), value]));
      for (const [key, value] of along) {
        const to = `kura/${user.id}/${key}`;
        const there = all[to] as { updatedAt: number } | undefined;
        if (key.startsWith("w/") || key.startsWith("s/")) {
          if (there && there.updatedAt >= value.updatedAt) continue;
          // Personal space has another id in every account, and a workspace that stays here isn't there.
          const filed = key.startsWith("w/") || along.has(`w/${value.workspaceId}`);
          put[to] = { ...value, of: undefined, ...(!filed && { workspaceId: personalIdOf(user.id) }) };
        } else if (key !== "from") put[to] = value;
      }
      const known = [...mails].filter(([id, mail]) => id === user.id || mail === user.email).map(([id]) => `${local}mail/${id}`);
      await store(put, [...along.keys()].map((key) => local + key).concat(known));
      await read();
    });
    disconnect();
    trouble = null;
    failures = 0;
    emit();
  }

  async function signOut(keep: boolean): Promise<void> {
    if (!auth) return;
    const me = owner;
    // Give what is still waiting a chance to go up first.
    if (owner && !expired && liveStatus().pending > 0) await Promise.race([sync().catch(() => {}), new Promise((done) => setTimeout(done, 8_000))]);
    if (me && owner?.id !== me.id) return; // another tab was quicker, and the session may be somebody else's by now
    await leave(keep);
  }

  /**
   * Nothing goes up in between or afterwards: what still waits here would bring the account back. So this
   * holds the lock every sync needs, in all tabs. Other browsers are stopped by the server (`authenticate`).
   */
  async function eraseAccount(confirm: string): Promise<{ signInRemoved: boolean }> {
    return withLock(`${kv.name}.sync`, async () => {
      const answer = await call("/api/account", { method: "DELETE", body: { confirm } });
      await leave(true);
      return answer;
    });
  }

  async function leave(keep: boolean): Promise<void> {
    leaving = true;
    try {
      // The session goes first: another tab that saw the library change with the session still there would sign in again.
      await auth!.signOut();
      await handOver(keep);
    } finally {
      leaving = false;
    }
    disconnect();
    expired = false;
    trouble = null;
    emit();
  }

  /** Turns the account's library into the signed-out one: all of it, or only what the server doesn't have. */
  const handOver = (keep: boolean) =>
    withLock(`${kv.name}.library`, async () => {
      const all = await read();
      const left = owner;
      if (!left) return;
      const put: Record<string, unknown> = { "kura/owner": null, "kura/local/from": left.id };
      const remove = Object.keys(all).filter((k) => k.startsWith(`kura/${left.id}/`));
      // What somebody else has left here stays theirs.
      for (const [key, value] of from && from !== left.id ? Object.entries(all) : []) {
        const [, scope, kind, ...id] = key.split("/");
        if (scope !== LOCAL) continue;
        if (kind === "s" || kind === "w") put[key] = { ...(value as { of?: string }), of: (value as { of?: string }).of ?? from };
        else if (kind === "t") {
          put[`kura/${from}/t/${id.join("/")}`] = value;
          remove.push(key);
        }
      }
      const others = Object.keys(put).length;
      const home = personalIdOf(LOCAL);
      const stays = new Set([...workspaces.values()].filter((w) => !w.isPersonal && w.role === "owner" && (keep || w.dirty)).map((w) => w.id));
      for (const id of stays) put[`kura/${LOCAL}/w/${id}`] = { ...workspaces.get(id)!, shared: false, memberCount: 1 };
      for (const s of snippets.values()) {
        const mine = (workspaces.get(s.workspaceId)?.role ?? "owner") === "owner";
        if (!s.dirty && !(keep && mine)) continue;
        const id = mine ? s.id : newId(); // the original belongs to the team
        put[`kura/${LOCAL}/s/${id}`] = { ...s, id, workspaceId: stays.has(s.workspaceId) ? s.workspaceId : home };
      }
      if (left.email && Object.keys(put).length > others) put[`kura/${LOCAL}/mail/${left.id}`] = left.email;
      for (const [id, when] of tombstones) put[`kura/${LOCAL}/t/${id}`] = when;
      if (keep && active && stays.has(active)) put[`kura/${LOCAL}/active`] = active;
      await store(put, remove);
      await read();
    });

  // ---- Start ---------------------------------------------------------------------------------------------
  const start = (async () => {
    try {
      await withLock(`${kv.name}.library`, async () => {
        await migrate?.(kv);
        const all = await read();
        // Signing in or out moves the library in one save, then removes it from its old place. If the
        // browser stopped that halfway, the old place still has it.
        const me = owner;
        const moved = Object.keys(all).filter((key) => (me ? key.startsWith(`kura/${LOCAL}/`) && joins(me, all[key]) : from && key.startsWith(`kura/${from}/`)));
        await write(clientId ? {} : { "kura/client": newId() }, moved);
      });
      await expireTrash();
    } catch (err) {
      storageTrouble ??= "This browser couldn't open your library. Reload the page to try again.";
      console.error("KuraCode: the library couldn't be read", err);
    }
    ready = true;
    lists = null;
    emit();
    void follow();
  })();
  const onOnline = () => {
    trouble = null;
    void follow();
  };
  const onOffline = () => {
    trouble = { state: "offline", message: null };
    emit();
  };
  const onVisible = () => document.visibilityState === "visible" && plan(PING_DELAY);
  if (live) {
    globalThis.addEventListener?.("online", onOnline);
    globalThis.addEventListener?.("offline", onOffline);
    globalThis.document?.addEventListener("visibilitychange", onVisible);
  }
  auth?.onChange(() => void start.then(follow));

  return {
    ready: start,
    getState: () => state,
    subscribe: (l) => (listeners.add(l), () => void listeners.delete(l)),
    async close() {
      closed = true;
      disconnect();
      globalThis.removeEventListener?.("online", onOnline);
      globalThis.removeEventListener?.("offline", onOffline);
      globalThis.document?.removeEventListener("visibilitychange", onVisible);
      await running?.catch(() => {});
      channel?.close();
    },

    async addSnippets(drafts: SnippetDraft[]) {
      await start;
      const made = await locked(() => [], async () => {
        const list = drafts.map((d) => {
          const workspaceId = d.workspaceId ?? build().activeWorkspaceId;
          writable(workspaceId);
          return fromDraft(d, workspaceId);
        });
        await write(Object.fromEntries(list.map((s) => [at("s", s.id), s])));
        return list;
      });
      changed();
      return made;
    },
    updateSnippet: (id, patch) => editSnippets([id], () => patch),
    trashSnippets: (ids) => editSnippets(ids, () => ({ deletedAt: Date.now() })),
    restoreSnippets: (ids) => editSnippets(ids, () => ({ deletedAt: null })),
    retryUpload: (ids) => editSnippets(ids, () => ({})),
    async deleteForever(ids) {
      await locked(() => ids.map((id) => at("s", id)), async () => {
        const present = ids.filter((id) => snippets.has(id));
        present.forEach((id) => writable(snippets.get(id)!.workspaceId));
        await write(...removal(present));
      });
      changed();
    },
    async moveSnippets(ids, workspaceId) {
      await locked(() => ids.map((id) => at("s", id)), async () => {
        const to = workspaces.get(workspaceId);
        if (!to || to.deletedAt !== null) throw new Error("That workspace isn't there any more.");
        writable(workspaceId);
        const put: Record<string, unknown> = {};
        for (const id of ids) {
          const s = snippets.get(id);
          if (!s || s.workspaceId === workspaceId) continue;
          const source = workspaces.get(s.workspaceId);
          if (!to.shared && !source?.shared) {
            put[at("s", id)] = edited({ ...s, workspaceId }, s);
            continue;
          }
          // Teammates may hold the original, so it can't simply change owner.
          const copy = edited({ ...s, id: newId(), workspaceId });
          put[at("s", copy.id)] = copy;
          if (source?.role !== "viewer") put[at("s", id)] = edited({ ...s, deletedAt: Date.now() }, s);
        }
        await write(put);
      });
      changed();
    },

    async createWorkspace(name) {
      const now = Date.now();
      const w: StoredWorkspace = { id: newId(), name: name.trim() || "Untitled workspace", isPersonal: false, role: "owner", shared: false, memberCount: 1, createdAt: now, updatedAt: now, deletedAt: null, dirty: true };
      await locked(() => [], () => write({ [at("w", w.id)]: w, [`kura/${who()}/active`]: w.id }));
      changed();
      return w;
    },
    renameWorkspace: (id, name) => editWorkspace(id, { name: name.trim() || "Untitled workspace" }),
    deleteWorkspace: (id) => editWorkspace(id, { deletedAt: Date.now() }),
    restoreWorkspace: (id) => editWorkspace(id, { deletedAt: null }),
    setActiveWorkspace(id) {
      active = id;
      emit();
      void write({ [`kura/${who()}/active`]: id }).catch(() => {});
    },
    setPrefs(patch) {
      const next = { ...prefs, ...patch };
      void write({ "kura/prefs": next }).then(() => patch.trashDays && expireTrash()).catch(() => {});
    },

    async api<T>(path: string, init?: { method?: string; body?: unknown }): Promise<T> {
      // Inviting people to a workspace the server hasn't heard of yet would fail.
      if (path.startsWith("/api/workspaces/") && [...workspaces.values()].some((w) => w.dirty)) await sync();
      return call(path, init);
    },
    async syncNow() {
      await start;
      await follow();
      await (running && !overtaken() ? running : sync());
    },
    signOut,
    eraseAccount,
  };
}

const signedOut = (err: unknown): boolean => err instanceof ApiError && err.status === 401;
const FIELDS = ["workspaceId", "title", "code", "language", "note", "pinned", "domain", "sourceUrl", "pageTitle", "heading", "origin", "updatedAt", "deletedAt", "dirty", "localOnly", "raw"] as const satisfies ReadonlyArray<keyof StoredSnippet>;
const same = (a: StoredSnippet, b: StoredSnippet): boolean => FIELDS.every((k) => a[k] === b[k]) && a.tags.join("\n") === b.tags.join("\n");
