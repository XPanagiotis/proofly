// Review texts waiting for the server (flow Δ, step 4). The transaction is already confirmed, so
// text + salt must not be lost: they stay in localStorage until POST /api/reviews accepts them.
// Pure decision logic; the caller does the fetch and the storage.
// A send() error does not drop the entry: see app/lib/unconfirmed.ts.

import { type Unconfirmed, isUnconfirmed } from "./unconfirmed";

export const OUTBOX_KEY = "proofly:outbox";
export const OUTBOX_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

export type OutboxEntry = {
  review: string;
  text: string;
  salt: string;
  /** sha256 hex of the photos, in order (optional: entries from before photos have none). */
  photos?: string[];
  at: number;
  /** Set when send() threw: write_review may or may not land. */
  unconfirmed?: Unconfirmed;
};

/** An optional list of sha256 hex strings, as stored in an outbox entry. */
export function isPhotoList(v: unknown): v is string[] | undefined {
  return (
    v === undefined ||
    (Array.isArray(v) &&
      v.length <= 3 &&
      v.every((x) => typeof x === "string" && /^[0-9a-f]{64}$/.test(x)))
  );
}

export function parseOutbox(raw: string | null): OutboxEntry[] {
  if (!raw) return [];
  try {
    const v: unknown = JSON.parse(raw);
    if (!Array.isArray(v)) return [];
    return v.filter(
      (e): e is OutboxEntry =>
        !!e &&
        typeof e.review === "string" &&
        typeof e.text === "string" &&
        typeof e.salt === "string" &&
        typeof e.at === "number" &&
        isPhotoList(e.photos) &&
        isUnconfirmed(e.unconfirmed)
    );
  } catch {
    return [];
  }
}

/** Adds or replaces the entry for the same review. */
export function putEntry(list: OutboxEntry[], e: OutboxEntry): OutboxEntry[] {
  return [...list.filter((x) => x.review !== e.review), e];
}

export function removeEntry(
  list: OutboxEntry[],
  review: string
): OutboxEntry[] {
  return list.filter((x) => x.review !== review);
}

/**
 * After a POST attempt: "done" (stored), "drop" (can never succeed: bad input, or the on-chain
 * review now has another content_hash), or "keep" (retry later: network, 404 before the RPC sees
 * the account, 429, 5xx).
 */
export function afterPost(
  status: number | "network"
): "done" | "drop" | "keep" {
  if (status === "network") return "keep";
  if (status >= 200 && status < 300) return "done";
  if (status === 400 || status === 422) return "drop";
  return "keep";
}

export function expired(e: OutboxEntry, now: number): boolean {
  return now - e.at > OUTBOX_MAX_AGE_MS;
}

/**
 * After PUT /api/photos: "done" (stored), "drop" (can never succeed: bad bytes 400, too large 413,
 * no matching reservation 422, a fingerprint that is no longer on-chain 409), or "keep" (network,
 * 404 before the server's RPC sees the account, 429, 5xx).
 */
export function photoAfterPut(
  status: number | "network"
): "done" | "drop" | "keep" {
  if (status === "network") return "keep";
  if (status >= 200 && status < 300) return "done";
  if ([400, 409, 413, 422].includes(status)) return "drop";
  return "keep";
}
