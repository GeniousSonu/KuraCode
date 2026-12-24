import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { languageName, normalizeLanguage } from "@kuracode/config/highlight";
import { UiContext, activeWorkspace, canEdit, explain, useLibrary, useUi, type DialogState, type Ui } from "./context.ts";
import { Detail } from "./Detail.tsx";
import { Dialogs } from "./dialogs.tsx";
import { EDIT, takeEdit } from "./drafts.ts";
import { Icon, Logo } from "./icons.tsx";
import { List } from "./List.tsx";
import { LiveBadge, Sidebar, WorkspaceMenu } from "./Navigation.tsx";
import { Button, IconButton, Menu } from "./parts.tsx";
import { hasFilter, inView, matches, parseQuery, sortSnippets, toggleFilter, type View } from "./search.ts";
import { MOD, count } from "./text.ts";
import type { LibraryHost, Snippet, SnippetDraft } from "./types.ts";

export type InitialAction = { kind: "open"; snippetId: string } | { kind: "compose"; draft?: SnippetDraft } | { kind: "join"; code: string } | { kind: "account" };

const VIEW_NAMES: Record<View, string> = { all: "All snippets", pinned: "Pinned", untagged: "Untagged", trash: "Trash" };

/** three: sidebar, list, snippet. two: list, snippet. one: a phone, the popup or the side panel. */
type Layout = "three" | "two" | "one";
function useLayout(surface: LibraryHost["surface"]): Layout {
  const pick = (): Layout => (surface === "popup" || innerWidth < 720 ? "one" : innerWidth >= 1080 ? "three" : "two");
  const [layout, setLayout] = useState(pick);
  useEffect(() => {
    const update = () => setLayout(pick());
    addEventListener("resize", update);
    return () => removeEventListener("resize", update);
  });
  return layout;
}

const isTyping = (t: EventTarget | null): boolean => t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));

