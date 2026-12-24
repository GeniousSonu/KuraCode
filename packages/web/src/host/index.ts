/** The web app's library: the shared engine on IndexedDB, with a Supabase session. */
import { getAppUrls } from "@kuracode/config/urls";
import type { LibraryHost } from "@kuracode/ui";
import { createEngine, upgrade, type KeyValue } from "@kuracode/ui/engine";
import { browserPlatform } from "@kuracode/ui/platform";
import { WEB_APP_VERSION } from "../version";
import { auth } from "./auth";
import { idbKv } from "./idb";
import { SignIn } from "./SignIn";

export const API_BASE = import.meta.env.VITE_API_BASE_URL || getAppUrls().apiBaseUrl;

/** Before 0.10 the library was a few big entries in localStorage. */
const OLD = ["kuracode_snippets", "kuracode_workspaces", "kuracode_purged", "kuracode_active_ws_id", "kuracode_sync_state_v2"] as const;

export async function moveOldLibrary(kv: KeyValue): Promise<void> {
  const read = (key: (typeof OLD)[number]) => {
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
  OLD.forEach((key) => localStorage.removeItem(key));
}

let host: LibraryHost | undefined;
export function libraryHost(): LibraryHost {
  return (host ??= {
    ...createEngine({ kv: idbKv(), auth, apiBase: API_BASE, live: true, migrate: moveOldLibrary }),
    ...browserPlatform,
    surface: "web",
    version: WEB_APP_VERSION,
    appUrl: location.origin,
    SignIn: auth && SignIn,
  });
}
