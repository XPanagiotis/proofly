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
import { HttpError, readBodyCapped } from "./http";
import { memoryPhotoStore, memoryStorage } from "./memory-photos";
import { postMeta } from "./meta";
import { coversView, parsePosition, photosView, putPhoto } from "./photos";
import { postReview, reviewsView } from "./reviews";

const AUTHORITY = address("9GzGc1ZDmYqZ4bGLX3qSSpDuGhkwQZ6S1qxMHB4DfdAB");
const EVENT = address("11111111111111111111111111111113");
const R = address("11111111111111111111111111111112");
const S = address("11111111111111111111111111111114");
const TEXT = "Workshop with photos";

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
const P = [photo(1), photo(2), photo(3)];

const status = (s: number) => (e: unknown) =>
  e instanceof HttpError && e.status === s;

function metaStoreMem() {
  const rows = new Map();
  return {
    rows,
    async get(a: string) {
      return rows.get(a) ?? null;
    },
    async insertIfAbsent(r: { account: string }) {
      if (!rows.has(r.account))
        rows.set(r.account, { ...r, status: "active", removed_reason: null });
    },
  };
}

async function eventWithPhotos(n: number) {
  const photos = P.slice(0, n);
  const hash = toHex(await metadataHash(TEXT, photos));
  const shas = await Promise.all(photos.map(sha256Hex));
  return { photos, hash, shas };
}

async function setup(n = 2) {
  const e = await eventWithPhotos(n);
  const store = memoryPhotoStore();
  const storage = memoryStorage();
  await postMeta(
    {
      target: {
        account: EVENT,
        kind: "event",
        metadataHash: e.hash,
        authority: AUTHORITY,
      },
      wallet: AUTHORITY,
      description: TEXT,
      photos: e.shas,
    },
    metaStoreMem(),
    store
  );
  let rpcCalls = 0;
  const put = (position: number, bytes: Uint8Array, onchain = e.hash) =>
    putPhoto(
      {
        owner: EVENT,
        position,
        bytes,
        contentType: "image/jpeg",
        currentHash: async () => {
          rpcCalls++;
          return onchain;
        },
      },
      store,
      storage
    );
  return { ...e, store, storage, put, rpc: () => rpcCalls };
}

test("POST meta with photos reserves one pending row per photo, idempotently", async () => {
  const s = await setup(2);
  assert.deepEqual(
    s.store.rows.map((r) => [r.position, r.status, r.sha256]),
    [
      [0, "pending", s.shas[0]],
      [1, "pending", s.shas[1]],
    ]
  );
});

test("POST meta: a wrong photo list gets 422 and reserves nothing", async () => {
  const e = await eventWithPhotos(2);
  const store = memoryPhotoStore();
  const target = {
    account: EVENT,
    kind: "event" as const,
    metadataHash: e.hash,
    authority: AUTHORITY,
  };
  for (const photos of [[e.shas[1], e.shas[0]], [e.shas[0]], []])
    await assert.rejects(
      postMeta(
        { target, wallet: AUTHORITY, description: TEXT, photos },
        metaStoreMem(),
        store
      ),
      status(422)
    );
  assert.equal(store.rows.length, 0);
});

test("PUT: matching bytes are uploaded once and the row becomes active", async () => {
  const s = await setup(2);
  assert.deepEqual(await s.put(1, P[1]), { status: "active", stored: true });
  const key = `${EVENT}/${s.hash}/1.jpg`;
  assert.equal(s.store.rows[1].storage_key, key);
  assert.ok(s.storage.files.has(key));
  // the same PUT again: nothing changes
  assert.deepEqual(await s.put(1, P[1]), { status: "active", stored: false });
  assert.equal(s.storage.files.size, 1);
});

test("PUT: bytes that match no reservation get 422 without any RPC read", async () => {
  const s = await setup(2);
  await assert.rejects(s.put(0, P[2]), status(422)); // never reserved
  await assert.rejects(s.put(0, P[1]), status(422)); // reserved, but at position 1
  await assert.rejects(s.put(2, P[0]), status(422)); // no slot 2
  assert.equal(s.rpc(), 0);
  assert.equal(s.storage.files.size, 0);
});

