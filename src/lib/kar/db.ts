// Supabase client factory for the factory suite.
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Returns a client that uses the browser session for auth and the
 * publishable key for access. The same client works offline because the app
 * mirrors its writes in IndexedDB before calling Supabase.
 */
export function createKarClient(url: string, key: string): SupabaseClient {
  return createClient(url, key, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      storage: typeof window !== "undefined" ? window.localStorage : undefined,
    },
    global: {
      headers: { apikey: key },
    },
  });
}
