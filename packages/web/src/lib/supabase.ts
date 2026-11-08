import { createClient, type SupabaseClient, type Session, type User } from "@supabase/supabase-js";

const env = typeof import.meta !== "undefined" && import.meta.env ? import.meta.env : ({} as Record<string, string | undefined>);

const supabaseUrl = env.VITE_PUBLIC_SUPABASE_URL;
const supabaseKey = env.VITE_PUBLIC_SUPABASE_ANON_KEY;

/**
 * True when valid Supabase cloud configuration is present in environment variables.
 * When false, KuraCode operates in 100% offline / local-only mode.
 */
export const isCloudConfigured = Boolean(supabaseUrl && supabaseKey);
export const isGoogleConfigured = Boolean(env.VITE_PUBLIC_GOOGLE_CLIENT_ID);
export const isGitHubConfigured = Boolean(env.VITE_PUBLIC_GITHUB_CLIENT_ID);

/**
 * Supabase client instance or null if unconfigured (local-only mode).
 */
export const supabase: SupabaseClient | null = isCloudConfigured
  ? createClient(supabaseUrl!, supabaseKey!)
  : null;

export async function signInWithGoogle(): Promise<{ error: Error | null }> {
  if (!supabase) {
    return { error: new Error("Cloud authentication is not configured.") };
  }
  const { error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: `${window.location.origin}/auth/callback`,
    },
  });
  return { error: error ? new Error(error.message) : null };
}

export async function signInWithGitHub(): Promise<{ error: Error | null }> {
  if (!supabase) {
    return { error: new Error("Cloud authentication is not configured.") };
  }
  const { error } = await supabase.auth.signInWithOAuth({
    provider: "github",
    options: {
      redirectTo: `${window.location.origin}/auth/callback`,
    },
  });
  return { error: error ? new Error(error.message) : null };
}

export async function signOut(): Promise<{ error: Error | null }> {
  if (!supabase) return { error: null };
  const { error } = await supabase.auth.signOut();
  return { error: error ? new Error(error.message) : null };
}

export type { Session, User };
