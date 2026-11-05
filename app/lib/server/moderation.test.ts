// Run with: npm test (no network)
import assert from "node:assert/strict";
import { test } from "node:test";
import { address } from "@solana/kit";
import {
  metadataHash,
  newReviewSalt,
  reviewHash,
  sha256Hex,
  toHex,
} from "../hash";
import { HttpError } from "./http";
import {
  memoryMetaStore,
  memoryModerationStore,
  memoryReviewStore,
} from "./memory-moderation";
import { memoryPhotoStore, memoryStorage } from "./memory-photos";
import { postMeta } from "./meta";
import { checkReason, photoKeys, removeContent } from "./moderation";
import { putPhoto } from "./photos";
import { postReview } from "./reviews";

const AUTHORITY = address("9GzGc1ZDmYqZ4bGLX3qSSpDuGhkwQZ6S1qxMHB4DfdAB");
const EVENT = address("11111111111111111111111111111113");
const R = address("11111111111111111111111111111112");
const S = address("11111111111111111111111111111114");
const TEXT = "Great workshop, clear and hands-on.";
const REASON = "Personal data";

/** A minimal JPEG (SOI, JFIF, SOS) whose image data differs by `tag`. */
const photo = (tag: number) =>
  new Uint8Array([
    0xff,
    0xd8,
    0xff,
    0xe0,
    0x00,
    0x10,
    0x4a,
    0x46,
    0x49,
    0x46,
    0x00,
    1,
    1,
    0,
    0,
    1,
    0,
    1,
    0,
    0,
    0xff,
    0xda,
    0x00,
    0x08,
    1,
    2,
    3,
    4,
    5,
    6,
    tag,
    0xff,
    0xd9,
  ]);

const status = (s: number) => (e: unknown) =>
  e instanceof HttpError && e.status === s;

function stores() {
  const reviews = memoryReviewStore();
  const meta = memoryMetaStore();
  const photos = memoryPhotoStore();
  const storage = memoryStorage();
  const mod = memoryModerationStore(reviews, meta, photos);
  return { reviews, meta, photos, storage, mod };
}

/** A review with text and `n` photos, stored and uploaded as the app would. */
async function storedReview(s: ReturnType<typeof stores>, n = 1) {
  const salt = newReviewSalt();
  const bytes = [photo(1), photo(2), photo(3)].slice(0, n);
  const shas = await Promise.all(bytes.map(sha256Hex));
  const contentHash = toHex(await reviewHash(salt, TEXT, bytes));
  const input = {
    target: {
      address: R,
      session: S,
      event: EVENT,
      author: AUTHORITY,
      contentHash,
    },
    text: TEXT,
    salt: toHex(salt),
    photos: shas,
  };
  await postReview(input, s.reviews, s.photos);
  for (const [position, b] of bytes.entries())
    await putPhoto(
      {
        owner: R,
        position,
        bytes: b,
        contentType: "image/jpeg",
        currentHash: async () => contentHash,
      },
      s.photos,
      s.storage
    );
  return { input, bytes, shas, contentHash };
}

/** An event description with `n` photos, stored and uploaded. */
async function storedEvent(s: ReturnType<typeof stores>, n = 1) {
  const bytes = [photo(4), photo(5), photo(6)].slice(0, n);
  const shas = await Promise.all(bytes.map(sha256Hex));
  const metadataHashHex = toHex(await metadataHash(TEXT, bytes));
  const input = {
    target: {
      account: EVENT,
      kind: "event" as const,
      metadataHash: metadataHashHex,
      authority: AUTHORITY,
    },
    wallet: AUTHORITY,
    description: TEXT,
    photos: shas,
  };
  await postMeta(input, s.meta, s.photos);
  for (const [position, b] of bytes.entries())
    await putPhoto(
      {
        owner: EVENT,
        position,
        bytes: b,
        contentType: "image/jpeg",
        currentHash: async () => metadataHashHex,
      },
      s.photos,
      s.storage
    );
  return { input, bytes, shas, metadataHashHex };
}

test("the reason is required, trimmed, 3–200 characters", () => {
  assert.equal(checkReason("  Spam  "), "Spam");
  assert.throws(() => checkReason(undefined), status(400));
  assert.throws(() => checkReason("  ab "), status(400));
  assert.throws(() => checkReason("x".repeat(201)), status(400));
  assert.equal(checkReason("ά".repeat(200)).length, 200);
});

