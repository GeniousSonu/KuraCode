import { createClient, type SupabaseClient, type Session, type User } from "@supabase/supabase-js";

const env = typeof import.meta !== "undefined" && import.meta.env ? import.meta.env : ({} as Record<string, string | undefined>);

const supabaseUrl = env.VITE_PUBLIC_SUPABASE_CUSTOM_DOMAIN || env.VITE_PUBLIC_SUPABASE_URL;
const supabaseKey = env.VITE_PUBLIC_SUPABASE_ANON_KEY;

/** True when Supabase is configured. When false, KuraCode runs fully local (no sign-in, no sync). */
export const isCloudConfigured = Boolean(supabaseUrl && supabaseKey);

export const supabase: SupabaseClient | null = isCloudConfigured ? createClient(supabaseUrl!, supabaseKey!) : null;

/** Where to send the user after the OAuth round trip (e.g. back to /device?code=…). */
export const RETURN_TO_KEY = "kuracode.return_to";

const NETWORK_MESSAGE = "Can't reach KuraCode servers. Check your connection or content blocker, then try again.";
const friendly = (message: string) => (/NetworkError|fetch/i.test(message) ? NETWORK_MESSAGE : message);

async function signInWithProvider(provider: "google" | "github"): Promise<{ error: Error | null }> {
  if (!supabase) return { error: new Error("Cloud sign-in is not configured on this deployment.") };
  try {
    sessionStorage.setItem(RETURN_TO_KEY, window.location.pathname + window.location.search);
    const { error } = await supabase.auth.signInWithOAuth({
      provider,
      options: { redirectTo: `${window.location.origin}/auth/callback` },
    });
    return { error: error ? new Error(friendly(error.message)) : null };
  } catch (err: any) {
    return { error: new Error(friendly(err?.message || `Sign-in with ${provider} failed.`)) };
  }
}

export const signInWithGoogle = () => signInWithProvider("google");
export const signInWithGitHub = () => signInWithProvider("github");

export async function signOut(): Promise<{ error: Error | null }> {
  if (!supabase) return { error: null };
  const { error } = await supabase.auth.signOut();
  return { error: error ? new Error(error.message) : null };
}

/** Current Supabase access token (auto-refreshed by supabase-js), or null when signed out. */
export async function getAccessToken(): Promise<string | null> {
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token ?? null;
}

export type { Session, User };