export function LibraryApp({ host, initialAction }: { host: LibraryHost; initialAction?: InitialAction }) {
  const state = useLibrary(host);
  const layout = useLayout(host.surface);
  const [view, setView] = useState<View>("all");
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [dialog, setDialog] = useState<DialogState | null>(null);
  const [toast, setToast] = useState<{ id: number; message: string; action?: { label: string; run: () => void } } | null>(null);
  const [touch] = useState(() => matchMedia("(pointer: coarse)").matches);
  const search = useRef<HTMLInputElement>(null);
  const lastChecked = useRef<string | null>(null);

  const workspace = activeWorkspace(state);
  const editable = canEdit(state, workspace.id);

  // ---- What is on screen -------------------------------------------------------------------
  const inWorkspace = useMemo(() => state.snippets.filter((s) => s.workspaceId === workspace.id), [state.snippets, workspace.id]);
  const parsed = useMemo(() => parseQuery(query), [query]);
  // Typing stays instant; the list catches up when the browser has a moment.
  const deferred = useDeferredValue(parsed);
  const items = useMemo(() => sortSnippets(inWorkspace.filter((s) => inView(s, view) && matches(s, deferred)), state.prefs.sort, view), [inWorkspace, view, deferred, state.prefs.sort]);
  const selected = items.find((s) => s.id === selectedId) ?? (layout === "one" ? undefined : items[0]);
  const chosen = useMemo(() => items.filter((s) => checked.has(s.id)), [items, checked]);

  useEffect(() => setChecked(new Set()), [workspace.id, view]);
  useEffect(() => setEditing(false), [selected?.id]);
  useEffect(() => {
    if (layout === "one" && detailOpen && !selected) setDetailOpen(false); // it was deleted or filtered away
  }, [layout, detailOpen, selected]);

  // ---- Actions -------------------------------------------------------------------------------
  const notify = useCallback<Ui["notify"]>((message, action) => setToast({ id: Date.now(), message, action }), []);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), toast.action ? 8_000 : 3_500);
    return () => clearTimeout(t);
  }, [toast]);

  const ui = useMemo<Ui>(() => {
    const attempt: Ui["attempt"] = async (work, done) => {
      try {
        await work();
        if (done) notify(done);
        return true;
      } catch (err) {
        notify(explain(err));
        return false;
      }
    };
    return {
      host, state, notify, attempt,
      open: setDialog,
      copy: async (text, what = "Copied") => {
        try {
          await host.copyText(text);
          notify(what);
          return true;
        } catch {
          notify("Your browser blocked copying. Select the code and copy it yourself.");
          return false;
        }
      },
      trash: (list) => {
        const ids = list.map((s) => s.id);
        void attempt(() => host.trashSnippets(ids)).then((ok) => {
          if (ok) notify(list.length === 1 ? "Moved to trash" : `${count(list.length, "snippet")} moved to trash`, { label: "Undo", run: () => void attempt(() => host.restoreSnippets(ids)) });
        });
        setChecked(new Set());
      },
      deleteForever: (list) =>
        setDialog({
          kind: "confirm",
          title: list.length === 1 ? "Delete this snippet forever?" : `Delete ${count(list.length, "snippet")} forever?`,
          body: `${list.length === 1 ? `“${list[0].title}” is` : "They are"} removed from this device${state.account ? " and every device signed in to your account" : ""}. This can't be undone.`,
          action: "Delete forever",
          run: async () => {
            await attempt(() => host.deleteForever(list.map((s) => s.id)), list.length === 1 ? "Deleted" : `${count(list.length, "snippet")} deleted`);
          },
        }),
      reveal: (s) => {
        if (s.workspaceId !== state.activeWorkspaceId) host.setActiveWorkspace(s.workspaceId);
        setView(s.deletedAt === null ? "all" : "trash");
        setQuery("");
        setSelectedId(s.id);
        setDetailOpen(true);
      },
    };
  }, [host, state, notify]);

  const openSnippet = (s: Snippet) => {
    setSelectedId(s.id);
    setDetailOpen(true);
  };
  const check = (s: Snippet, range: boolean) => {
    setChecked((prev) => {
      const next = new Set(prev);
      const from = items.findIndex((x) => x.id === lastChecked.current);
      const to = items.findIndex((x) => x.id === s.id);
      if (range && from >= 0) items.slice(Math.min(from, to), Math.max(from, to) + 1).forEach((x) => next.add(x.id));
      else if (!next.delete(s.id)) next.add(s.id);
      return next;
    });
    lastChecked.current = s.id;
  };
  const compose = (draft?: SnippetDraft) => (editable ? setDialog({ kind: "compose", draft }) : notify("You can only view this workspace. Switch to another one to add snippets."));

  // ---- Start -----------------------------------------------------------------------------------
  const started = useRef(false);
  useEffect(() => {
    if (!state.ready || started.current) return;
    started.current = true;
    if (host.surface !== "web") search.current?.focus();
    if (!initialAction) return;
    if (initialAction.kind === "open") {
      const s = state.snippets.find((x) => x.id === initialAction.snippetId);
      if (s) ui.reveal(s);
    } else if (initialAction.kind === "compose") compose(initialAction.draft);
    else setDialog(initialAction);
  }, [state.ready]);

  // An edit that was open when a popup or tab closed.
  useEffect(() => {
    if (!state.ready) return;
    const finish = () => {
      const edit = takeEdit();
      if (!edit) return;
      const s = host.getState().snippets.find((x) => x.id === edit.id);
      if (s?.code !== edit.code) void ui.attempt(() => (s ? host.updateSnippet(s.id, { code: edit.code }) : host.addSnippets([{ code: edit.code }])), "Saved the edit you had open");
    };
    const onStorage = (e: StorageEvent) => e.key === EDIT && e.newValue && finish();
    finish();
    addEventListener("storage", onStorage);
    return () => removeEventListener("storage", onStorage);
  }, [state.ready]);

  // ---- Keyboard (docs: packages/home/src/data/shortcuts.ts) ---------------------------------------
  const onKey = (e: KeyboardEvent) => {
    if (e.defaultPrevented || document.querySelector("dialog[open]")) return;
    const mod = e.ctrlKey || e.metaKey;
    if (mod && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "k") {
      e.preventDefault();
      return setDialog({ kind: "palette" });
    }
    if (mod && e.key === ",") {
      e.preventDefault();
      return setDialog({ kind: "settings" });
    }
    const typing = isTyping(e.target);
    const inSearch = e.target === search.current;
    if (e.key === "Escape") {
      if (inSearch && query) setQuery("");
      else if (inSearch) search.current?.blur();
      else if (typing) return;
      else if (checked.size) setChecked(new Set());
      else if (layout === "one" && detailOpen) setDetailOpen(false);
      else if (query) setQuery("");
      else return;
      return e.preventDefault();
    }
    if (mod || e.altKey || (typing && !(inSearch && /^(Arrow(Up|Down)|Enter)$/.test(e.key)))) return;

    const at = items.findIndex((s) => s.id === selected?.id);
    const move = (step: number) => {
      const next = items[Math.max(0, Math.min(items.length - 1, at + step))];
      if (!next) return;
      setSelectedId(next.id);
      if (!inSearch) requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-row="${CSS.escape(next.id)}"]`)?.focus({ preventScroll: true }));
    };
    const targets = chosen.length ? chosen : selected ? [selected] : [];
    const one = selected;
    const writable = one && one.deletedAt === null && canEdit(state, one.workspaceId);
    const run: Record<string, (() => void) | false | undefined> = {
      ArrowDown: () => move(at < 0 ? 0 : 1),
      ArrowUp: () => move(-1),
      j: () => move(1),
      k: () => move(-1),
      // On a focused button Enter already does the right thing.
      Enter: one && (inSearch || !(e.target instanceof HTMLButtonElement)) && (() => openSnippet(one)),
      "/": () => search.current?.focus(),
      n: () => compose(),
      "?": () => setDialog({ kind: "shortcuts" }),
      c: targets.length > 0 && (() => void ui.copy(targets.map((s) => s.code).join("\n\n"), targets.length > 1 ? `${count(targets.length, "snippet")} copied` : undefined)),
      s: one && (() => setDialog({ kind: "share", snippet: one })),
      x: one && (() => check(one, false)),
      e: writable && (() => { openSnippet(one); setEditing(true); }),
      p: writable && (() => void ui.attempt(() => host.updateSnippet(one.id, { pinned: !one.pinned }))),
      Delete: targets.length > 0 && editable && (() => (view === "trash" ? ui.deleteForever(targets) : ui.trash(targets))),
    };
    run.Backspace = run.Delete;
    const action = run[e.key.length === 1 ? e.key.toLowerCase() : e.key];
    if (!action) return;
    e.preventDefault();
    action();
  };
  const latestKey = useRef(onKey);
  latestKey.current = onKey;
  useEffect(() => {
    const handler = (e: KeyboardEvent) => latestKey.current(e);
    addEventListener("keydown", handler);
    return () => removeEventListener("keydown", handler);
  }, []);

  // ---- Files dropped anywhere are an import --------------------------------------------------------
  const [dropping, setDropping] = useState(false);
  const hasFiles = (e: React.DragEvent) => e.dataTransfer.types.includes("Files");

  // ---- Render ----------------------------------------------------------------------------------------
  const filters = (["tag", "lang", "from"] as const).flatMap((key) => parsed[key].map((value) => ({ key, value })));
  const showList = layout !== "one" || !detailOpen || !selected;
  const showDetail = layout !== "one" || (detailOpen && selected);
  // With one pane on screen, the list is the main content while it shows.
  const ListPane = layout === "one" ? "main" : "section";
  const nav = { view, setView: (v: View) => { setView(v); setDetailOpen(false); }, query, setQuery, inWorkspace };

  const header = (
    <header className="k-listhead">
      {layout !== "three" && (
        <div className="k-topbar">
          <Logo size={24} />
          <WorkspaceMenu />
          <span className="k-toolbar-space" />
          <LiveBadge compact />
          {host.openSidePanel && <IconButton icon="panel" label="Open in the side panel" onClick={() => void ui.attempt(() => host.openSidePanel!())} />}
          <AppMenu />
        </div>
      )}
      <div className="k-searchrow">
        <div className="k-search">
          <Icon name="search" />
          <input ref={search} type="search" aria-label="Search snippets" placeholder={`Search ${workspace.isPersonal ? "your snippets" : workspace.name}`} value={query} onChange={(e) => setQuery(e.target.value)} spellCheck={false} autoComplete="off" />
          {query ? <IconButton icon="close" label="Clear search" onClick={() => { setQuery(""); search.current?.focus(); }} /> : !touch && <kbd aria-hidden="true">/</kbd>}
        </div>
        {editable && <Button className="k-new" icon="plus" onClick={() => compose()} title="New snippet (N)">New</Button>}
      </div>
      {layout === "three" ? (
        <div className="k-viewrow">
          <h1>{VIEW_NAMES[view]}</h1>
          <span className="k-muted" role="status">{items.length.toLocaleString()}</span>
          <span className="k-toolbar-space" />
          {view === "trash" ? items.length > 0 && editable && <Button variant="ghost" onClick={() => ui.deleteForever(items)}>Empty trash</Button> : <SortMenu />}
        </div>
      ) : (
        <Chips {...nav} count={items.length} onEmptyTrash={view === "trash" && items.length > 0 && editable ? () => ui.deleteForever(items) : undefined} />
      )}
      {layout === "three" && filters.length > 0 && (
        <div className="k-filters">
          {filters.map(({ key, value }) => (
            <button key={key + value} type="button" className="k-filter" onClick={() => setQuery(toggleFilter(query, key, value))} title="Remove this filter">
              {key === "tag" ? `#${value}` : key === "lang" ? languageName(value) : `from ${value}`}<Icon name="close" size={10} />
            </button>
          ))}
        </div>
      )}
      {checked.size > 0 && (
        <div className="k-bulk" role="toolbar" aria-label="Selected snippets">
          <strong>{checked.size} selected</strong>
          <span className="k-toolbar-space" />
          <IconButton icon="copy" label="Copy" onClick={() => void ui.copy(chosen.map((s) => s.code).join("\n\n"), `${count(chosen.length, "snippet")} copied`)} />
          {editable && view !== "trash" && <IconButton icon="tag" label="Add tags" onClick={() => setDialog({ kind: "tag", snippets: chosen })} />}
          {view !== "trash" && <IconButton icon="folder" label="Move or copy" onClick={() => setDialog({ kind: "move", snippets: chosen })} />}
          <IconButton icon="download" label="Export" onClick={() => setDialog({ kind: "export", snippets: chosen, name: workspace.name })} />
          {editable && (view === "trash" ? <IconButton icon="restore" label="Restore" onClick={() => { void ui.attempt(() => host.restoreSnippets(chosen.map((s) => s.id)), "Restored"); setChecked(new Set()); }} /> : <IconButton icon="trash" label="Move to trash" onClick={() => ui.trash(chosen)} />)}
          <IconButton icon="close" label="Clear selection" onClick={() => setChecked(new Set())} />
        </div>
      )}
      {state.storageError && (
        <div className="k-storage" role="alert">
          <Icon name="warning" />
          <span>{state.storageError}</span>
          <Button onClick={() => setDialog({ kind: "export", snippets: state.snippets.filter((s) => s.deletedAt === null), name: "Everything" })}>Export</Button>
        </div>
      )}
    </header>
  );

  return (
    <UiContext.Provider value={ui}>
      <div
        className="kura" data-theme={state.prefs.theme} data-layout={layout} data-surface={host.surface}
        onDragEnter={(e) => hasFiles(e) && setDropping(true)}
        onDragOver={(e) => hasFiles(e) && e.preventDefault()}
        onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node | null) && setDropping(false)}
        onDrop={(e) => {
          if (!hasFiles(e)) return;
          e.preventDefault();
          setDropping(false);
          setDialog({ kind: "import", files: [...e.dataTransfer.files] });
        }}
      >
        {layout === "three" && <Sidebar {...nav} />}
        {showList && (
          <ListPane className="k-listpane" aria-label={VIEW_NAMES[view]}>
            {layout !== "three" && <h1 className="k-sr">{VIEW_NAMES[view]}</h1>}
            {header}
            {!state.ready ? <Skeleton /> : items.length > 0 ? (
              <List items={items} words={deferred.words} selectedId={selected && (layout !== "one" || selectedId) ? selected.id : null} checked={checked} rowHeight={touch ? 88 : 76} onOpen={openSnippet} onCheck={check} />
            ) : (
              <Empty view={view} searching={query.trim() !== ""} total={inWorkspace.filter((s) => s.deletedAt === null).length} workspaceName={workspace.name} editable={editable} onClear={() => setQuery("")} />
            )}
          </ListPane>
        )}
        {showDetail && (
          <main className="k-detailpane">
            {selected ? <Detail key={selected.id} snippet={selected} editing={editing} setEditing={setEditing} onBack={layout === "one" ? () => setDetailOpen(false) : undefined} /> : state.ready && <div className="k-nothing"><Logo size={56} /><p>{state.snippets.length ? "Pick a snippet to see it here." : "Your code will show up here."}</p></div>}
          </main>
        )}
        {dropping && <div className="k-drop" aria-hidden="true"><Icon name="upload" size={28} />Drop files to import them</div>}
        <Dialogs dialog={dialog} close={() => setDialog(null)} />
        <div className="k-toasts" role="status" aria-live="polite">
          {toast && (
            <div className="k-toast" key={toast.id}>
              <span>{toast.message}</span>
              {toast.action && <button type="button" onClick={() => { toast.action!.run(); setToast(null); }}>{toast.action.label}</button>}
            </div>
          )}
        </div>
      </div>
    </UiContext.Provider>
  );

  function SortMenu() {
    const { sort } = state.prefs;
    const set = (value: typeof sort) => () => host.setPrefs({ sort: value });
    return (
      <Menu label="Sort" align="end" button={<><Icon name="sort" size={14} />{{ recent: "Newest", oldest: "Oldest", title: "Title" }[sort]}</>}
        items={[{ label: "Newest first", checked: sort === "recent", onSelect: set("recent") }, { label: "Oldest first", checked: sort === "oldest", onSelect: set("oldest") }, { label: "Title", checked: sort === "title", onSelect: set("title") }]} />
    );
  }

  function AppMenu() {
    const active = state.snippets.filter((s) => s.deletedAt === null);
    return (
      <Menu label="Menu" align="end" className="k-menu-icononly" button={<Icon name="more" />}
        items={[
          { label: state.account ? "Account and sync" : "Sign in to sync", icon: "user", onSelect: () => setDialog({ kind: "account" }) },
          "line",
          { label: "Import…", icon: "upload", onSelect: () => setDialog({ kind: "import" }) },
          active.length > 0 && { label: "Export…", icon: "download", onSelect: () => setDialog({ kind: "export", snippets: active.filter((s) => s.workspaceId === workspace.id), name: workspace.name }) },
          "line",
          host.openInTab && { label: "Open in a tab", icon: "external", onSelect: host.openInTab },
          { label: "Commands", icon: "search", hint: `${MOD}K`, onSelect: () => setDialog({ kind: "palette" }) },
          { label: "Keyboard shortcuts", icon: "keyboard", hint: "?", onSelect: () => setDialog({ kind: "shortcuts" }) },
          { label: "Settings", icon: "settings", hint: `${MOD},`, onSelect: () => setDialog({ kind: "settings" }) },
        ]} />
    );
  }
}

