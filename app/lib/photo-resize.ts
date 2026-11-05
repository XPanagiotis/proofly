// How the browser shrinks a photo (docs/spec.md: 1,600 px, ≤ 2 MB, JPEG). Pure: the canvas work is in
// app/lib/client/photo-encode.ts, which follows this plan.

import { MAX_PHOTO_BYTES } from "./photo-bytes";

export const MAX_PHOTO_SIDE = 1600;

/** Scales the longer side down to `max`; never scales up. Whole pixels, at least 1. */
export function fitWithin(
  width: number,
  height: number,
  max = MAX_PHOTO_SIDE
): { width: number; height: number } {
  const scale = Math.min(1, max / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

/** JPEG qualities tried in order at full size; after the last one the photo is made smaller. */
export const JPEG_QUALITIES = [0.85, 0.75, 0.65] as const;
const SHRINK = 0.8;
const MAX_ATTEMPTS = 12;

export type Attempt = { side: number; quality: number };

/**
 * The next encoding to try after one came out at `size` bytes, or null if it fits. Lowers the
 * quality first, then the longer side by 20% at the lowest quality.
 */
export function nextAttempt(
  prev: Attempt,
  size: number,
  tries: number
): Attempt | null {
  if (size <= MAX_PHOTO_BYTES) return null;
  if (tries >= MAX_ATTEMPTS)
    throw new Error("The photo cannot be made small enough");
  const i = JPEG_QUALITIES.indexOf(
    prev.quality as (typeof JPEG_QUALITIES)[number]
  );
  if (i >= 0 && i < JPEG_QUALITIES.length - 1)
    return { side: prev.side, quality: JPEG_QUALITIES[i + 1] };
  return {
    side: Math.max(1, Math.floor(prev.side * SHRINK)),
    quality: JPEG_QUALITIES[JPEG_QUALITIES.length - 1],
  };
}
