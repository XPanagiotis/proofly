// Run with: npm test
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  MAX_PHOTO_BYTES,
  checkPhotoBytes,
  checkPhotoList,
  jpegMetadata,
  sniffPhotoType,
  webpMetadata,
} from "./photo-bytes";

const bytes = (...parts: (number[] | string)[]) =>
  new Uint8Array(
    parts.flatMap((p) =>
      typeof p === "string" ? [...p].map((c) => c.charCodeAt(0)) : p
    )
  );

// SOI, APP0 "JFIF" (length 16), SOS (length 8), a few bytes of image data.
const APP0 = bytes(
  [0xff, 0xe0, 0x00, 0x10],
  "JFIF\0",
  [1, 1, 0, 0, 1, 0, 1, 0, 0]
);
const SOS = bytes(
  [0xff, 0xda, 0x00, 0x08, 1, 2, 3, 4, 5, 6],
  [9, 9, 9, 0xff, 0xd9]
);
const jpeg = (...segments: Uint8Array[]) =>
  bytes([0xff, 0xd8], ...segments.map((s) => [...s]));
const EXIF = bytes([0xff, 0xe1, 0x00, 0x0a], "Exif\0\0", [0, 0]);
const IPTC = bytes([0xff, 0xed, 0x00, 0x04, 0, 0]);
const ICC = bytes([0xff, 0xe2, 0x00, 0x04, 0, 0]);

const webp = (...chunks: [string, number[]][]) => {
  const body = chunks.flatMap(([id, data]) => {
    const pad = data.length & 1 ? [0] : [];
    const n = data.length;
    return [...bytes(id), n & 255, (n >> 8) & 255, 0, 0, ...data, ...pad];
  });
  const size = body.length + 4;
  return bytes("RIFF", [size & 255, (size >> 8) & 255, 0, 0], "WEBP", body);
};

test("a canvas-style JPEG (JFIF, ICC, no APP1) passes", () => {
  assert.deepEqual(checkPhotoBytes(jpeg(APP0, SOS), "image/jpeg"), {
    type: "image/jpeg",
  });
  assert.deepEqual(checkPhotoBytes(jpeg(APP0, ICC, SOS)), {
    type: "image/jpeg",
  });
});

test("a JPEG with EXIF (APP1) or IPTC (APP13) is refused, not stripped", () => {
  assert.equal(jpegMetadata(jpeg(APP0, EXIF, SOS)), true);
  assert.equal(jpegMetadata(jpeg(APP0, IPTC, SOS)), true);
  assert.match(
    (checkPhotoBytes(jpeg(EXIF, SOS)) as { error: string }).error,
    /EXIF/
  );
});

test("a truncated JPEG header is malformed", () => {
  assert.equal(
    jpegMetadata(bytes([0xff, 0xd8, 0xff, 0xe0, 0x00])),
    "malformed"
  );
  assert.equal(
    jpegMetadata(bytes([0xff, 0xd8, 0x00, 0x00, 0x00, 0x00])),
    "malformed"
  );
});

test("WebP: plain VP8 passes, an EXIF or XMP chunk is refused", () => {
  assert.equal(sniffPhotoType(webp(["VP8 ", [1, 2, 3]])), "image/webp");
  assert.equal(webpMetadata(webp(["VP8 ", [1, 2, 3]])), false);
  assert.equal(webpMetadata(webp(["VP8 ", [1, 2]], ["EXIF", [1]])), true);
  assert.equal(webpMetadata(webp(["VP8 ", [1, 2]], ["XMP ", [1]])), true);
});

test("PNG, HEIC and empty bodies are refused by their bytes", () => {
  const png = bytes([0x89], "PNG", [0x0d, 0x0a, 0x1a, 0x0a]);
  const heic = bytes([0, 0, 0, 0x18], "ftypheic", [0, 0, 0, 0]);
  assert.equal(sniffPhotoType(png), null);
  assert.equal(sniffPhotoType(heic), null);
  assert.ok("error" in checkPhotoBytes(png));
  assert.ok("error" in checkPhotoBytes(new Uint8Array(0)));
});

test("Content-Type must agree with the bytes", () => {
  assert.ok("error" in checkPhotoBytes(jpeg(APP0, SOS), "image/webp"));
  assert.ok("type" in checkPhotoBytes(jpeg(APP0, SOS), "image/jpeg; q=1"));
});

test("over 2 MB is refused", () => {
  const big = new Uint8Array(MAX_PHOTO_BYTES + 1);
  big.set([0xff, 0xd8, 0xff]);
  assert.match((checkPhotoBytes(big) as { error: string }).error, /2 MB/);
});

test("photo list: up to 3 lowercase hex sha256 values, absent means none", () => {
  const h = "ab".repeat(32);
  assert.deepEqual(checkPhotoList(undefined), []);
  assert.deepEqual(checkPhotoList([h, h]), [h, h]);
  assert.equal(typeof checkPhotoList([h, h, h, h]), "string");
  assert.equal(typeof checkPhotoList(["AB".repeat(32)]), "string");
  assert.equal(typeof checkPhotoList("x"), "string");
});
