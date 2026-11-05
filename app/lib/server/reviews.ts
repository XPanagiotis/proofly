// Logic of /api/reviews (docs/spec.md, "Off-chain server" and "Δεδομένα"). No `server-only`.
//
// POST keeps text + salt only if reviewHash(salt, text) equals the CURRENT on-chain content_hash of
// the Review account (read fresh by the route). The PDA ["review", session, author] is reused after
// close_review + a new review, so:
//   - row already has this content_hash → nothing changes (idempotent; a removal stays removed);
//   - otherwise the row is replaced, with status active (new content).
// GET shows text only while the row's content_hash equals the on-chain one.
// Photos: the hash is checked with the declared sha256 list, and one reservation per photo is written
// (app/lib/server/photos.ts); the bytes follow with PUT /api/photos/:owner/:position.

import type { Address } from "@solana/kit";
import {
  REVIEW_SALT_BYTES,
  contentHashFromDigests,
  fromHex,
  toHex,
} from "../hash";
import { type PhotoStore, type PhotoView, reservePhotos } from "./photos";
import { HttpError } from "./http";
import { MAX_REVIEW_CHARS, charCount } from "../text";
import type { ReviewDto } from "./index-data";

export { MAX_REVIEW_CHARS } from "../text";

export type ReviewRow = {
  review: string;
  session: string;
  event: string;
  author: string;
  content_hash: string;
  text: string | null;
  salt: string | null;
  status: "active" | "removed";
  removed_reason: string | null;
  created_at?: string;
};

export type ReviewStore = {
  get(review: string): Promise<ReviewRow | null>;
  /** Inserts or fully replaces the row for `row.review`. */
  replace(row: ReviewRow): Promise<void>;
  /** Rows of these reviews (any status). */
  list(reviews: string[]): Promise<ReviewRow[]>;
};

/** The on-chain Review, as the route reads it (fresh, owner + type checked). */
export type ReviewTarget = {
  address: Address;
  session: Address;
  event: Address;
  author: Address;
  contentHash: string; // hex
};

export async function postReview(
  input: {
    target: ReviewTarget;
    text: string;
    salt: string;
    photos?: string[]; // sha256 hex, already checked with checkPhotoList
  },
  store: ReviewStore,
  photoStore: PhotoStore
): Promise<{ review: string; status: string; stored: boolean }> {
  const { target, text, salt } = input;
  const photos = input.photos ?? [];
  if (!new RegExp(`^[0-9a-f]{${REVIEW_SALT_BYTES * 2}}$`).test(salt))
    throw new HttpError(
      400,
      `salt must be ${REVIEW_SALT_BYTES} bytes as lowercase hex`
    );
  if (charCount(text) > MAX_REVIEW_CHARS)
    throw new HttpError(
      400,
      `Review is longer than ${MAX_REVIEW_CHARS} characters`
    );
  const computed = await contentHashFromDigests(
    fromHex(salt),
    text,
    photos.map(fromHex)
  );
  if (toHex(computed) !== target.contentHash)
    throw new HttpError(
      422,
      photos.length
        ? "Text, salt and photos do not match the on-chain content_hash"
        : "Text and salt do not match the on-chain content_hash"
    );
  await reservePhotos(photoStore, target.address, target.contentHash, photos);

  const existing = await store.get(target.address);
  if (existing && existing.content_hash === target.contentHash)
    return { review: target.address, status: existing.status, stored: false };

  await store.replace({
    review: target.address,
    session: target.session,
    event: target.event,
    author: target.author,
    content_hash: target.contentHash,
    text,
    salt,
    status: "active",
    removed_reason: null,
    created_at: new Date().toISOString(),
  });
  return { review: target.address, status: "active", stored: true };
}

export type ReviewView = ReviewDto & {
  /** active: text shown · removed: by a moderator · missing: no matching text on the server */
  status: "active" | "removed" | "missing";
  text: string | null;
  salt: string | null;
  removedReason: string | null;
  /** Photos of the current content_hash; empty when the text is not shown. */
  photos: PhotoView[];
};

/** Joins on-chain reviews with server rows. Text only where the content_hash still matches. */
export function reviewsView(
  onchain: ReviewDto[],
  rows: ReviewRow[],
  photos: (r: ReviewDto) => PhotoView[] = () => []
): ReviewView[] {
  const byReview = new Map(rows.map((r) => [r.review, r]));
  return onchain.map((r) => {
    const row = byReview.get(r.address);
    if (!row || row.content_hash !== r.contentHash)
      return {
        ...r,
        status: "missing",
        text: null,
        salt: null,
        removedReason: null,
        photos: [],
      };
    if (row.status === "removed")
      return {
        ...r,
        status: "removed",
        text: null,
        salt: null,
        removedReason: row.removed_reason,
        photos: [],
      };
    return {
      ...r,
      status: "active",
      text: row.text,
      salt: row.salt,
      removedReason: null,
      photos: photos(r),
    };
  });
}
