// Supabase client factory for the secret key. Pure: takes its config as arguments, so
// scripts/check-db.ts can use it outside Next. Route handlers get it via app/lib/server/clients.ts.
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/** Storage bucket for event, session and review photos (supabase/migrations/0001_init.sql). */
export const PHOTOS_BUCKET = "photos";

export function createSupabaseAdmin(
  url: string,
  secretKey: string
): SupabaseClient {
  return createClient(url, secretKey, {
    // Server-to-server: no user session to keep or refresh.
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}
