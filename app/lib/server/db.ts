// Supabase-backed stores for the route logic. No `server-only`: takes the client as an argument.

import type { SupabaseClient } from "@supabase/supabase-js";
import type { NonceStore } from "./auth";
import type { MetaRow, MetaStore } from "./meta";
import type { ReviewRow, ReviewStore } from "./reviews";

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

export function metaStore(db: SupabaseClient): MetaStore {
  return {
    async get(account) {
      const { data, error } = await db
        .from("meta")
        .select("account,kind,description,status,removed_reason")
        .eq("account", account)
        .maybeSingle();
      if (error) throw new Error(`meta select: ${error.message}`);
      return (data as MetaRow | null) ?? null;
    },
    async insertIfAbsent(row) {
      const { error } = await db
        .from("meta")
        .upsert(row, { onConflict: "account", ignoreDuplicates: true });
      if (error) throw new Error(`meta insert: ${error.message}`);
    },
  };
}

const REVIEW_COLS =
  "review,session,event,author,content_hash,text,salt,status,removed_reason,created_at";

export function reviewStore(db: SupabaseClient): ReviewStore {
  return {
    async get(review) {
      const { data, error } = await db
        .from("reviews")
        .select(REVIEW_COLS)
        .eq("review", review)
        .maybeSingle();
      if (error) throw new Error(`reviews select: ${error.message}`);
      return (data as ReviewRow | null) ?? null;
    },
    async replace(row) {
      const { error } = await db
        .from("reviews")
        .upsert(row, { onConflict: "review" });
      if (error) throw new Error(`reviews upsert: ${error.message}`);
    },
    async list(reviews) {
      if (reviews.length === 0) return [];
      const { data, error } = await db
        .from("reviews")
        .select(REVIEW_COLS)
        .in("review", reviews);
      if (error) throw new Error(`reviews list: ${error.message}`);
      return (data as ReviewRow[]) ?? [];
    },
  };
}
