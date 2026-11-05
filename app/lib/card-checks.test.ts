// Run with: npm test
import assert from "node:assert/strict";
import { test } from "node:test";
import { address } from "@solana/kit";
import { CredentialKind } from "../generated/reviews";
import { type OnChain, hashChip, participantChip } from "./card-checks";

const a = (n: number) => address(`1111111111111111111111111111111${n}`);
const AUTHOR = a(2);
const SESSION = a(3);
const CRED = a(4);
const OTHER = a(5);
const H = "ab".repeat(32);
const d = new Uint8Array(8);

const review = (over: Record<string, unknown> = {}) => ({
  discriminator: d,
  author: AUTHOR,
  session: SESSION,
  event: a(6),
  credential: CRED,
  contentHash: new Uint8Array(32).fill(0xab),
  rating: 4,
  createdAt: 1n,
  bump: 1,
  ...over,
});
const cred = (over: Record<string, unknown> = {}) => ({
  discriminator: d,
  address: CRED,
  issuer: a(7),
  scope: SESSION,
  holder: AUTHOR,
  kind: CredentialKind.Participation,
  level: 0,
  issuedAt: 1n,
  revoked: false,
  revokedAt: 0n,
  bump: 1,
  ...over,
});
const ok = (r = review(), c: ReturnType<typeof cred> | null = cred()): OnChain =>
  ({ status: "ok", review: r, credential: c }) as OnChain;
const shown = { author: AUTHOR, session: SESSION, credential: CRED };

test("participant chip: cyan only when the on-chain review and credential agree", () => {
  assert.equal(participantChip(shown, ok()), "verified");
  assert.equal(participantChip(shown, ok(review(), cred({ revoked: true }))), "warn");
  assert.equal(participantChip(shown, { status: "loading" }), null);
  assert.equal(participantChip(shown, { status: "error" }), "unchecked");
});

test("participant chip: the server's author, session or credential is not trusted", () => {
  // the card shows an author the chain does not have
  assert.equal(participantChip({ ...shown, author: OTHER }, ok()), null);
  assert.equal(participantChip({ ...shown, session: OTHER }, ok()), null);
  // credential of someone else, of another session, expertise, or not the one the review points to
  assert.equal(participantChip(shown, ok(review(), cred({ holder: OTHER }))), null);
  assert.equal(participantChip(shown, ok(review(), cred({ scope: OTHER }))), null);
  assert.equal(participantChip(shown, ok(review(), cred({ kind: CredentialKind.Expertise }))), null);
  assert.equal(participantChip(shown, ok(review(), cred({ address: OTHER }))), null);
  assert.equal(participantChip(shown, ok(null as never, cred())), null);
  assert.equal(participantChip(shown, ok(review(), null)), null);
});

test("hash chip: compared with the on-chain content_hash, not the server's", () => {
  assert.equal(hashChip(H, H, ok()), "verified");
  // the server's hash agrees with the text, the chain does not: ✗
  assert.equal(hashChip(H, H, ok(review({ contentHash: new Uint8Array(32) }))), "bad");
  // the server sent a wrong hash but the text matches the chain: ✓
  assert.equal(hashChip(H, "00".repeat(32), ok()), "verified");
  assert.equal(hashChip(H, H, ok(null as never)), null);
});

test("hash chip: read failed → neutral if it matches the server's hash, ✗ if not; loading → wait", () => {
  assert.equal(hashChip(H, H, { status: "error" }), "unchecked");
  assert.equal(hashChip(H, "00".repeat(32), { status: "error" }), "bad");
  assert.equal(hashChip(H, H, { status: "loading" }), null);
  assert.equal(hashChip(H, "00".repeat(32), { status: "loading" }), "bad");
  assert.equal(hashChip(undefined, H, ok()), null);
});
