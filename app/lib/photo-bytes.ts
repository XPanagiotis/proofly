// Photo rules shared by the browser forms and the server (docs/spec.md, "Μη λειτουργικές απαιτήσεις":
// up to 3 photos, ≤ 2 MB, JPEG or WebP). Pure: works on bytes, no canvas, no I/O.
//
// The browser re-encodes every photo with a canvas, which writes no metadata. Both sides still check
// the bytes: a JPEG or WebP that carries EXIF (camera, time, GPS) or XMP is refused, never stripped,
// because stripping would change the bytes and so their sha256.

export const MAX_PHOTOS = 3;
export const MAX_PHOTO_BYTES = 2 * 1024 * 1024; // 2,097,152, as the bucket's file_size_limit

export type PhotoType = "image/jpeg" | "image/webp";

const SHA256_HEX = /^[0-9a-f]{64}$/;

/** A list of up to 3 lowercase-hex sha256 values, or an error message. */
export function checkPhotoList(v: unknown): string[] | string {
  if (v === undefined) return [];
  if (!Array.isArray(v)) return "photos must be a list of sha256 values";
  if (v.length > MAX_PHOTOS) return `At most ${MAX_PHOTOS} photos`;
  for (const s of v)
    if (typeof s !== "string" || !SHA256_HEX.test(s))
      return "Each photo must be a sha256 as 64 lowercase hex characters";
  return v as string[];
}

/** The type from the first bytes (magic bytes), not from a header or a file name. */
export function sniffPhotoType(b: Uint8Array): PhotoType | null {
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff)
    return "image/jpeg";
  if (b.length >= 12 && ascii(b, 0, 4) === "RIFF" && ascii(b, 8, 4) === "WEBP")
    return "image/webp";
  return null;
}

function ascii(b: Uint8Array, at: number, n: number): string {
  return String.fromCharCode(...b.subarray(at, at + n));
}

/**
 * JPEG: walks the segments up to the image data (SOS). APP1 holds EXIF and XMP, APP13 holds
 * Photoshop/IPTC metadata: either one → true. A walk that runs off the end → "malformed".
 */
export function jpegMetadata(b: Uint8Array): boolean | "malformed" {
  let i = 2;
  while (i + 4 <= b.length) {
    if (b[i] !== 0xff) return "malformed";
    const marker = b[i + 1];
    if (marker === 0xff) {
      i += 1; // fill byte
      continue;
    }
    if (marker === 0xda) return false; // start of scan: no more header segments
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      i += 2; // standalone markers have no length
      continue;
    }
    const len = (b[i + 2] << 8) | b[i + 3];
    if (len < 2) return "malformed";
    if (marker === 0xe1 || marker === 0xed) return true;
    i += 2 + len;
  }
  return "malformed";
}

/** WebP: any EXIF or XMP chunk in the RIFF container → true. */
export function webpMetadata(b: Uint8Array): boolean | "malformed" {
  let i = 12;
  while (i + 8 <= b.length) {
    const id = ascii(b, i, 4);
    const size =
      b[i + 4] | (b[i + 5] << 8) | (b[i + 6] << 16) | (b[i + 7] << 24);
    if (size < 0) return "malformed";
    if (id === "EXIF" || id === "XMP ") return true;
    i += 8 + size + (size & 1); // chunks are padded to an even size
  }
  return i === b.length ? false : "malformed";
}

/**
 * Every check that needs only the bytes. Returns the type, or a message for a 400. `declared` is
 * the request's Content-Type, which must agree with the bytes.
 */
export function checkPhotoBytes(
  b: Uint8Array,
  declared?: string | null
): { type: PhotoType } | { error: string } {
  if (b.length === 0) return { error: "The photo is empty" };
  if (b.length > MAX_PHOTO_BYTES) return { error: "The photo is over 2 MB" };
  const type = sniffPhotoType(b);
  if (!type) return { error: "The photo must be a JPEG or a WebP" };
  if (declared != null && declared.split(";")[0].trim() !== type)
    return { error: `Content-Type does not match the bytes (${type})` };
  const meta = type === "image/jpeg" ? jpegMetadata(b) : webpMetadata(b);
  if (meta === "malformed") return { error: "The photo file is malformed" };
  if (meta) return { error: "The photo still carries EXIF or XMP metadata" };
  return { type };
}
