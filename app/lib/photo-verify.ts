// Photos in a fingerprint check, in the reader's browser (Phase 3β). Pure: the download is in
// app/lib/client/photo-fetch.ts.
//
// For each photo the server lists its declared sha256 and, if active, a URL. The browser downloads
// the bytes and hashes them itself (`fetched`). The fingerprint is recomputed with:
//   - the browser's own sha256 for every photo it could download;
//   - the server's declared sha256 for a photo that is missing, removed or could not be downloaded.
// If the total equals the on-chain hash, the text is proven, and every downloaded photo too. A photo
// that never arrived costs only a ⚠ on that photo, not a ✗ on the text.

import { fromHex } from "./hash";

export type PhotoInput = {
  sha256: string; // declared by the server
  status: "active" | "missing" | "removed";
  /** sha256 hex of the bytes this browser downloaded; null if not downloaded. */
  fetched: string | null;
};

/** ok: downloaded and hashed here · bad: the bytes are not the declared ones · missing / removed /
 * error (active but the download failed): the declared sha256 stood in for it. */
export type PhotoState = "ok" | "bad" | "missing" | "removed" | "error";

export function photoDigests(photos: PhotoInput[]): Uint8Array[] {
  return photos.map((p) => fromHex(p.fetched ?? p.sha256));
}

export function photoStates(photos: PhotoInput[]): PhotoState[] {
  return photos.map((p) =>
    p.status === "missing"
      ? "missing"
      : p.status === "removed"
        ? "removed"
        : p.fetched === null
          ? "error"
          : p.fetched === p.sha256
            ? "ok"
            : "bad"
  );
}

/** One line for the badge or the verify step: what stood in for the bytes, if anything. */
export function photoNote(states: PhotoState[]): string | null {
  const n = (s: PhotoState) => states.filter((x) => x === s).length;
  const parts: string[] = [];
  const word = (k: number) => (k === 1 ? "photo" : "photos");
  if (n("missing"))
    parts.push(`${n("missing")} ${word(n("missing"))} not uploaded`);
  if (n("removed"))
    parts.push(`${n("removed")} ${word(n("removed"))} removed by moderator`);
  if (n("error"))
    parts.push(`${n("error")} ${word(n("error"))} could not be downloaded`);
  return parts.length ? parts.join(" · ") : null;
}
