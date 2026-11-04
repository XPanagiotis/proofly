// Supabase-backed stores for the route logic. No `server-only`: takes the client as an argument.

import type { SupabaseClient } from "@supabase/supabase-js";
import type { NonceStore } from "./auth";
import type { ClaimStore } from "./claim";
import type { MetaRow, MetaStore } from "./meta";
import type { ReviewRow, ReviewStore } from "./reviews";

export function nonceStore(db: SupabaseClient): NonceStore {
  return {
    async insert(nonce, expiresAt, ip) {
      const { error } = await db
        .from("auth_nonces")
        .insert({ nonce, expires_at: expiresAt.toISOString(), ip });
      if (error) throw new Error(`auth_nonces insert: ${error.message}`);
    },
    // delete from auth_nonces where expires_at <= now()
    async deleteExpired(now) {
      const { error } = await db
        .from("auth_nonces")
        .delete()
        .lte("expires_at", now.toISOString());
      if (error) throw new Error(`auth_nonces delete: ${error.message}`);
    },
    async countActiveByIp(ip, now) {
      const { count, error, status } = await db
        .from("auth_nonces")
        .select("nonce", { count: "exact", head: true })
        .eq("ip", ip)
        .gt("expires_at", now.toISOString());
      // A HEAD request has no body, so message and code can be empty: log the HTTP status too.
      // Never the IP or other request values.
      if (error)
        throw new Error(
          `auth_nonces count: HTTP ${status}${error.code ? ` ${error.code}` : ""}${error.message ? ` ${error.message}` : ""}`
        );
      return count ?? 0;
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

export function claimStore(db: SupabaseClient): ClaimStore {
  async function count(
    q: PromiseLike<{ count: number | null; error: { message: string } | null }>
  ) {
    const { count, error } = await q;
    if (error) throw new Error(`claims count: ${error.message}`);
    return count ?? 0;
  }
  return {
    countByWallet(wallet, since) {
      return count(
        db
          .from("claims")
          .select("id", { count: "exact", head: true })
          .eq("wallet", wallet)
          .gte("created_at", since.toISOString())
      );
    },
    countByIpAndSession(ip, session, since) {
      return count(
        db
          .from("claims")
          .select("id", { count: "exact", head: true })
          .eq("ip", ip)
          .eq("session", session)
          .gte("created_at", since.toISOString())
      );
    },
    async hasToppedUp(wallet) {
      const n = await count(
        db
          .from("claims")
          .select("id", { count: "exact", head: true })
          .eq("wallet", wallet)
          .eq("topped_up", true)
          .not("tx_signature", "is", null)
      );
      return n > 0;
    },
    async insertAttempt(row) {
      const { data, error } = await db
        .from("claims")
        .insert(row)
        .select("id")
        .single();
      if (error) throw new Error(`claims insert: ${error.message}`);
      return (data as { id: number }).id;
    },
    async recordTx(id, signature, toppedUp) {
      const { error } = await db
        .from("claims")
        .update({ tx_signature: signature, topped_up: toppedUp })
        .eq("id", id);
      if (error) throw new Error(`claims update: ${error.message}`);
    },
  };
}
