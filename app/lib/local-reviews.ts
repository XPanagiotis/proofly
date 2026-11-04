// What this browser just did, shown before /api/index (cached 10 s) catches up.
//   written:   the author's new review, with its text, until the server list has the same content_hash
//   withdrawn: a review closed with close_review, hidden until the server list no longer has it
// Entries expire after LOCAL_TTL_MS whatever happens. Pure; the caller passes the storage.

import type { ReviewView } from "./server/reviews";

export const LOCAL_TTL_MS = 2 * 60 * 1000;

export type LocalEntry =
  | { kind: "written"; at: number; review: ReviewView }
  | { kind: "withdrawn"; at: number; address: string; contentHash: string };

/** Drops expired entries and the ones the server list already reflects. */
export function pruneLocal(
  entries: LocalEntry[],
  server: readonly ReviewView[],
  now: number
): LocalEntry[] {
  return entries.filter((e) => {
    if (now - e.at > LOCAL_TTL_MS) return false;
    if (e.kind === "written")
      return !server.some(
        (r) =>
          r.address === e.review.address &&
          r.contentHash === e.review.contentHash
      );
    return server.some(
      (r) => r.address === e.address && r.contentHash === e.contentHash
    );
  });
}

/**
 * The server list with local changes on top. `matches` limits written entries to the list's
 * scope (e.g. one event). A written review replaces a server row with the same address.
 */
export function mergeLocal(
  server: readonly ReviewView[],
  entries: LocalEntry[],
  now: number,
  matches: (r: ReviewView) => boolean
): ReviewView[] {
  const live = pruneLocal(entries, server, now);
  const hidden = new Set(
    live.flatMap((e) =>
      e.kind === "withdrawn" ? [`${e.address}:${e.contentHash}`] : []
    )
  );
  const written = live.flatMap((e) =>
    e.kind === "written" && matches(e.review) ? [e.review] : []
  );
  const replaced = new Set(written.map((r) => r.address));
  return [
    ...written,
    ...server.filter(
      (r) =>
        !replaced.has(r.address) && !hidden.has(`${r.address}:${r.contentHash}`)
    ),
  ];
}
