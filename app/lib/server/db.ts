// Supabase-backed stores for the route logic. No `server-only`: takes the client as an argument.

import type { SupabaseClient } from "@supabase/supabase-js";
import type { NonceStore } from "./auth";
import type { ClaimStore } from "./claim";
import type { MetaRow, MetaStore } from "./meta";
import type { ReviewRow, ReviewStore } from "./reviews";
import type { PhotoRow, PhotoStorage, PhotoStore } from "./photos";
import type { ModerationStore } from "./moderation";
import { PHOTOS_BUCKET } from "./supabase";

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

const PHOTO_COLS =
  "owner,content_hash,storage_key,sha256,position,status,removed_reason";

export function photoStore(db: SupabaseClient): PhotoStore {
  return {
    async reserve(rows) {
      const { error } = await db.from("photos").upsert(
        rows.map((r) => ({ ...r, status: "pending" })),
        { onConflict: "owner,content_hash,position", ignoreDuplicates: true }
      );
      if (error) throw new Error(`photos reserve: ${error.message}`);
    },
    async slotBySha(owner, position, sha256) {
      const { data, error } = await db
        .from("photos")
        .select(PHOTO_COLS)
        .eq("owner", owner)
        .eq("position", position)
        .eq("sha256", sha256);
      if (error) throw new Error(`photos select: ${error.message}`);
      return (data as PhotoRow[]) ?? [];
    },
    // update photos set status = 'active', storage_key = $4
    // where owner = $1 and content_hash = $2 and position = $3 and status = 'pending'
    async activate(owner, contentHash, position, storageKey) {
      const { data, error } = await db
        .from("photos")
        .update({ status: "active", storage_key: storageKey })
        .eq("owner", owner)
        .eq("content_hash", contentHash)
        .eq("position", position)
        .eq("status", "pending")
        .select("position");
      if (error) throw new Error(`photos activate: ${error.message}`);
      return (data?.length ?? 0) > 0;
    },
    async listByOwners(owners) {
      if (owners.length === 0) return [];
      const { data, error } = await db
        .from("photos")
        .select(PHOTO_COLS)
        .in("owner", owners);
      if (error) throw new Error(`photos list: ${error.message}`);
      return (data as PhotoRow[]) ?? [];
    },
  };
}

/**
 * Browser and CDN cache of a photo: 5 minutes. Deleting a file does not reach a copy that a CDN
 * or a browser already holds until its max-age runs out, and the spec removes content "within a
 * few minutes". The key holds the content_hash, so a file at a key never changes.
 */
export const PHOTO_CACHE_SECONDS = 300;

export function photoStorage(db: SupabaseClient): PhotoStorage {
  const bucket = () => db.storage.from(PHOTOS_BUCKET);
  return {
    async upload(key, bytes, type) {
      const { error } = await bucket().upload(key, bytes, {
        contentType: type,
        cacheControl: String(PHOTO_CACHE_SECONDS),
        upsert: false,
      });
      // A file already at this key came from an earlier attempt with the same bytes: the key holds
      // the content_hash and the position, and the reservation fixes their sha256.
      if (
        error &&
        !(
          "code" in error &&
          (error as { code?: string }).code === "ResourceAlreadyExists"
        ) &&
        (error as { statusCode?: string }).statusCode !== "409"
      )
        throw new Error(`photos upload: ${error.message}`);
    },
    publicUrl(key) {
      return bucket().getPublicUrl(key).data.publicUrl;
    },
    // Storage answers without error for a key that has no object.
    async remove(keys) {
      const { error } = await bucket().remove(keys);
      if (error) throw new Error(`photos remove: ${error.message}`);
    },
  };
}

export function moderationStore(db: SupabaseClient): ModerationStore {
  const reviews = reviewStore(db);
  const meta = metaStore(db);
  const photos = photoStore(db);
  return {
    getReview: (review) => reviews.get(review),
    // update reviews set text = null, salt = null, status = 'removed', removed_reason = $2
    // where review = $1 and status = 'active'
    async removeReview(review, reason) {
      const { error } = await db
        .from("reviews")
        .update({
          text: null,
          salt: null,
          status: "removed",
          removed_reason: reason,
        })
        .eq("review", review)
        .eq("status", "active");
      if (error) throw new Error(`reviews remove: ${error.message}`);
    },
    getMeta: (account) => meta.get(account),
    // update meta set description = null, status = 'removed', removed_reason = $2
    // where account = $1 and status = 'active'
    async removeMeta(account, reason) {
      const { error } = await db
        .from("meta")
        .update({
          description: null,
          status: "removed",
          removed_reason: reason,
        })
        .eq("account", account)
        .eq("status", "active");
      if (error) throw new Error(`meta remove: ${error.message}`);
    },
    photosOf: (owner) => photos.listByOwners([owner]),
    // update photos set status = 'removed', storage_key = null, removed_reason = $4
    // where owner = $1 and content_hash = $2 and position = $3 and status <> 'removed'
    async removePhoto(owner, contentHash, position, reason) {
      const { error } = await db
        .from("photos")
        .update({
          status: "removed",
          storage_key: null,
          removed_reason: reason,
        })
        .eq("owner", owner)
        .eq("content_hash", contentHash)
        .eq("position", position)
        .neq("status", "removed");
      if (error) throw new Error(`photos remove: ${error.message}`);
    },
  };
}
