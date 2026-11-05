// Run with: npm test
import assert from "node:assert/strict";
import { test } from "node:test";
import { address } from "@solana/kit";
import { findInIndex } from "./admin-find";
import type { IndexData } from "./server/index-data";

const a = (n: number) => address(`1111111111111111111111111111111${n}`);
const EV = a(2);
const S1 = a(3);
const R1 = a(4);

const index = {
  issuers: [],
  events: [{ address: EV }],
  sessions: [{ address: S1, event: EV }],
  reviews: [{ address: R1, event: EV, session: S1 }],
  fetchedAt: "",
} as unknown as IndexData;

test("a link to an event, a session or the review form opens the right event and item", () => {
  assert.deepEqual(findInIndex(`https://proofly.app/e/${EV}`, index), {
    event: EV,
    target: EV,
  });
  assert.deepEqual(findInIndex(` /e/${EV}/s/${S1}/write `, index), {
    event: EV,
    target: S1,
  });
  assert.deepEqual(
    findInIndex(`http://localhost:3000/issue/s/${S1}/qr`, index),
    {
      event: EV,
      target: S1,
    }
  );
});

test("a bare address of a review, session or event is found", () => {
  assert.deepEqual(findInIndex(R1, index), { event: EV, target: R1 });
  assert.deepEqual(findInIndex(S1, index), { event: EV, target: S1 });
  assert.deepEqual(findInIndex(EV, index), { event: EV, target: EV });
});

test("anything else finds nothing", () => {
  assert.equal(findInIndex("", index), null);
  assert.equal(findInIndex("hello", index), null);
  assert.equal(findInIndex(a(9), index), null);
  assert.equal(findInIndex("https://", index), null);
});
