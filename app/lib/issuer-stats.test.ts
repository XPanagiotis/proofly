// Run with: npm test
import assert from "node:assert/strict";
import { test } from "node:test";
import { getAddressDecoder } from "@solana/kit";
import { CredentialKind } from "../generated/reviews";
import {
  type IssuerCredential,
  formatDelay,
  issuerStats,
  revokedAfterReview,
} from "./issuer-stats";
import type { IndexData, ReviewDto } from "./server/index-data";

const a = (n: number) => getAddressDecoder().decode(new Uint8Array(32).fill(n));
const ISS = a(12);
const OTHER = a(13);
const EV = a(14);
const EV2 = a(15);
const S1 = a(16);
const S2 = a(17);
const SX = a(18); // another issuer's session

const session = (
  addr: typeof S1,
  event: typeof EV,
  issuer: typeof ISS,
  n: number
) =>
  ({
    address: addr,
    event,
    issuer,
    issuedCount: n,
  }) as IndexData["sessions"][number];
const review = (
  n: number,
  s: typeof S1,
  rating: number,
  cred: number,
  at: number
): ReviewDto => ({
  address: a(30 + n),
  author: a(40 + n),
  session: s,
  event: s === S2 ? EV2 : EV,
  credential: a(50 + cred),
  contentHash: "00".repeat(32),
  rating,
  createdAt: at,
});
const cred = (
  n: number,
  over: Partial<IssuerCredential> = {}
): IssuerCredential => ({
  address: a(50 + n),
  issuer: ISS,
  scope: S1,
  holder: a(40 + n),
  kind: CredentialKind.Participation,
  issuedAt: 1000n,
  revoked: false,
  revokedAt: 0n,
  ...over,
});

const index = {
  issuers: [],
  events: [
    { address: EV, issuer: ISS },
    { address: EV2, issuer: ISS },
    { address: a(19), issuer: OTHER },
  ],
  sessions: [
    session(S1, EV, ISS, 3),
    session(S2, EV2, ISS, 2),
    session(SX, a(19), OTHER, 9),
  ],
  reviews: [
    review(1, S1, 5, 1, 2000),
    review(2, S1, 2, 2, 2100), // its text was removed by a moderator: still on-chain, still counts
    review(3, S2, 2, 3, 2200),
    review(4, SX, 1, 4, 2300), // another issuer
  ],
  fetchedAt: "",
} as unknown as IndexData;

test("average and counts: only this issuer's events, sessions and reviews", () => {
  const s = issuerStats(index, ISS, null);
  assert.equal(s.events, 2);
  assert.equal(s.sessions, 2);
  assert.equal(s.reviews, 3);
  assert.equal(s.average, 3); // (5 + 2 + 2) / 3, the moderated review included (A7)
  assert.equal(s.claimedCount, 5);
  assert.equal(s.credentials, null); // not read from the RPC yet
});

test("a withdrawn review (closed on-chain, so not in the index) does not count", () => {
  const without = {
    ...index,
    reviews: index.reviews.filter((r) => r.rating !== 5),
  };
  assert.equal(issuerStats(without, ISS, null).average, 2);
  assert.equal(issuerStats(without, ISS, null).reviews, 2);
});

test("no reviews → average null", () => {
  assert.equal(issuerStats({ ...index, reviews: [] }, ISS, null).average, null);
});

test("credentials: issued by kind and revoked; another issuer's are left out", () => {
  const s = issuerStats(index, ISS, [
    cred(1),
    cred(2, { revoked: true, revokedAt: 2100n + 3600n }),
    cred(3, { kind: CredentialKind.Expertise }),
    cred(5, { revoked: true, revokedAt: 500n }), // revoked, no review
    cred(4, { issuer: OTHER, revoked: true, revokedAt: 9999n }),
  ]).credentials!;
  assert.equal(s.issued, 4);
  assert.equal(s.participation, 3);
  assert.equal(s.expertise, 1);
  assert.equal(s.revoked, 2);
  assert.equal(s.revokedAfterReview.length, 1);
  assert.equal(s.revokedAfterReview[0].review.address, a(32));
  assert.equal(s.revokedAfterReview[0].review.rating, 2);
  assert.equal(s.revokedAfterReview[0].afterSeconds, 3600);
});

test("revoked after review: newest revocation first, gap in seconds, never negative", () => {
  const list = revokedAfterReview(index.reviews, [
    cred(1, { revoked: true, revokedAt: 2000n + 60n }),
    cred(3, { revoked: true, revokedAt: 2200n + 86400n }),
    cred(2, { revoked: true, revokedAt: 1000n }), // before the review: impossible, left out
    cred(9, { revoked: true, revokedAt: 5000n }), // no review uses it
  ]);
  assert.deepEqual(
    list.map((x) => [x.review.address, x.afterSeconds]),
    [
      [a(33), 86400],
      [a(31), 60],
    ]
  );
});

test("a revoked credential whose review was withdrawn is a revocation, not one after a review", () => {
  const s = issuerStats(
    { ...index, reviews: index.reviews.filter((r) => r.address !== a(31)) },
    ISS,
    [cred(1, { revoked: true, revokedAt: 9000n })]
  ).credentials!;
  assert.equal(s.revoked, 1);
  assert.equal(s.revokedAfterReview.length, 0);
});

test("formatDelay", () => {
  assert.equal(formatDelay(0), "0 s");
  assert.equal(formatDelay(42), "42 s");
  assert.equal(formatDelay(60), "1 min");
  assert.equal(formatDelay(3600), "1 h");
  assert.equal(formatDelay(3700), "1 h 1 min");
  assert.equal(formatDelay(86400), "1 d");
  assert.equal(formatDelay(200000), "2 d 7 h");
  assert.equal(formatDelay(-5), "0 s");
});
