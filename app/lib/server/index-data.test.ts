// Run with: npm test
import assert from "node:assert/strict";
import { test } from "node:test";
import { address } from "@solana/kit";
import {
  EventKind,
  REVIEWS_PROGRAM_ADDRESS,
  getEventEncoder,
} from "../../generated/reviews";
import { kindOf } from "./accounts";
import { decodeIndex } from "./index-data";

const ISSUER = address("9GzGc1ZDmYqZ4bGLX3qSSpDuGhkwQZ6S1qxMHB4DfdAB");
const A1 = address("11111111111111111111111111111112");
const A2 = address("11111111111111111111111111111113");
const A3 = address("11111111111111111111111111111114");
const SYSTEM = address("11111111111111111111111111111111");

const eventBytes = getEventEncoder().encode({
  issuer: ISSUER,
  eventId: 1n,
  kind: EventKind.Meetup,
  recurring: true,
  name: "Solana Builders Meetup",
  metadataHash: new Uint8Array(32).fill(0xab),
  bump: 255,
});

test("index skips accounts that are not ours or do not decode, and keeps the rest", () => {
  const idx = decodeIndex({
    issuer: [],
    session: [],
    review: [],
    event: [
      {
        address: A1,
        raw: { owner: REVIEWS_PROGRAM_ADDRESS, data: eventBytes },
      },
      // same bytes, wrong owner (a look-alike account from another program)
      { address: A2, raw: { owner: SYSTEM, data: eventBytes } },
      // right discriminator, truncated data
      {
        address: A3,
        raw: { owner: REVIEWS_PROGRAM_ADDRESS, data: eventBytes.slice(0, 12) },
      },
    ],
  });
  assert.equal(idx.events.length, 1);
  assert.equal(idx.events[0].address, A1);
  assert.equal(idx.events[0].kind, "Meetup");
  assert.equal(idx.events[0].metadataHash, "ab".repeat(32));
});

test("kindOf rejects a wrong owner and recognises the event discriminator", () => {
  assert.equal(
    kindOf({ owner: REVIEWS_PROGRAM_ADDRESS, data: eventBytes }),
    "event"
  );
  assert.equal(kindOf({ owner: SYSTEM, data: eventBytes }), null);
  assert.equal(kindOf(null), null);
});
