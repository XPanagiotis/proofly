// Run with: npm test
import assert from "node:assert/strict";
import { test } from "node:test";
import { address } from "@solana/kit";
import { newReviewSalt, reviewHash, toHex } from "../hash";
import { HttpError } from "./http";
import { memoryPhotoStore } from "./memory-photos";

const photos = memoryPhotoStore();
import type { ReviewDto } from "./index-data";
import {
  type ReviewRow,
  type ReviewStore,
  type ReviewTarget,
  postReview,
  reviewsView,
} from "./reviews";

const R = address("11111111111111111111111111111112");
const S = address("11111111111111111111111111111113");
const E = address("11111111111111111111111111111114");
const AUTHOR = address("9GzGc1ZDmYqZ4bGLX3qSSpDuGhkwQZ6S1qxMHB4DfdAB");

function memoryStore(): ReviewStore & { rows: Map<string, ReviewRow> } {
  const rows = new Map<string, ReviewRow>();
  return {
    rows,
    async get(r) {
      return rows.get(r) ?? null;
    },
    async replace(row) {
      rows.set(row.review, { ...row });
    },
    async list(ids) {
      return ids.flatMap((id) => (rows.has(id) ? [rows.get(id)!] : []));
    },
  };
}

async function review(text: string) {
  const salt = newReviewSalt();
  const target: ReviewTarget = {
    address: R,
    session: S,
    event: E,
    author: AUTHOR,
    contentHash: toHex(await reviewHash(salt, text)),
  };
  return { target, text, salt: toHex(salt) };
}

test("text that does not match the on-chain content_hash gets 422 and nothing is stored", async () => {
  const store = memoryStore();
  const input = await review("Great workshop!");
  await assert.rejects(
    postReview({ ...input, text: "Great workshop?" }, store, photos),
    (e: unknown) => e instanceof HttpError && e.status === 422
  );
  assert.equal(store.rows.size, 0);
});

test("posting twice is idempotent, and a removed review is not restored", async () => {
  const store = memoryStore();
  const input = await review("Great workshop!");
  assert.equal((await postReview(input, store, photos)).stored, true);
  store.rows.get(R)!.status = "removed";
  assert.deepEqual(await postReview(input, store, photos), {
    review: R,
    status: "removed",
    stored: false,
  });
});

test("after close_review + a new review at the same PDA, the row is replaced and active again", async () => {
  const store = memoryStore();
  await postReview(await review("first"), store, photos);
  store.rows.get(R)!.status = "removed";
  const second = await review("second");
  assert.equal((await postReview(second, store, photos)).stored, true);
  assert.equal(store.rows.get(R)!.text, "second");
  assert.equal(store.rows.get(R)!.status, "active");
});

test("GET view hides text whose content_hash is no longer on-chain", async () => {
  const store = memoryStore();
  const old = await review("old");
  await postReview(old, store, photos);
  const onchain: ReviewDto = {
    address: R,
    author: AUTHOR,
    session: S,
    event: E,
    credential: E,
    contentHash: "00".repeat(32),
    rating: 5,
    createdAt: 0,
  };
  assert.equal(
    reviewsView([onchain], [...store.rows.values()])[0].status,
    "missing"
  );
  const now = { ...onchain, contentHash: old.target.contentHash };
  assert.equal(reviewsView([now], [...store.rows.values()])[0].text, "old");
});
