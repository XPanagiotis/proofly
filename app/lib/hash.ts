// The one content-hash module for browser, server and scripts (docs/spec.md, "Αποτυπώματα και επαλήθευση").
//
//   hash = SHA-256(salt ‖ SHA-256(NFC text as UTF-8) ‖ SHA-256(photo₁) ‖ …)
//
// Reviews use a 16-byte random salt. Event and session metadata use no salt.
// Text is NFC-normalized and UTF-8 encoded, with no trim. Uses Web Crypto
// (crypto.subtle), available in browsers and in Node ≥ 19.

export const REVIEW_SALT_BYTES = 16;

export async function sha256(bytes: Uint8Array): Promise<Uint8Array> {
  // Copy into a fresh ArrayBuffer-backed view so digest() never sees a shared buffer.
  const digest = await crypto.subtle.digest("SHA-256", new Uint8Array(bytes));
  return new Uint8Array(digest);
}

function concat(parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let offset = 0;
  for (const p of parts) {
    out.set(p, offset);
    offset += p.length;
  }
  return out;
}

/** SHA-256 of raw bytes (e.g. one photo) as lowercase hex. */
export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  return toHex(await sha256(bytes));
}

/** Core formula. `salt` is empty for metadata and 16 bytes for reviews. */
export async function contentHash(
  salt: Uint8Array,
  text: string,
  photos: Uint8Array[] = []
): Promise<Uint8Array> {
  const digests: Uint8Array[] = [];
  for (const photo of photos) digests.push(await sha256(photo));
  return contentHashFromDigests(salt, text, digests);
}

/**
 * The same formula when only the photos' SHA-256 digests are known (32 bytes each): the server
 * checks the text and the declared photo list before any photo bytes arrive, and the browser
 * fills in a missing photo with the digest the server declared.
 */
export async function contentHashFromDigests(
  salt: Uint8Array,
  text: string,
  photoDigests: Uint8Array[]
): Promise<Uint8Array> {
  for (const d of photoDigests)
    if (d.length !== 32) throw new Error("photo digest must be 32 bytes");
  const textBytes = new TextEncoder().encode(text.normalize("NFC"));
  return sha256(concat([salt, await sha256(textBytes), ...photoDigests]));
}

/** Event.metadata_hash / Session.metadata_hash: no salt. */
export function metadataHash(
  text: string,
  photos: Uint8Array[] = []
): Promise<Uint8Array> {
  return contentHash(new Uint8Array(0), text, photos);
}

/** Review.content_hash: requires a 16-byte salt. */
export function reviewHash(
  salt: Uint8Array,
  text: string,
  photos: Uint8Array[] = []
): Promise<Uint8Array> {
  if (salt.length !== REVIEW_SALT_BYTES) {
    throw new Error(
      `review salt must be ${REVIEW_SALT_BYTES} bytes, got ${salt.length}`
    );
  }
  return contentHash(salt, text, photos);
}

/** 16 random bytes from crypto.getRandomValues. */
export function newReviewSalt(): Uint8Array {
  return crypto.getRandomValues(new Uint8Array(REVIEW_SALT_BYTES));
}

export function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

export function fromHex(hex: string): Uint8Array {
  if (!/^(?:[0-9a-fA-F]{2})*$/.test(hex)) throw new Error("invalid hex");
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++)
    out[i] = parseInt(hex.slice(2 * i, 2 * i + 2), 16);
  return out;
}
