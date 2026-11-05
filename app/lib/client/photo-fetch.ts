"use client";
// Downloads the photos the server lists and hashes their bytes in this browser, for the
// fingerprint checks (app/lib/photo-verify.ts). Only called when a check needs it: the hero of an
// event or session, a review card on screen, or an open verify panel.

import { sha256Hex } from "../hash";
import type { PhotoInput } from "../photo-verify";
import type { PhotoView } from "../server/photos";

async function digestOf(url: string): Promise<string | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    return await sha256Hex(new Uint8Array(await res.arrayBuffer()));
  } catch {
    return null;
  }
}

export async function fetchPhotoInputs(
  photos: PhotoView[]
): Promise<PhotoInput[]> {
  return Promise.all(
    photos.map(async (p) => ({
      sha256: p.sha256,
      status: p.status,
      fetched: p.status === "active" && p.url ? await digestOf(p.url) : null,
    }))
  );
}
