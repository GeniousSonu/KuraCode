import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const env = typeof import.meta !== "undefined" && import.meta.env ? import.meta.env : ({} as Record<string, string | undefined>);

const supabaseUrl = env.VITE_PUBLIC_SUPABASE_URL;
const supabaseKey = env.VITE_PUBLIC_SUPABASE_ANON_KEY;

/**
 * True when valid Supabase cloud configuration is present in environment variables.
 * When false, KuraCode operates in 100% offline / local-only mode.
 */
export const isCloudConfigured = Boolean(supabaseUrl && supabaseKey);

/**
 * Supabase client instance or null if unconfigured (local-only mode).
 */
export const supabase: SupabaseClient | null = isCloudConfigured
  ? createClient(supabaseUrl!, supabaseKey!)
  : null;