test("removing a review deletes text and salt together, keeps its content_hash, and removes its photos", async () => {
  const s = stores();
  const { contentHash } = await storedReview(s, 2);
  assert.equal(s.storage.files.size, 2);

  const out = await removeContent(
    { id: R, what: "review", reason: ` ${REASON} ` },
    s.mod,
    s.storage
  );
  assert.deepEqual(out, {
    id: R,
    what: "review",
    status: "removed",
    reason: REASON,
  });
  const row = s.reviews.rows.get(R)!;
  assert.equal(row.text, null);
  assert.equal(row.salt, null);
  assert.equal(row.status, "removed");
  assert.equal(row.removed_reason, REASON);
  assert.equal(row.content_hash, contentHash);
  assert.ok(
    s.photos.rows.every((p) => p.status === "removed" && p.storage_key === null)
  );
  assert.equal(s.storage.files.size, 0);
});

test("removing a description deletes its text; its photos stay until removed one by one", async () => {
  const s = stores();
  await storedEvent(s, 1);
  await removeContent(
    { id: EVENT, what: "description", reason: REASON },
    s.mod,
    s.storage
  );
  const row = s.meta.rows.get(EVENT)!;
  assert.equal(row.description, null);
  assert.equal(row.status, "removed");
  assert.equal(row.removed_reason, REASON);
  assert.equal(s.photos.rows[0].status, "active");
  assert.equal(s.storage.files.size, 1);
});

test("removing a photo by its sha256 marks it removed, clears storage_key and deletes the file", async () => {
  const s = stores();
  const { shas } = await storedEvent(s, 2);
  await removeContent(
    { id: EVENT, what: "photo", sha256: shas[1], reason: REASON },
    s.mod,
    s.storage
  );
  const [p0, p1] = s.photos.rows;
  assert.equal(p0.status, "active");
  assert.equal(p1.status, "removed");
  assert.equal(p1.storage_key, null);
  assert.equal(p1.removed_reason, REASON);
  assert.equal(p1.sha256, shas[1]); // kept: the verify panel still uses the declared sha256
  assert.deepEqual([...s.storage.files.keys()], [p0.storage_key]);
});

test("unknown content is 404; a bad sha256 or kind is 400", async () => {
  const s = stores();
  await assert.rejects(
    removeContent({ id: R, what: "review", reason: REASON }, s.mod, s.storage),
    status(404)
  );
  await assert.rejects(
    removeContent(
      { id: EVENT, what: "description", reason: REASON },
      s.mod,
      s.storage
    ),
    status(404)
  );
  await assert.rejects(
    removeContent(
      { id: EVENT, what: "photo", sha256: "ab".repeat(32), reason: REASON },
      s.mod,
      s.storage
    ),
    status(404)
  );
  await assert.rejects(
    removeContent(
      { id: EVENT, what: "photo", sha256: "xyz", reason: REASON },
      s.mod,
      s.storage
    ),
    status(400)
  );
  await assert.rejects(
    removeContent(
      // @ts-expect-error: an unknown kind from an untrusted body
      { id: EVENT, what: "salt", reason: REASON },
      s.mod,
      s.storage
    ),
    status(400)
  );
});

test("a second removal is idempotent and keeps the first reason", async () => {
  const s = stores();
  const { shas } = await storedEvent(s, 1);
  await storedReview(s, 0);
  await removeContent(
    { id: R, what: "review", reason: "Spam" },
    s.mod,
    s.storage
  );
  const again = await removeContent(
    { id: R, what: "review", reason: "Other" },
    s.mod,
    s.storage
  );
  assert.equal(again.reason, "Spam");
  assert.equal(s.reviews.rows.get(R)!.removed_reason, "Spam");

  await removeContent(
    { id: EVENT, what: "description", reason: "Spam" },
    s.mod,
    s.storage
  );
  await removeContent(
    { id: EVENT, what: "description", reason: "Other" },
    s.mod,
    s.storage
  );
  assert.equal(s.meta.rows.get(EVENT)!.removed_reason, "Spam");

  await removeContent(
    { id: EVENT, what: "photo", sha256: shas[0], reason: "Spam" },
    s.mod,
    s.storage
  );
  const p = await removeContent(
    { id: EVENT, what: "photo", sha256: shas[0], reason: "Other" },
    s.mod,
    s.storage
  );
  assert.equal(p.reason, "Spam");
  assert.equal(s.photos.rows[0].removed_reason, "Spam");
});

test("after a Storage failure, a second DELETE still finds the file from owner/content_hash/position", async () => {
  const s = stores();
  const { shas, metadataHashHex } = await storedEvent(s, 1);
  const key = s.photos.rows[0].storage_key!;
  assert.deepEqual(
    photoKeys({ owner: EVENT, content_hash: metadataHashHex, position: 0 })[0],
    key
  );

  const failing = {
    ...s.storage,
    remove: async () => {
      throw new Error("Storage down");
    },
  };
  await assert.rejects(
    removeContent(
      { id: EVENT, what: "photo", sha256: shas[0], reason: REASON },
      s.mod,
      failing
    ),
    /Storage down/
  );
  // Database first: the row is already removed and has no storage_key, the file is still there.
  assert.equal(s.photos.rows[0].status, "removed");
  assert.equal(s.photos.rows[0].storage_key, null);
  assert.ok(s.storage.files.has(key));

  await removeContent(
    { id: EVENT, what: "photo", sha256: shas[0], reason: REASON },
    s.mod,
    s.storage
  );
  assert.equal(s.storage.files.has(key), false);
});

