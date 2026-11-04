// Supabase-backed stores for the route logic. No `server-only`: takes the client as an argument.

import type { SupabaseClient } from "@supabase/supabase-js";
import type { NonceStore } from "./auth";

export function nonceStore(db: SupabaseClient): NonceStore {
  return {
    async insert(nonce, expiresAt) {
      const { error } = await db
        .from("auth_nonces")
        .insert({ nonce, expires_at: expiresAt.toISOString() });
      if (error) throw new Error(`auth_nonces insert: ${error.message}`);
    },
    // update auth_nonces set used_at = now()
    // where nonce = $1 and used_at is null and expires_at > now() returning nonce
    async consume(nonce, now) {
      const { data, error } = await db
        .from("auth_nonces")
        .update({ used_at: now.toISOString() })
        .eq("nonce", nonce)
        .is("used_at", null)
        .gt("expires_at", now.toISOString())
        .select("nonce");
      if (error) throw new Error(`auth_nonces consume: ${error.message}`);
      return (data?.length ?? 0) === 1;
    },
  };
}
