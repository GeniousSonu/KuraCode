import { createClient } from "@supabase/supabase-js";

const env = typeof import.meta !== "undefined" && import.meta.env ? import.meta.env : ({} as Record<string, string | undefined>);

const supabaseUrl =
  env.VITE_PUBLIC_SUPABASE_URL ||
  "https://iirewsgozaaznncczqba.supabase.co";

const supabaseKey =
  env.VITE_PUBLIC_SUPABASE_ANON_KEY ||
  "sb_publishable_kc1feuwAwZGTYG2rZOgFyg_xLbvJok2";

export const supabase = createClient(supabaseUrl, supabaseKey);