test("a WebP photo's file is deleted too (both extensions are tried)", async () => {
  const s = stores();
  const { shas, metadataHashHex } = await storedEvent(s, 1);
  const webp = photoKeys({
    owner: EVENT,
    content_hash: metadataHashHex,
    position: 0,
  })[1];
  s.storage.files.set(webp, new Uint8Array([1]));
  await removeContent(
    { id: EVENT, what: "photo", sha256: shas[0], reason: REASON },
    s.mod,
    s.storage
  );
  assert.equal(s.storage.files.size, 0);
});

test("a photo removed while its bytes are on their way: the PUT deletes the file it just uploaded", async () => {
  const s = stores();
  const bytes = photo(7);
  const sha = await sha256Hex(bytes);
  const metadataHashHex = toHex(await metadataHash(TEXT, [bytes]));
  await postMeta(
    {
      target: {
        account: EVENT,
        kind: "event",
        metadataHash: metadataHashHex,
        authority: AUTHORITY,
      },
      wallet: AUTHORITY,
      description: TEXT,
      photos: [sha],
    },
    s.meta,
    s.photos
  );
  // The moderator removes the pending photo after the PUT read its reservation.
  const out = await putPhoto(
    {
      owner: EVENT,
      position: 0,
      bytes,
      contentType: "image/jpeg",
      currentHash: async () => {
        await removeContent(
          { id: EVENT, what: "photo", sha256: sha, reason: REASON },
          s.mod,
          s.storage
        );
        return metadataHashHex;
      },
    },
    s.photos,
    s.storage
  );
  assert.deepEqual(out, { status: "removed", stored: false });
  assert.equal(s.storage.files.size, 0);
  assert.equal(s.photos.rows[0].status, "removed");
});

test("a removal stays a removal: POST /api/reviews with the same text and salt stores nothing", async () => {
  const s = stores();
  const { input } = await storedReview(s, 1);
  await removeContent(
    { id: R, what: "review", reason: REASON },
    s.mod,
    s.storage
  );
  const out = await postReview(input, s.reviews, s.photos);
  assert.deepEqual(out, { review: R, status: "removed", stored: false });
  const row = s.reviews.rows.get(R)!;
  assert.equal(row.text, null);
  assert.equal(row.salt, null);
  assert.equal(s.photos.rows[0].status, "removed");
});

test("a removal stays a removal: POST /api/meta with the same description stores nothing", async () => {
  const s = stores();
  const { input } = await storedEvent(s, 0);
  await removeContent(
    { id: EVENT, what: "description", reason: REASON },
    s.mod,
    s.storage
  );
  const out = await postMeta(input, s.meta, s.photos);
  assert.equal(out.status, "removed");
  assert.equal(s.meta.rows.get(EVENT)!.description, null);
});

test("a removal stays a removal: PUT with the same bytes uploads nothing", async () => {
  const s = stores();
  const { bytes, shas, metadataHashHex } = await storedEvent(s, 1);
  await removeContent(
    { id: EVENT, what: "photo", sha256: shas[0], reason: REASON },
    s.mod,
    s.storage
  );
  const out = await putPhoto(
    {
      owner: EVENT,
      position: 0,
      bytes: bytes[0],
      contentType: "image/jpeg",
      currentHash: async () => metadataHashHex,
    },
    s.photos,
    s.storage
  );
  assert.deepEqual(out, { status: "removed", stored: false });
  assert.equal(s.storage.files.size, 0);
  assert.equal(s.photos.rows[0].storage_key, null);
});

test("spec: a new review after Withdraw is new content (new salt, new hash) and starts active", async () => {
  const s = stores();
  await storedReview(s, 0);
  await removeContent(
    { id: R, what: "review", reason: REASON },
    s.mod,
    s.storage
  );
  const salt = newReviewSalt();
  const contentHash = toHex(await reviewHash(salt, TEXT));
  const out = await postReview(
    {
      target: {
        address: R,
        session: S,
        event: EVENT,
        author: AUTHORITY,
        contentHash,
      },
      text: TEXT,
      salt: toHex(salt),
    },
    s.reviews,
    s.photos
  );
  assert.equal(out.status, "active");
  assert.equal(s.reviews.rows.get(R)!.text, TEXT);
});
