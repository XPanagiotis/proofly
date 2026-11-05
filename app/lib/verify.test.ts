// Run with: npm test
import assert from "node:assert/strict";
import { test } from "node:test";
import { address, none, some } from "@solana/kit";
import { CredentialKind, EventKind } from "../generated/reviews";
import { reviewHash, toHex } from "./hash";
import { type VerifyInput, verifyReview } from "./verify";

const a = (n: number) => address(`1111111111111111111111111111111${n}`);
const AUTHOR = a(2);
const AUTH = a(3);
const SIGNER = a(4);
const ISSUER = a(5);
const EVENT = a(6);
const SESSION = a(7);
const CRED = a(8);
const REVIEW = a(9);
const OTHER = address("9Gz4aNiC8zyFk7Bvfn1Csy9wxgwZyTLXTVSj5uAkfdAB");

const SALT = new Uint8Array(16).fill(7);
const SALT_HEX = toHex(SALT);
const TEXT = "Καλό workshop!";
const d = new Uint8Array(8);

async function base(): Promise<VerifyInput> {
  return {
    reviewAddress: REVIEW,
    expectedReviewPda: REVIEW,
    review: {
      discriminator: d,
      author: AUTHOR,
      session: SESSION,
      event: EVENT,
      credential: CRED,
      contentHash: await reviewHash(SALT, TEXT),
      rating: 5,
      createdAt: 100n,
      bump: 1,
    },
    expectedCredentialPda: CRED,
    credential: {
      discriminator: d,
      issuer: ISSUER,
      scope: SESSION,
      holder: AUTHOR,
      kind: CredentialKind.Participation,
      level: 0,
      issuedAt: 50n,
      revoked: false,
      revokedAt: 0n,
      bump: 1,
    },
    session: {
      discriminator: d,
      event: EVENT,
      issuer: ISSUER,
      sessionId: 1n,
      startsAt: 0n,
      place: "Online",
      metadataHash: new Uint8Array(32),
      claimStart: 0n,
      claimEnd: 1n,
      maxParticipants: 10,
      issuedCount: 1,
      bump: 1,
    },
    event: {
      discriminator: d,
      issuer: ISSUER,
      eventId: 1n,
      kind: EventKind.Workshop,
      recurring: false,
      name: "E",
      metadataHash: new Uint8Array(32),
      bump: 1,
    },
    issuer: {
      discriminator: d,
      creator: AUTH,
      authority: AUTH,
      claimSigner: some(SIGNER),
      name: "Issuer",
      bump: 1,
    },
    content: { status: "active", text: TEXT, salt: SALT_HEX },
  };
}

const states = async (v: VerifyInput) =>
  Object.fromEntries((await verifyReview(v)).map((s) => [s.id, s.state]));

test("verify: a genuine review passes every step", async () => {
  assert.deepEqual(await states(await base()), {
    review: "ok",
    content: "ok",
    credential: "ok",
    "not-issuer": "ok",
    issuer: "ok",
  });
});

test("verify: missing review or wrong PDA stops at step 1", async () => {
  const v = await base();
  assert.deepEqual(await states({ ...v, review: null }), { review: "bad" });
  assert.deepEqual(await states({ ...v, expectedReviewPda: OTHER }), {
    review: "bad",
  });
});

test("verify: one changed letter in the text is ✗, with both hashes", async () => {
  const v = await base();
  const steps = await verifyReview({
    ...v,
    content: { status: "active", text: "Καλό workshop.", salt: SALT_HEX },
  });
  const c = steps.find((s) => s.id === "content")!;
  assert.equal(c.state, "bad");
  assert.notEqual(c.hashes!.onchain, c.hashes!.recomputed);
});

test("verify: removed text is – and the rest still checks out", async () => {
  const v = await base();
  const s = await states({
    ...v,
    content: { status: "removed", text: null, salt: null },
  });
  assert.equal(s.content, "na");
  assert.equal(s.credential, "ok");
});

test("verify: a removed review shows the reason, keeps the on-chain fingerprint and says the rating still counts", async () => {
  const v = await base();
  const steps = await verifyReview({
    ...v,
    content: {
      status: "removed",
      text: null,
      salt: null,
      removedReason: "Personal data",
    },
  });
  const content = steps.find((x) => x.id === "content")!;
  assert.equal(content.title, "Removed by moderator");
  assert.match(content.body, /Reason: Personal data\./);
  assert.match(content.body, /author, the credential and the rating/);
  assert.equal(
    content.hashes!.onchain,
    toHex(new Uint8Array(v.review!.contentHash))
  );
  assert.equal(content.hashes!.recomputed, undefined);
  const review = steps.find((x) => x.id === "review")!;
  assert.match(
    review.body,
    /Rating \d \/ 5, which still counts in the averages/
  );
  assert.equal(steps.find((x) => x.id === "credential")!.state, "ok");
  assert.equal(steps.find((x) => x.id === "not-issuer")!.state, "ok");
});

