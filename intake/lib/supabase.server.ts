import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { readSupabaseConfig } from "./env";

export const ATTACHMENTS_BUCKET = "attachments";

let client: SupabaseClient | null = null;

/**
 * Server-side Supabase client using the secret key (new `sb_secret_…` or legacy service_role).
 * The `server-only` import makes the build fail if this file ever reaches the browser.
 */
export function getSupabase(): SupabaseClient {
  if (client === null) {
    const { url, serviceRoleKey } = readSupabaseConfig();
    client = createClient(url, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
  }
  return client;
}

/** For tests: forget the cached client so the next call reads the environment again. */
export function resetSupabaseForTests(): void {
  client = null;
}
