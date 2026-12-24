import { useState } from "react";
import { languageName, normalizeLanguage } from "@kuracode/config/highlight";
import { Language } from "./code.tsx";
import { activeWorkspace, useUi } from "./context.ts";
import { Icon, Logo, type IconName } from "./icons.tsx";
import { IconButton, Menu, type MenuEntry } from "./parts.tsx";
import { hasFilter, toggleFilter, type View } from "./search.ts";
import { MOD, agoText, count } from "./text.ts";
import type { LiveStatus, Snippet } from "./types.ts";

const VIEWS: Array<[View, string, IconName]> = [["all", "All snippets", "all"], ["pinned", "Pinned", "pin"], ["untagged", "Untagged", "untagged"], ["trash", "Trash", "trash"]];
const SHOWN = 10;

export function Sidebar({ view, setView, query, setQuery, inWorkspace }: { view: View; setView: (v: View) => void; query: string; setQuery: (q: string) => void; inWorkspace: Snippet[] }) {
  const { state, open } = useUi();
  const [allTags, setAllTags] = useState(false);
  const live = inWorkspace.filter((s) => s.deletedAt === null);
  const counts: Record<View, number> = { all: live.length, pinned: live.filter((s) => s.pinned).length, untagged: live.filter((s) => s.tags.length === 0).length, trash: inWorkspace.length - live.length };
  const tally = (values: string[]) => {
    const n = new Map<string, number>();
    for (const v of values) n.set(v, (n.get(v) ?? 0) + 1);
    return [...n].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  };
  const tags = tally(live.flatMap((s) => s.tags));
  const languages = tally(live.map((s) => normalizeLanguage(s.language)));
  const filter = (key: "tag" | "lang", value: string) => {
    if (view === "trash") setView("all");
    setQuery(toggleFilter(query, key, value));
  };
  return (
    <nav className="k-sidebar" aria-label="Library">
      <div className="k-brand"><Logo size={24} /><span>KuraCode</span></div>
      <WorkspaceMenu wide />
      <div className="k-sidebar-scroll">
        <ul>
          {VIEWS.map(([id, label, icon]) => (
            <li key={id}>
              <button type="button" aria-current={view === id ? "page" : undefined} onClick={() => setView(id)}><Icon name={icon} />{label}<span className="k-count">{counts[id] || ""}</span></button>
            </li>
          ))}
        </ul>
        {tags.length > 0 && (
          <section>
            <h2>Tags</h2>
            <ul>
              {tags.slice(0, allTags ? undefined : SHOWN).map(([tag, n]) => (
                <li key={tag}><button type="button" aria-pressed={hasFilter(query, "tag", tag)} onClick={() => filter("tag", tag)}><span className="k-hash" aria-hidden="true">#</span><span className="k-ellipsis">{tag}</span><span className="k-count">{n}</span></button></li>
              ))}
            </ul>
            {tags.length > SHOWN && <button type="button" className="k-more" onClick={() => setAllTags(!allTags)}>{allTags ? "Show fewer" : `Show all ${tags.length}`}</button>}
          </section>
        )}
        {languages.length > 1 && (
          <section>
            <h2>Languages</h2>
            <ul>
              {languages.slice(0, 12).map(([l, n]) => (
                <li key={l}><button type="button" aria-label={`${languageName(l)}, ${n}`} aria-pressed={hasFilter(query, "lang", l)} onClick={() => filter("lang", l)}><Language id={l} /><span className="k-count">{n}</span></button></li>
              ))}
            </ul>
          </section>
        )}
      </div>
      <div className="k-sidebar-foot">
        <LiveBadge />
        <div className="k-sidebar-tools">
          <button type="button" className="k-account" onClick={() => open({ kind: "account" })}>
            {state.account ? <><span className="k-avatar" aria-hidden="true">{(state.account.name || state.account.email || "?")[0].toUpperCase()}</span><span className="k-ellipsis">{state.account.name || state.account.email}</span></> : <><Icon name="user" />Sign in</>}
          </button>
          <IconButton icon="search" label="Commands" hint={`${MOD}K`} onClick={() => open({ kind: "palette" })} />
          <IconButton icon="upload" label="Import" onClick={() => open({ kind: "import" })} />
          <IconButton icon="settings" label="Settings" hint={`${MOD},`} onClick={() => open({ kind: "settings" })} />
        </div>
      </div>
    </nav>
  );
}

