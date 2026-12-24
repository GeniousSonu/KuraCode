/** The web app's library: the shared engine on IndexedDB, with a Supabase session. */
import type { LibraryHost } from "@kuracode/ui";
import { createEngine } from "@kuracode/ui/engine";
import { browserPlatform } from "@kuracode/ui/platform";
import { WEB_APP_VERSION } from "../version";
import { auth } from "./auth";
import { idbKv } from "./idb";
import { SignIn } from "./SignIn";

/** The API answers on this very address: packages/home/vercel.json passes /api on to it. */
export const API_BASE = location.origin;

let host: LibraryHost | undefined;
export function libraryHost(): LibraryHost {
  return (host ??= {
    ...createEngine({ kv: idbKv(), auth, apiBase: API_BASE, live: true }),
    ...browserPlatform,
    surface: "web",
    version: WEB_APP_VERSION,
    appUrl: location.origin,
    SignIn: auth && SignIn,
  });
}
