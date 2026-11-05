"use client";
// Photos of an event, a session or a review. Plain <img>, not next/image: the bytes shown must be
// the bytes that are hashed, so they come straight from Storage. All lazy. A tap opens the full
// photo in a new tab. A photo that never arrived or was removed keeps its place, with a note.

import type { PhotoView } from "../lib/server/photos";
import type { PhotoState } from "../lib/photo-verify";

export function Photos({
  photos,
  variant,
  states,
  label,
}: {
  photos: PhotoView[];
  /** strip: the hero (swipe on a phone, 3 columns from a tablet up) · thumbs: a review card */
  variant: "strip" | "thumbs";
  /** From the fingerprint check, when it has run: a photo whose bytes do not match is marked. */
  states?: PhotoState[];
  label: string;
}) {
  if (photos.length === 0) return null;
  return (
    <ul className={`photos ${variant}`} aria-label={label}>
      {photos.map((p, i) => {
        const bad = states?.[i] === "bad";
        return (
          <li key={p.position} className={`ph${bad ? " ph-bad" : ""}`}>
            {p.status === "active" && p.url ? (
              <a href={p.url} target="_blank" rel="noopener noreferrer">
                {/* eslint-disable-next-line @next/next/no-img-element -- the exact bytes from Storage */}
                <img
                  src={p.url}
                  alt={`${label}, photo ${i + 1}`}
                  loading="lazy"
                  decoding="async"
                />
              </a>
            ) : (
              <span
                className="ph-note"
                title={
                  p.status === "removed" && p.removedReason
                    ? `Reason: ${p.removedReason}`
                    : undefined
                }
              >
                {p.status === "removed"
                  ? `Removed by moderator${variant === "strip" && p.removedReason ? `. Reason: ${p.removedReason}` : ""}`
                  : "Photo not uploaded"}
              </span>
            )}
            {bad && (
              <span className="ph-flag" role="img" aria-label="Does not match">
                ✗
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}
