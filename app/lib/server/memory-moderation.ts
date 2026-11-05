// In-memory review, meta and moderation stores over shared rows, for the tests (npm test, no network).
// The moderation store changes the same rows that postReview / postMeta / putPhoto read, so a test
// can remove content and then send it again.
import type { MetaRow, MetaStore } from "./meta";
import type { ModerationStore } from "./moderation";
import type { PhotoRow, PhotoStore } from "./photos";
import type { ReviewRow, ReviewStore } from "./reviews";

export function memoryReviewStore(): ReviewStore & {
  rows: Map<string, ReviewRow>;
} {
  const rows = new Map<string, ReviewRow>();
  return {
    rows,
    async get(r) {
      return rows.get(r) ?? null;
    },
    async replace(row) {
      rows.set(row.review, { ...row });
    },
    async list(ids) {
      return ids.flatMap((id) => (rows.has(id) ? [rows.get(id)!] : []));
    },
  };
}

export function memoryMetaStore(): MetaStore & { rows: Map<string, MetaRow> } {
  const rows = new Map<string, MetaRow>();
  return {
    rows,
    async get(a) {
      return rows.get(a) ?? null;
    },
    async insertIfAbsent(r) {
      if (!rows.has(r.account))
        rows.set(r.account, { ...r, status: "active", removed_reason: null });
    },
  };
}

export function memoryModerationStore(
  reviews: { rows: Map<string, ReviewRow> },
  meta: { rows: Map<string, MetaRow> },
  photos: PhotoStore & { rows: PhotoRow[] }
): ModerationStore {
  return {
    async getReview(r) {
      return reviews.rows.get(r) ?? null;
    },
    async removeReview(r, reason) {
      const row = reviews.rows.get(r);
      if (row && row.status === "active")
        Object.assign(row, {
          text: null,
          salt: null,
          status: "removed",
          removed_reason: reason,
        });
    },
    async getMeta(a) {
      return meta.rows.get(a) ?? null;
    },
    async removeMeta(a, reason) {
      const row = meta.rows.get(a);
      if (row && row.status === "active")
        Object.assign(row, {
          description: null,
          status: "removed",
          removed_reason: reason,
        });
    },
    async photosOf(owner) {
      return photos.rows
        .filter((p) => p.owner === owner)
        .map((p) => ({ ...p }));
    },
    async removePhoto(owner, contentHash, position, reason) {
      for (const p of photos.rows)
        if (
          p.owner === owner &&
          p.content_hash === contentHash &&
          p.position === position &&
          p.status !== "removed"
        )
          Object.assign(p, {
            status: "removed",
            storage_key: null,
            removed_reason: reason,
          });
    },
  };
}