test("PUT: bad bytes get 400 before the database and the RPC", async () => {
  const s = await setup(1);
  const exif = new Uint8Array([
    0xff, 0xd8, 0xff, 0xe1, 0x00, 0x04, 0, 0, 0xff, 0xda, 0, 2,
  ]);
  await assert.rejects(s.put(0, exif), status(400));
  await assert.rejects(s.put(0, new Uint8Array([1, 2, 3])), status(400));
  assert.equal(s.rpc(), 0);
});

test("PUT: a reservation of a hash that is no longer on-chain gets 409", async () => {
  const s = await setup(1);
  await assert.rejects(s.put(0, P[0], "00".repeat(32)), status(409));
  assert.equal(s.rpc(), 1);
  assert.equal(s.storage.files.size, 0);
});

test("parsePosition accepts 0, 1, 2 only", () => {
  assert.equal(parsePosition("2"), 2);
  for (const bad of ["3", "-1", "01", "a", ""])
    assert.throws(() => parsePosition(bad), status(400));
});

test("view: only the current hash, by position; pending shows as missing", async () => {
  const s = await setup(2);
  await s.put(1, P[1]);
  const v = photosView(s.store.rows, EVENT, s.hash, s.storage);
  assert.deepEqual(
    v.map((p) => [p.position, p.status, p.url !== null]),
    [
      [0, "missing", false],
      [1, "active", true],
    ]
  );
  assert.deepEqual(
    photosView(s.store.rows, EVENT, "00".repeat(32), s.storage),
    []
  );
});

test("covers: photo 1 of the event while it belongs to the current metadata_hash", async () => {
  const s = await setup(2);
  const events = [{ address: EVENT, metadataHash: s.hash }];
  assert.deepEqual(coversView(s.store.rows, events, s.storage), {});
  await s.put(0, P[0]);
  assert.deepEqual(coversView(s.store.rows, events, s.storage), {
    [EVENT]: `https://cdn.test/photos/${EVENT}/${s.hash}/0.jpg`,
  });
  assert.deepEqual(
    coversView(
      s.store.rows,
      [{ address: EVENT, metadataHash: "00".repeat(32) }],
      s.storage
    ),
    {}
  );
});

test("POST review with photos: hash checked with the list; the view lists the photos", async () => {
  const salt = newReviewSalt();
  const hash = toHex(await reviewHash(salt, "Nice", [P[0]]));
  const shas = [await sha256Hex(P[0])];
  const rows = new Map();
  const reviews = {
    async get(r: string) {
      return rows.get(r) ?? null;
    },
    async replace(row: { review: string }) {
      rows.set(row.review, row);
    },
    async list() {
      return [...rows.values()];
    },
  };
  const store = memoryPhotoStore();
  const target = {
    address: R,
    session: S,
    event: EVENT,
    author: AUTHORITY,
    contentHash: hash,
  };
  await assert.rejects(
    postReview({ target, text: "Nice", salt: toHex(salt) }, reviews, store),
    status(422)
  );
  await postReview(
    { target, text: "Nice", salt: toHex(salt), photos: shas },
    reviews,
    store
  );
  assert.equal(store.rows.length, 1);
  const dto = {
    address: R,
    author: AUTHORITY,
    session: S,
    event: EVENT,
    credential: S,
    contentHash: hash,
    rating: 5,
    createdAt: 0,
  };
  const storage = memoryStorage();
  const [v] = reviewsView([dto], [...rows.values()], (r) =>
    photosView(store.rows, r.address, r.contentHash, storage)
  );
  assert.deepEqual(
    v.photos.map((p) => [p.sha256, p.status]),
    [[shas[0], "missing"]]
  );
});

test("readBodyCapped: 413 from Content-Length and while reading a body without it", async () => {
  const req = (body: BodyInit, headers: Record<string, string> = {}) =>
    new Request("http://x/", {
      method: "PUT",
      body,
      headers,
      duplex: "half",
    } as RequestInit);
  assert.equal((await readBodyCapped(req(new Uint8Array(10)), 10)).length, 10);
  await assert.rejects(
    readBodyCapped(req(new Uint8Array(5), { "content-length": "11" }), 10),
    status(413)
  );
  const stream = new ReadableStream<Uint8Array>({
    start(c) {
      c.enqueue(new Uint8Array(6));
      c.enqueue(new Uint8Array(6));
      c.close();
    },
  });
  await assert.rejects(readBodyCapped(req(stream), 10), status(413));
});