test("verify: credential of another person or another session is ✗", async () => {
  const v = await base();
  assert.equal(
    (await states({ ...v, credential: { ...v.credential!, holder: OTHER } }))
      .credential,
    "bad"
  );
  assert.equal(
    (await states({ ...v, credential: { ...v.credential!, scope: OTHER } }))
      .credential,
    "bad"
  );
  assert.equal(
    (
      await states({
        ...v,
        credential: { ...v.credential!, kind: CredentialKind.Expertise },
      })
    ).credential,
    "bad"
  );
  assert.equal(
    (await states({ ...v, expectedCredentialPda: OTHER })).credential,
    "bad"
  );
  assert.equal((await states({ ...v, credential: null })).credential, "bad");
});

test("verify: a revoked credential is ⚠ 'Revoked after this review was written', not ✗", async () => {
  const v = await base();
  const steps = await verifyReview({
    ...v,
    credential: { ...v.credential!, revoked: true, revokedAt: 1_793_700_000n },
  });
  const c = steps.find((s) => s.id === "credential")!;
  assert.equal(c.state, "warn");
  assert.equal(c.title, "Revoked after this review was written");
  assert.match(c.body, /revoked it on /);
});

test("verify: author = authority or = claim signer is ✗", async () => {
  const v = await base();
  const asAuthor = (author: typeof AUTHOR) => ({
    ...v,
    review: { ...v.review!, author },
    credential: { ...v.credential!, holder: author },
  });
  assert.equal((await states(asAuthor(AUTH)))["not-issuer"], "bad");
  assert.equal((await states(asAuthor(SIGNER)))["not-issuer"], "bad");
  assert.equal(
    (
      await states({
        ...asAuthor(SIGNER),
        issuer: { ...v.issuer!, claimSigner: none() },
      })
    )["not-issuer"],
    "ok"
  );
});

test("verify: review, session, event and issuer must belong together", async () => {
  const v = await base();
  assert.equal(
    (await states({ ...v, event: { ...v.event!, issuer: OTHER } })).issuer,
    "bad"
  );
  assert.equal(
    (await states({ ...v, review: { ...v.review!, event: OTHER } })).issuer,
    "bad"
  );
});

test("verify with photos: all downloaded and matching is ✓, a missing photo is ⚠ only on Photos", async () => {
  const { sha256Hex, reviewHash: rh } = await import("./hash");
  const bytes = ["p1", "p2"].map((p) => new TextEncoder().encode(p));
  const shas = await Promise.all(bytes.map(sha256Hex));
  const v = await base();
  v.review!.contentHash = await rh(SALT, TEXT, bytes);
  const content = (photos: VerifyInput["content"]["photos"]) => ({
    ...v,
    content: { status: "active" as const, text: TEXT, salt: SALT_HEX, photos },
  });

  const all = await verifyReview(
    content(
      shas.map((s) => ({ sha256: s, status: "active" as const, fetched: s }))
    )
  );
  assert.equal(all.find((s) => s.id === "content")!.state, "ok");
  assert.equal(all.find((s) => s.id === "photos")!.state, "ok");

  const missing = await verifyReview(
    content([
      { sha256: shas[0], status: "active", fetched: shas[0] },
      { sha256: shas[1], status: "missing", fetched: null },
    ])
  );
  assert.equal(missing.find((s) => s.id === "content")!.state, "ok");
  const ph = missing.find((s) => s.id === "photos")!;
  assert.equal(ph.state, "warn");
  assert.match(ph.body, /1 photo not uploaded/);
});

test("verify with photos: bytes that differ from the signed ones are ✗", async () => {
  const { sha256Hex, reviewHash: rh } = await import("./hash");
  const bytes = [new TextEncoder().encode("p1")];
  const sha = await sha256Hex(bytes[0]);
  const other = await sha256Hex(new TextEncoder().encode("swapped"));
  const v = await base();
  v.review!.contentHash = await rh(SALT, TEXT, bytes);
  v.content = {
    status: "active",
    text: TEXT,
    salt: SALT_HEX,
    photos: [{ sha256: sha, status: "active", fetched: other }],
  };
  const steps = await verifyReview(v);
  assert.equal(steps.find((s) => s.id === "content")!.state, "bad");
  assert.equal(steps.find((s) => s.id === "photos")!.state, "bad");
});

test("verify: the Issuer row links to the issuer page on this site", async () => {
  const v = await base();
  const steps = await verifyReview(v);
  const issuer = steps.find((x) => x.id === "issuer")!;
  assert.equal(issuer.state, "ok");
  assert.equal(issuer.page?.href, `/i/${v.session!.issuer}`);
});
