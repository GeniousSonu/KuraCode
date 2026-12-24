/** The extension's library: the shared engine on chrome.storage. */
import { createEngine, type Engine } from "@kuracode/ui/engine";
import { API_BASE, auth } from "./session.ts";
import { chromeKv, moveOldLibrary } from "./store.ts";

/** `live` keeps a connection open. Pages do; the background worker syncs when there is a reason to. */
export const openLibrary = (live: boolean): Engine => createEngine({ kv: chromeKv, auth, apiBase: API_BASE, live, migrate: moveOldLibrary });
