/** Signing in to the web app: Supabase holds the GitHub or Google session, the API accepts its token. */
import { ApiError } from "@kuracode/config/sync-protocol";
import type { Auth, Person } from "@kuracode/ui/engine";

// Named one by one: Vite puts all settings of the deployment into the bundle when `import.meta.env` is used as an object.
export const SUPABASE_URL: string = import.meta.env.VITE_PUBLIC_SUPABASE_CUSTOM_DOMAIN || import.meta.env.VITE_PUBLIC_SUPABASE_URL || "";
export const SUPABASE_KEY: string = import.meta.env.VITE_PUBLIC_SUPABASE_ANON_KEY || "";
/** The key supabase-js has always used here, so people who are signed in stay signed in. */
export const STORAGE_KEY = SUPABASE_URL ? `sb-${new URL(SUPABASE_URL).hostname.split(".")[0]}-auth-token` : "";

const RETURN_TO = "kuracode.return_to";
let loading: Promise<typeof import("./supabase")> | undefined;
const client = async () => (await (loading ??= import("./supabase").catch((err) => ((loading = undefined), Promise.reject(err))))).client;

/** supabase-js answers "no session" both when there is none and when it couldn't reach the server to renew it. */
const unreachable = (error: { name?: string } | null): boolean => error?.name === "AuthRetryableFetchError";

/** Null when this deployment has no sign-in configured: everything works on the device. */
export const auth: Auth | null = SUPABASE_URL && SUPABASE_KEY
  ? {
      async user() {
        const { data, error } = await (await client()).getSession();
        if (unreachable(error)) throw error;
        const user = data.session?.user;
        return user ? ({ id: user.id, email: user.email ?? "", name: user.user_metadata?.full_name ?? user.user_metadata?.name ?? user.user_metadata?.user_name ?? "" } satisfies Person) : null;
      },
      async token(refresh) {
        const { data, error } = await (refresh ? (await client()).refreshSession() : (await client()).getSession());
        if (data.session) return data.session.access_token;
        if (unreachable(error)) throw error;
        throw new ApiError(401, "Your sign-in ended. Sign in again.", "session_invalid");
      },
      onChange(listener) {
        // supabase-js holds its own lock during this callback, so the reaction has to wait a tick.
        void client().then((c) => c.onAuthStateChange((event) => (event === "SIGNED_IN" || event === "SIGNED_OUT") && setTimeout(listener))).catch(() => {});
      },
      async signOut() {
        const { error } = await (await client()).signOut({ scope: "local" });
        if (error) localStorage.removeItem(STORAGE_KEY); // offline: it still ends here
      },
    }
  : null;

export type Provider = "github" | "google";

/** Leaves for the provider's sign-in page. Resolves with a sentence when that isn't possible. */
export async function startSignIn(provider: Provider): Promise<string | null> {
  if (!navigator.onLine) return "You're offline. Connect to the internet to sign in.";
  try {
    const { data, error } = await (await client()).signInWithOAuth({ provider, options: { redirectTo: `${location.origin}/auth/callback`, skipBrowserRedirect: true } });
    if (error || !data.url) return error?.message || "Signing in isn't available right now. Try again in a minute.";
    // A second try after an error starts on the callback page. Where the first one started still counts.
    if (location.pathname !== "/auth/callback") sessionStorage.setItem(RETURN_TO, location.pathname + location.search);
    location.assign(data.url);
    return null;
  } catch {
    return "Can't reach KuraCode. Check your connection or content blocker, then try again.";
  }
}

/** Where sign-in started. Only ever a path on this site. */
export function takeReturnPath(): string {
  const to = sessionStorage.getItem(RETURN_TO) ?? "/app";
  sessionStorage.removeItem(RETURN_TO);
  return /^\/(?![/\\])/.test(to) && !to.startsWith("/auth/") ? to : "/app";
}

/** Why the provider sent someone back without a session, read before supabase-js clears the address. */
export const callbackError: string | null = (() => {
  if (typeof location === "undefined" || location.pathname !== "/auth/callback") return null;
  const params = new URLSearchParams(`${location.search.slice(1)}&${location.hash.slice(1)}`);
  if (!params.has("error")) return null;
  return params.get("error") === "access_denied" ? "You cancelled signing in. Nothing changed." : params.get("error_description") || "The sign-in service sent an error.";
})();
