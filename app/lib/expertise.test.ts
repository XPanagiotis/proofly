// Run with: npm test
import assert from "node:assert/strict";
import { test } from "node:test";
import { address } from "@solana/kit";
import { expertiseOf, topicName } from "./expertise";
import type { ExpertiseDto, IndexData } from "./server/index-data";

const ISS = address("9GzGc1ZDmYqZ4bGLX3qSSpDuGhkwQZ6S1qxMHB4DfdAB");
const ISS2 = address("11111111111111111111111111111115");
const T1 = address("11111111111111111111111111111112");
const T2 = address("11111111111111111111111111111113");
const ALICE = address("11111111111111111111111111111116");
const BOB = address("11111111111111111111111111111117");

const cred = (n: number, over: Partial<ExpertiseDto>): ExpertiseDto => ({
  address: address(`1111111111111111111111111111111${String.fromCharCode(65 + n)}`),
  issuer: ISS,
  topic: T1,
  holder: ALICE,
  level: 1,
  issuedAt: 100,
  revoked: false,
  revokedAt: 0,
  ...over,
});

const index = {
  issuers: [
    { address: ISS, name: "Proofly Labs" },
    { address: ISS2, name: "Other" },
  ],
  topics: [
    { address: T1, issuer: ISS, topicId: "1", name: "Solana development" },
    { address: T2, issuer: ISS, topicId: "2", name: "Anchor" },
  ],
  expertise: [
    cred(0, { topic: T1, level: 2 }),
    cred(1, { topic: T2, level: 3 }),
    cred(2, { topic: T1, holder: BOB, level: 1 }),
    cred(3, { topic: T2, holder: BOB, revoked: true, revokedAt: 200 }),
  ],
} as unknown as IndexData;

test("expertise: the holder's badges with topic, level and issuer, highest level first", () => {
  const b = expertiseOf(index, ALICE);
  assert.deepEqual(
    b.map((x) => [x.topic, x.level, x.issuerName, x.issuer]),
    [
      ["Anchor", 3, "Proofly Labs", ISS],
      ["Solana development", 2, "Proofly Labs", ISS],
    ]
  );
});

test("expertise: a revoked credential gets no badge", () => {
  const b = expertiseOf(index, BOB);
  assert.deepEqual(b.map((x) => x.topic), ["Solana development"]);
});

test("expertise: no badge without the topic, with a topic of another issuer, or from an old index", () => {
  const foreign = {
    ...index,
    topics: [{ address: T1, issuer: ISS2, topicId: "1", name: "X" }],
  } as unknown as IndexData;
  assert.deepEqual(expertiseOf(foreign, ALICE).map((x) => x.topic), []);
  assert.deepEqual(expertiseOf({ issuers: [] } as unknown as IndexData, ALICE), []);
  assert.deepEqual(expertiseOf(undefined, ALICE), []);
});

test("expertise: topicName", () => {
  assert.equal(topicName(index, T2), "Anchor");
  assert.equal(topicName(index, ALICE), undefined);
});
