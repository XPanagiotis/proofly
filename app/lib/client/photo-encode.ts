"use client";
// Shrinks a picked photo in this browser (docs/spec.md, "Αποτυπώματα και επαλήθευση", step 2):
//   decode with the EXIF orientation applied → canvas, longer side ≤ 1,600 px → JPEG ≤ 2 MB
//   → sha256 of exactly these bytes, which are the ones uploaded later.
// A canvas writes no metadata, so EXIF (camera, time, GPS) never leaves the phone; the bytes are
// still checked with the server's own rule (checkPhotoBytes) before the transaction.

import { checkPhotoBytes } from "../photo-bytes";
import {
  type Attempt,
  JPEG_QUALITIES,
  fitWithin,
  MAX_PHOTO_SIDE,
  nextAttempt,
} from "../photo-resize";
import { sha256Hex } from "../hash";

export type PreparedPhoto = {
  blob: Blob; // image/jpeg, the exact bytes that are hashed and uploaded
  sha256: string;
  width: number;
  height: number;
};

type Source = {
  image: CanvasImageSource;
  width: number;
  height: number;
  close: () => void;
};

/**
 * createImageBitmap with imageOrientation "from-image" turns the pixels upright as the EXIF says.
 * Fallback: an <img>, which also applies the EXIF orientation (CSS image-orientation: from-image).
 */
async function decode(file: Blob): Promise<Source> {
  try {
    const bmp = await createImageBitmap(file, {
      imageOrientation: "from-image",
    });
    return {
      image: bmp,
      width: bmp.width,
      height: bmp.height,
      close: () => bmp.close(),
    };
  } catch {
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      return {
        image: img,
        width: img.naturalWidth,
        height: img.naturalHeight,
        close: () => URL.revokeObjectURL(url),
      };
    } catch {
      URL.revokeObjectURL(url);
      throw new Error(
        "This browser cannot read this photo. Pick a JPEG, or take a new photo with the camera."
      );
    }
  }
}

function encode(
  src: Source,
  a: Attempt
): Promise<{ blob: Blob; width: number; height: number }> {
  const { width, height } = fitWithin(src.width, src.height, a.side);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("This browser has no canvas to shrink the photo");
  ctx.fillStyle = "#ffffff"; // JPEG has no transparency
  ctx.fillRect(0, 0, width, height);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(src.image, 0, 0, width, height);
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) =>
        blob && blob.type === "image/jpeg"
          ? resolve({ blob, width, height })
          : reject(new Error("This browser could not make a JPEG")),
      "image/jpeg",
      a.quality
    )
  );
}

export async function preparePhoto(file: Blob): Promise<PreparedPhoto> {
  const src = await decode(file);
  try {
    let attempt: Attempt = { side: MAX_PHOTO_SIDE, quality: JPEG_QUALITIES[0] };
    for (let tries = 1; ; tries++) {
      const out = await encode(src, attempt);
      const next = nextAttempt(attempt, out.blob.size, tries);
      if (next) {
        attempt = next;
        continue;
      }
      const bytes = new Uint8Array(await out.blob.arrayBuffer());
      const check = checkPhotoBytes(bytes, "image/jpeg");
      if ("error" in check) throw new Error(check.error);
      return {
        blob: out.blob,
        sha256: await sha256Hex(bytes),
        width: out.width,
        height: out.height,
      };
    }
  } finally {
    src.close();
  }
}
