/** Everything this browser keeps at the old address. */
import { upgrade, type KeyValue } from "@kuracode/ui/engine";
import type { StoredSnippet } from "../../ui/src/engine/records.ts";

export interface Parcel {
  /** By the keys described in packages/ui/src/engine/records.ts. */
  records: Record<string, unknown>;
  /** The sign-in, as supabase-js keeps it. */
  session: { key: string; value: string } | null;
  /** What was typed and not saved yet (packages/ui/src/drafts.ts). */
  drafts: Record<string, string>;
}

/** Before 0.10 the library was a few big entries in localStorage. */
const BEFORE = ["kuracode_snippets", "kuracode_workspaces", "kuracode_purged", "kuracode_active_ws_id", "kuracode_sync_state_v2"] as const;

export async function moveOldLibrary(kv: KeyValue): Promise<void> {
  const read = (key: (typeof BEFORE)[number]) => {
    try {
      return JSON.parse(localStorage.getItem(key) ?? "null");
    } catch {
      return null; // damaged: it stays where it is
    }
  };
  const snippets = read("kuracode_snippets");
  if (!Array.isArray(snippets)) return;
  const synced = read("kuracode_sync_state_v2") as { userId?: string; lastPushedAt?: number } | null;
  await upgrade(kv, {
    snippets, workspaces: read("kuracode_workspaces"), purged: read("kuracode_purged"), activeWorkspaceId: localStorage.getItem("kuracode_active_ws_id"),
    owner: synced?.userId ? { id: synced.userId, name: "", email: "" } : null, uploadedAt: synced?.lastPushedAt,
  });
  BEFORE.forEach((key) => localStorage.removeItem(key));
}

export async function pack(kv: KeyValue): Promise<Parcel> {
  await moveOldLibrary(kv);
  const stored = (name: string) => localStorage.getItem(name);
  const key = Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i)!).find((k) => /^sb-.+-auth-token$/.test(k));
  return {
    records: await kv.all(),
    session: key ? { key, value: stored(key)! } : null,
    drafts: Object.fromEntries(["kura:draft", "kura:edit"].flatMap((k) => (stored(k) ? [[k, stored(k)!]] : []))),
  };
}

const rows = (records: Record<string, unknown>, kinds: string) => Object.entries(records).filter(([key]) => new RegExp(`^kura/[^/]+/[${kinds}]/`).test(key)).map(([, value]) => value);

/** Snippets that aren't in the trash. */
export const snippetsIn = (p: Parcel): StoredSnippet[] => (rows(p.records, "s") as StoredSnippet[]).filter((s) => s.deletedAt === null);

/** Whether there is something to take along that hasn't been taken since `moved` (ms). */
export const isWaiting = (p: Parcel, moved: number): boolean => rows(p.records, "swt").some((row) => (typeof row === "number" ? row : (row as { updatedAt: number }).updatedAt) > moved);
