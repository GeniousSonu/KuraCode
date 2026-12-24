/**
 * Unpacks a library that comes from another address of KuraCode, where browsers keep it apart from
 * this one. Nothing here is replaced by something older, so the same library may arrive twice.
 */
import { withLock, type KeyValue } from "./kv.ts";
import { LOCAL, personalIdOf, type Person, type StoredSnippet, type StoredWorkspace } from "./records.ts";

type Row = StoredSnippet & StoredWorkspace;
const parts = (key: string): [scope: string, kind: string, id: string] => {
  const [, scope = "", kind = "", ...id] = key.split("/");
  return [scope, kind, id.join("/")];
};
const isRow = (kind: string): boolean => kind === "s" || kind === "w";

/** `records` is everything the other address had, by the keys described in records.ts. Returns how many snippets it stored, not counting the trash. */
export const receive = (kv: KeyValue, records: Record<string, unknown>): Promise<number> =>
  withLock(`${kv.name}.library`, async () => {
    const here = await kv.all();
    const put: Record<string, unknown> = {};
    const add = (key: string, row: Row) => {
      const there = (put[key] ?? here[key]) as Row | undefined;
      if (!there || there.updatedAt < row.updatedAt) put[key] = row;
    };
    const used = Object.keys(here).some((key) => key === "kura/owner" ? here[key] : isRow(parts(key)[1]) || parts(key)[1] === "t");
    const come = Object.entries(records).filter(([key]) => key.startsWith("kura/") && key !== "kura/client"); // every address is a client of its own

    if (!used) Object.assign(put, Object.fromEntries(come));
    else {
      const me = (here["kura/owner"] as Person | null | undefined) ?? null;
      const from = (here["kura/local/from"] as string | undefined) ?? null;
      const theirs = (records["kura/local/from"] as string | undefined) ?? null;
      for (const [key, value] of come) {
        const [scope, kind, id] = parts(key);
        const row = value as Row;
        if (scope !== LOCAL) {
          // An account's library. If this address syncs with it too, only what the server doesn't have is missing here.
          const synced = `kura/${scope}/sync` in here;
          if (isRow(kind) && (!synced || row.dirty)) add(key, row);
          else if (kind === "t" || (kind && !synced && !isRow(kind))) put[key] = here[key] ?? value;
        } else if (isRow(kind)) {
          // Kept without an account. Whose it is decides where it goes, as when somebody signs in (engine, `adopt`).
          const of = row.of ?? theirs;
          if (me && (of === null || of === me.id)) {
            const filed = kind === "w" || `kura/${LOCAL}/w/${row.workspaceId}` in records;
            add(`kura/${me.id}/${kind}/${id}`, { ...row, of: undefined, dirty: true, ...(filed ? {} : { workspaceId: personalIdOf(me.id) }) });
          } else add(key, of !== null && (me || of !== from) ? { ...row, of } : row);
        } else if (kind === "t") put[theirs && theirs !== from ? `kura/${theirs}/t/${id}` : key] = value;
      }
      if (!("kura/prefs" in here) && "kura/prefs" in records) put["kura/prefs"] = records["kura/prefs"];
    }

    for (const key of Object.keys(put)) if (put[key] === here[key]) delete put[key];
    await kv.write(put, []);
    return Object.entries(put).filter(([key, row]) => parts(key)[1] === "s" && (row as Row).deletedAt === null).length;
  });