function Chips({ view, setView, query, setQuery, inWorkspace, count: shown, onEmptyTrash }: { view: View; setView: (v: View) => void; query: string; setQuery: (q: string) => void; inWorkspace: Snippet[]; count: number; onEmptyTrash?: () => void }) {
  const live = inWorkspace.filter((s) => s.deletedAt === null);
  const languages = new Map<string, number>();
  for (const s of live) languages.set(normalizeLanguage(s.language), (languages.get(normalizeLanguage(s.language)) ?? 0) + 1);
  const top = [...languages].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([l]) => l);
  const pinned = live.some((s) => s.pinned);
  return (
    <div className="k-chips" role="toolbar" aria-label="Filter">
      {(["all", ...(pinned ? ["pinned" as const] : []), "untagged", "trash"] as View[]).map((v) => (
        <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)}>
          {v === "all" ? "All" : VIEW_NAMES[v]}{view === v && <span className="k-chip-count">{shown}</span>}
        </button>
      ))}
      {onEmptyTrash && <button type="button" className="k-danger" onClick={onEmptyTrash}>Empty trash</button>}
      {view !== "trash" && top.length > 1 && <i aria-hidden="true" />}
      {view !== "trash" && top.length > 1 && top.map((l) => (
        <button key={l} type="button" aria-pressed={hasFilter(query, "lang", l)} onClick={() => setQuery(toggleFilter(query, "lang", l))}>{languageName(l)}</button>
      ))}
    </div>
  );
}

