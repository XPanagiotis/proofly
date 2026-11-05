// Run with: npm test
import assert from "node:assert/strict";
import { test } from "node:test";
import { type Address, type ReadonlyUint8Array, address } from "@solana/kit";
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

test("index: expertise credentials keep only Expertise with a topic of the same issuer; Credential.kind is @104", async () => {
  const { getCredentialEncoder, getTopicEncoder, CredentialKind } = await import(
    "../../generated/reviews"
  );
  const { CREDENTIAL_KIND_OFFSET } = await import("./index-data");
  const HOLDER = address("11111111111111111111111111111115");
  const cred = (kind: number, scope: Address = A1, revoked = false) =>
    getCredentialEncoder().encode({
      issuer: ISSUER,
      scope,
      holder: HOLDER,
      kind,
      level: 2,
      issuedAt: 1_000n,
      revoked,
      revokedAt: revoked ? 2_000n : 0n,
      bump: 254,
    });
  const expert = cred(CredentialKind.Expertise);
  assert.equal(expert[Number(CREDENTIAL_KIND_OFFSET)], CredentialKind.Expertise);
  assert.equal(
    cred(CredentialKind.Participation)[Number(CREDENTIAL_KIND_OFFSET)],
    CredentialKind.Participation
  );
  const topic = getTopicEncoder().encode({
    issuer: ISSUER,
    topicId: 1n,
    name: "Solana development",
    bump: 253,
  });
  const own = (data: Uint8Array | ReadonlyUint8Array) => ({
    owner: REVIEWS_PROGRAM_ADDRESS,
    data,
  });
  const idx = decodeIndex({
    issuer: [],
    event: [],
    session: [],
    review: [],
    topic: [{ address: A1, raw: own(topic) }, { address: A3, raw: null }],
    expertise: [
      { address: A2, raw: own(expert) },
      // a Participation credential is not expertise
      { address: A3, raw: own(cred(CredentialKind.Participation)) },
      // scope is not a known topic
      { address: SYSTEM, raw: own(cred(CredentialKind.Expertise, A3, true)) },
    ],
  });
  assert.deepEqual(idx.topics, [
    { address: A1, issuer: ISSUER, topicId: "1", name: "Solana development" },
  ]);
  assert.deepEqual(idx.expertise, [
    {
      address: A2,
      issuer: ISSUER,
      topic: A1,
      holder: HOLDER,
      level: 2,
      issuedAt: 1000,
      revoked: false,
      revokedAt: 0,
    },
  ]);
});
