// Moderation (docs/spec.md flow ΣΤ, DELETE /api/admin/content/:id, decision A7). No `server-only`.
//
// Removes off-chain content, always with a reason. Nothing changes on-chain: the Review account,
// its rating (it still counts, A7), the credential and the fingerprint stay.
//   - review:      text and salt are deleted together; status 'removed'. The row keeps its
//                  content_hash, so a new POST with the same text + salt finds it and changes nothing.
//                  The review's photos are removed with it: a removed review shows no photos
//                  (reviewsView), so their files must not stay in the public bucket either.
//   - description: the text of an event or session is deleted; status 'removed'. Its photos stay
//                  until removed one by one.
//   - photo:       the photo with these bytes (owner + sha256) gets status 'removed' and loses its
//                  storage_key, then its file is deleted from Storage.
// Order: database first, then Storage. The Storage key is derived again from
// owner/content_hash/position (storageKey), never read from the row, so a second DELETE after a
// Storage failure still finds the file. Every removal is idempotent and keeps the first reason.
// A removal stays a removal: POST /api/reviews, POST /api/meta and PUT /api/photos leave a row
// with the same on-chain hash as it is.

import { charCount } from "../text";
import { HttpError } from "./http";
import type { MetaRow } from "./meta";
import { type PhotoRow, type PhotoStorage, storageKey } from "./photos";
import type { ReviewRow } from "./reviews";

export const REASON_MIN_CHARS = 3;
export const REASON_MAX_CHARS = 200;

export type ModerationStore = {
  getReview(review: string): Promise<ReviewRow | null>;
  /** text = null, salt = null, status 'removed', removed_reason, only while status is 'active'. */
  removeReview(review: string, reason: string): Promise<void>;
  getMeta(account: string): Promise<MetaRow | null>;
  /** description = null, status 'removed', removed_reason, only while status is 'active'. */
  removeMeta(account: string, reason: string): Promise<void>;
  /** Photo rows of one owner, any content_hash and status. */
  photosOf(owner: string): Promise<PhotoRow[]>;
  /** status 'removed', storage_key = null, removed_reason, only while status is not 'removed'. */
  removePhoto(
    owner: string,
    contentHash: string,
    position: number,
    reason: string
  ): Promise<void>;
};

export type RemoveWhat = "review" | "description" | "photo";

/** The reason, trimmed: 3–200 characters, else 400. */
export function checkReason(raw: unknown): string {
  if (typeof raw !== "string") throw new HttpError(400, "Missing field reason");
  const reason = raw.trim();
  const n = charCount(reason);
  if (n < REASON_MIN_CHARS || n > REASON_MAX_CHARS)
    throw new HttpError(
      400,
      `The reason must be ${REASON_MIN_CHARS}–${REASON_MAX_CHARS} characters`
    );
  return reason;
}

/** Both possible Storage keys of a photo slot (the extension comes from the uploaded type). */
export function photoKeys(
  r: Pick<PhotoRow, "owner" | "content_hash" | "position">
): string[] {
  return [
    storageKey(r.owner, r.content_hash, r.position, "image/jpeg"),
    storageKey(r.owner, r.content_hash, r.position, "image/webp"),
  ];
}

/** Marks the rows removed (keeping an earlier reason), then deletes their files. */
async function removePhotoRows(
  rows: PhotoRow[],
  reason: string,
  store: ModerationStore,
  storage: PhotoStorage
): Promise<void> {
  for (const r of rows)
    if (r.status !== "removed")
      await store.removePhoto(r.owner, r.content_hash, r.position, reason);
  const keys = rows.flatMap(photoKeys);
  if (keys.length) await storage.remove(keys);
}

export async function removeContent(
  input: { id: string; what: RemoveWhat; sha256?: string; reason: string },
  store: ModerationStore,
  storage: PhotoStorage
): Promise<{
  id: string;
  what: RemoveWhat;
  status: "removed";
  reason: string;
}> {
  const { id, what } = input;
  const reason = checkReason(input.reason);

  if (what === "review") {
    const row = await store.getReview(id);
    if (!row) throw new HttpError(404, "No text for this review on the server");
    if (row.status !== "removed") await store.removeReview(id, reason);
    const photos = (await store.photosOf(id)).filter(
      (p) => p.content_hash === row.content_hash
    );
    await removePhotoRows(
      photos,
      row.status === "removed" ? (row.removed_reason ?? reason) : reason,
      store,
      storage
    );
    return {
      id,
      what,
      status: "removed",
      reason:
        row.status === "removed" ? (row.removed_reason ?? reason) : reason,
    };
  }

  if (what === "description") {
    const row = await store.getMeta(id);
    if (!row)
      throw new HttpError(404, "No description for this account on the server");
    if (row.status !== "removed") await store.removeMeta(id, reason);
    return {
      id,
      what,
      status: "removed",
      reason:
        row.status === "removed" ? (row.removed_reason ?? reason) : reason,
    };
  }

  if (what === "photo") {
    const sha = input.sha256;
    if (typeof sha !== "string" || !/^[0-9a-f]{64}$/.test(sha))
      throw new HttpError(400, "sha256 must be 32 bytes as lowercase hex");
    const rows = (await store.photosOf(id)).filter((p) => p.sha256 === sha);
    if (rows.length === 0)
      throw new HttpError(404, "No photo with these bytes for this account");
    const earlier = rows.find((r) => r.status === "removed")?.removed_reason;
    await removePhotoRows(rows, earlier ?? reason, store, storage);
    return { id, what, status: "removed", reason: earlier ?? reason };
  }

  throw new HttpError(400, "what must be review, description or photo");
}
