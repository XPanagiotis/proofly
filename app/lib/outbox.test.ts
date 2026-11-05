// Run with: npm test
import assert from "node:assert/strict";
import { test } from "node:test";
import { afterPost, parseOutbox, photoAfterPut } from "./outbox";

const base = { review: "R", text: "t", salt: "00".repeat(16), at: 1 };

test("outbox entries from before photos (no photos field) still parse", () => {
  assert.deepEqual(parseOutbox(JSON.stringify([base])), [base]);
});

test("an entry with a photo list parses; a malformed list is dropped", () => {
  const ok = { ...base, photos: ["ab".repeat(32)] };
  assert.deepEqual(parseOutbox(JSON.stringify([ok])), [ok]);
  for (const photos of [
    ["xyz"],
    "ab",
    ["ab".repeat(32)].concat(Array(3).fill("cd".repeat(32))),
  ])
    assert.deepEqual(parseOutbox(JSON.stringify([{ ...base, photos }])), []);
});

test("PUT /api/photos: what is dropped and what is kept for a retry", () => {
  assert.equal(photoAfterPut(200), "done");
  for (const s of [400, 409, 413, 422]) assert.equal(photoAfterPut(s), "drop");
  for (const s of ["network", 404, 429, 500, 502] as const)
    assert.equal(photoAfterPut(s), "keep");
  // the text step is unchanged
  assert.equal(afterPost(422), "drop");
});

test("outbox: an unconfirmed entry survives storage; a malformed unconfirmed field is ignored", async () => {
  const { parseOutbox } = await import("./outbox");
  const base = { review: "R", text: "t", salt: "00", at: 1 };
  const ok = parseOutbox(
    JSON.stringify([{ ...base, unconfirmed: { since: 5, lastValidBlockHeight: "123" } }])
  );
  assert.deepEqual(ok[0].unconfirmed, { since: 5, lastValidBlockHeight: "123" });
  assert.equal(parseOutbox(JSON.stringify([{ ...base, unconfirmed: { since: "x" } }])).length, 0);
  assert.equal(parseOutbox(JSON.stringify([base]))[0].unconfirmed, undefined);
});
