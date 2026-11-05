// Run with: npm test
import assert from "node:assert/strict";
import { test } from "node:test";
import { MAX_PHOTO_BYTES } from "./photo-bytes";
import { fitWithin, nextAttempt } from "./photo-resize";

test("a 12 MP phone photo becomes 1600 on its longer side, landscape or portrait", () => {
  assert.deepEqual(fitWithin(4032, 3024), { width: 1600, height: 1200 });
  assert.deepEqual(fitWithin(3024, 4032), { width: 1200, height: 1600 });
});

test("a small photo keeps its size", () => {
  assert.deepEqual(fitWithin(800, 600), { width: 800, height: 600 });
  assert.deepEqual(fitWithin(1600, 10), { width: 1600, height: 10 });
});

test("an extreme panorama never goes below 1 px", () => {
  assert.deepEqual(fitWithin(100000, 10), { width: 1600, height: 1 });
});

test("over 2 MB: lower quality first, then a smaller side", () => {
  const big = MAX_PHOTO_BYTES + 1;
  let a = { side: 1600, quality: 0.85 };
  assert.equal(nextAttempt(a, MAX_PHOTO_BYTES, 1), null);
  a = nextAttempt(a, big, 1)!;
  assert.deepEqual(a, { side: 1600, quality: 0.75 });
  a = nextAttempt(a, big, 2)!;
  assert.deepEqual(a, { side: 1600, quality: 0.65 });
  a = nextAttempt(a, big, 3)!;
  assert.deepEqual(a, { side: 1280, quality: 0.65 });
  assert.throws(() => nextAttempt(a, big, 12));
});