const Skeleton = () => (
  <div className="k-skeleton" role="status" aria-label="Loading your snippets">
    {Array.from({ length: 7 }, (_, i) => <div key={i}><span /><span /><span /></div>)}
  </div>
);

function Empty({ view, searching, total, workspaceName, editable, onClear }: { view: View; searching: boolean; total: number; workspaceName: string; editable: boolean; onClear: () => void }) {
  const ui = useUi();
  if (searching) return <div className="k-empty"><h2>Nothing matches</h2><p>Search looks at titles, code, tags, notes and sources. Every word has to match.</p><Button onClick={onClear}>Clear search</Button></div>;
  if (view === "trash") return <div className="k-empty"><h2>The trash is empty</h2><p>Deleted snippets wait here for {count(ui.state.prefs.trashDays, "day")} before they are gone for good.</p></div>;
  if (view === "pinned") return <div className="k-empty"><h2>Nothing pinned</h2><p>Pin the snippets you reach for every day. They stay at the top of every list.</p></div>;
  if (view === "untagged" && total > 0) return <div className="k-empty"><h2>Everything is tagged</h2><p>Snippets without tags show up here so you can sort them later.</p></div>;
  if (!editable) return <div className="k-empty"><h2>Nothing in {workspaceName} yet</h2><p>You can view this workspace. Snippets show up here as soon as an editor adds one.</p></div>;
  return (
    <div className="k-empty k-first">
      <h2>{total === 0 && ui.state.workspaces.length > 1 ? `Nothing in ${workspaceName} yet` : "Keep the code you'll need again"}</h2>
      <ol>
        <li><b>On any page</b>, press Save on a code block, or select code and press <kbd>{MOD === "⌘" ? "⌘⇧S" : "Ctrl+Shift+S"}</kbd>.</li>
        <li><b>From your clipboard</b>, paste it into a new snippet. The language and title fill themselves in.</li>
        <li><b>From files</b>, drop them here: code, Markdown, VS Code snippets or a KuraCode export.</li>
      </ol>
      <div className="k-empty-actions">
        <Button variant="primary" icon="plus" onClick={() => ui.open({ kind: "compose" })}>New snippet</Button>
        <Button icon="upload" onClick={() => ui.open({ kind: "import" })}>Import</Button>
        {ui.host.surface === "web" && <Button variant="ghost" icon="external" onClick={() => ui.host.openUrl(`${ui.host.appUrl}/download`)}>Get the extension</Button>}
      </div>
      <p className="k-muted">Everything is saved on this device. No account needed.</p>
    </div>
  );
}
