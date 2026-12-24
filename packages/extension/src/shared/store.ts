/** The library in chrome.storage.local, one key per record, and the move from what versions before 0.10 stored. */
import { upgrade, type KeyValue, type Person } from "@kuracode/ui/engine";
import { saveInlineSettings } from "./inline-settings.ts";

const area = () => chrome.storage.local;

export const chromeKv: KeyValue = {
  name: "kuracode",
  all: () => area().get(null),
  get: (keys) => area().get(keys),
  async write(put, remove) {
    if (Object.keys(put).length) await area().set(put);
    const gone = remove.filter((key) => !(key in put));
    if (gone.length) await area().remove(gone);
  },
};

const OLD = {
  snippets: "kuracode.snippets.v1",
  workspaces: "kuracode.workspaces.v1",
  purged: "kuracode.purged.v1",
  active: "kuracode.active_workspace.v1",
  sync: "kuracode.sync_state.v2",
  clipboard: "kuracode.clipboard_items",
} as const;
/** Written by old versions, of no use to this one. */
const LEFTOVERS = ["kuracode.sync_status.v1", "kuracode.invites.v1", "kuracode.full_pull_done.v1", "kuracode.update_badge_dismissed", "kuracode.last_seen_version", "kuracode.groups.v1", "kuracode.settings.v1", "kuracode.prefs.v2"];

const list = (v: unknown): any[] => (Array.isArray(v) ? v : []);

export async function moveOldLibrary(kv: KeyValue): Promise<void> {
  const old = await area().get([...Object.values(OLD), "kuracode.settings.v1", "kuracode.auth_session.v1"]);
  if (!Object.values(OLD).some((key) => key in old)) return;
  const user = (old["kuracode.auth_session.v1"] as { user?: Person } | undefined)?.user;
  const settings = (old["kuracode.settings.v1"] ?? {}) as { wrapLines?: boolean; tabSize?: number; lineNumbers?: boolean; omitSourcePage?: boolean };
  // Before snippets there was a clipboard history. What people pinned there, or hadn't lost yet, is still theirs.
  const clips = list(old[OLD.clipboard])
    .filter((c) => c && typeof c.text === "string" && c.text.trim() && (c.pinned || !(c.expiresAt <= Date.now())))
    .map((c) => ({ id: `snip_mig_${String(c.id).replace(/^clip_/, "")}`, code: c.text, pinned: c.pinned, createdAt: c.capturedAt, updatedAt: c.capturedAt, sourceUrl: c.sourceUrl, domain: c.sourceDomain }));
  await upgrade(kv, {
    snippets: [...list(old[OLD.snippets]), ...clips],
    workspaces: old[OLD.workspaces],
    purged: old[OLD.purged],
    activeWorkspaceId: old[OLD.active],
    owner: user?.id ? { id: user.id, name: user.name ?? "", email: user.email ?? "" } : null,
    uploadedAt: (old[OLD.sync] as { userId?: string; lastPushedAt?: number } | undefined)?.userId === user?.id ? (old[OLD.sync] as { lastPushedAt?: number } | undefined)?.lastPushedAt : undefined,
    prefs: {
      ...(typeof settings.wrapLines === "boolean" ? { wrap: settings.wrapLines } : {}),
      ...(typeof settings.lineNumbers === "boolean" ? { lineNumbers: settings.lineNumbers } : {}),
      ...([2, 4, 8].includes(settings.tabSize!) ? { tabSize: settings.tabSize as 2 | 4 | 8 } : {}),
    },
  });
  if (settings.omitSourcePage) await saveInlineSettings({ omitSourcePage: true });
  await area().remove([...Object.values(OLD), ...LEFTOVERS]);
}