export function WorkspaceMenu({ wide = false }: { wide?: boolean }) {
  const { host, state, open, attempt, notify } = useUi();
  const current = activeWorkspace(state);
  const live = state.workspaces.filter((w) => !w.deletedAt).sort((a, b) => Number(b.isPersonal) - Number(a.isPersonal) || a.name.localeCompare(b.name));
  const deleted = state.workspaces.filter((w) => w.deletedAt && w.role === "owner" && !w.isPersonal);
  const manages = current.role === "owner" || current.role === "admin";
  const items: MenuEntry[] = [
    { heading: "Workspaces" },
    ...live.map((w) => ({ label: w.shared ? `${w.name} (${count(w.memberCount, "person", "people")})` : w.name, checked: w.id === current.id, onSelect: () => host.setActiveWorkspace(w.id) })),
    "line",
    !current.isPersonal && { label: current.shared ? "People" : "Invite people", icon: "team" as const, onSelect: () => open({ kind: "members", workspace: current }) },
    !current.isPersonal && manages && { label: "Rename", icon: "edit" as const, onSelect: () => open({ kind: "workspace", rename: current }) },
    !current.isPersonal && current.role === "owner" && {
      label: "Delete workspace", icon: "trash" as const, danger: true,
      onSelect: () => open({
        kind: "confirm", title: `Delete “${current.name}”?`, action: "Delete workspace",
        body: `It and its ${count(state.snippets.filter((s) => s.workspaceId === current.id && !s.deletedAt).length, "snippet")} disappear${current.shared ? " for everyone in it" : " from all your devices"}. You can restore it from this menu afterwards.`,
        run: async () => { if (await attempt(() => host.deleteWorkspace(current.id))) notify(`Deleted “${current.name}”`, { label: "Undo", run: () => void attempt(() => host.restoreWorkspace(current.id)) }); },
      }),
    },
    !current.isPersonal && "line",
    { label: "New workspace", icon: "plus", onSelect: () => open({ kind: "workspace" }) },
    { label: "Join with a link or code", icon: "link", onSelect: () => open({ kind: "join" }) },
    ...(deleted.length ? [{ heading: "Deleted" }, ...deleted.map((w) => ({ label: `Restore ${w.name}`, icon: "restore" as const, onSelect: () => void attempt(() => host.restoreWorkspace(w.id), `Restored “${w.name}”`) }))] : []),
  ];
  return (
    <Menu
      label={`Workspace: ${current.name}`} className={wide ? "k-ws k-ws-wide" : "k-ws"} items={items}
      button={<>{wide && <Icon name={current.shared ? "team" : current.isPersonal ? "user" : "folder"} />}<span className="k-ellipsis">{current.name}</span>{current.role === "viewer" && <span className="k-pill">View only</span>}<Icon name="updown" size={14} /></>}
    />
  );
}

export function liveText(live: LiveStatus): { label: string; detail: string } {
  const last = live.lastSyncedAt ? `Last synced ${agoText(live.lastSyncedAt)}.` : "";
  const waiting = live.pending > 0 ? ` ${count(live.pending, "change")} waiting to upload.` : "";
  switch (live.state) {
    case "local": return { label: "On this device", detail: "Your snippets are saved on this device only." };
    case "connecting": return { label: "Connecting", detail: "Getting your snippets from your account." };
    case "syncing": return { label: "Syncing", detail: `Uploading and downloading changes.${waiting}` };
    case "live": return { label: "Live", detail: `Changes on your other devices show up here within seconds. ${last}` };
    case "synced": return { label: "Synced", detail: `${last} Live updates aren't available right now, so KuraCode checks every half minute.${waiting}` };
    case "offline": return { label: "Offline", detail: live.message ?? `Everything keeps working.${waiting}` };
    case "paused": return { label: "Sync paused", detail: live.message ?? "Live sync is paused. Everything on this device keeps working." };
    case "expired": return { label: "Sign in again", detail: `Your sign-in ended, so sync has stopped. Everything on this device is still here.${waiting}` };
    case "error": return { label: "Sync problem", detail: live.message ?? "Syncing failed. KuraCode keeps trying." };
  }
}

/** Always the truth: it renders LiveStatus and nothing else. */
export function LiveBadge({ compact = false }: { compact?: boolean }) {
  const { state, open } = useUi();
  const { label, detail } = liveText(state.live);
  const pending = state.live.state !== "local" && state.live.pending > 0 ? state.live.pending : 0;
  return (
    <button type="button" className="k-live" data-state={state.live.state} data-compact={compact || undefined} title={detail} aria-label={`${label}. ${detail}`} onClick={() => open({ kind: "account" })}>
      <i aria-hidden="true" />
      <span>{label}</span>
      {pending > 0 && <span className="k-pill">{pending}</span>}
    </button>
  );
}
