import { createClient } from "@supabase/supabase-js";
import { STORAGE_KEY, SUPABASE_KEY, SUPABASE_URL } from "./auth";

/** Loaded on demand: the library shows what is on this device without waiting for it. */
export const client = createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { storageKey: STORAGE_KEY } }).auth;
