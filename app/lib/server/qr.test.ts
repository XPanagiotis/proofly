// Run with: npm test
import assert from "node:assert/strict";
import { test } from "node:test";
import { address } from "@solana/kit";
import { HttpError } from "./http";
import { qrForIssuer } from "./qr";
import { codeFor, intervalOf, parseClaimToken, verifyCode } from "./qr-code";

const S = address("11111111111111111111111111111112");
const S2 = address("11111111111111111111111111111113");
const AUTH = address("9GzGc1ZDmYqZ4bGLX3qSSpDuGhkwQZ6S1qxMHB4DfdAB");
const SIGNER = address("11111111111111111111111111111114");
const T0 = 1_793_000_010_000; // 10 s into an interval

test("a code is valid in its interval and the next one, then expires", () => {
  const code = codeFor("k", S, intervalOf(T0));
  assert.equal(code.length, 12);
  assert.ok(verifyCode("k", S, code, T0));
  assert.ok(verifyCode("k", S, code, T0 + 45_000)); // previous interval: still valid
  assert.equal(verifyCode("k", S, code, T0 + 60_000), false); // two intervals later
  assert.equal(verifyCode("k", S2, code, T0), false); // another session
  assert.equal(verifyCode("other", S, code, T0), false); // another secret
});

test("claim token round-trips", () => {
  const code = codeFor("k", S, 1);
  assert.deepEqual(parseClaimToken(`${S}.${code}`), { session: S, code });
  assert.equal(parseClaimToken(`${S}`), null);
  assert.equal(parseClaimToken(`nope.${code}`), null);
});

const base = {
  wallet: AUTH,
  session: S,
  authority: AUTH,
  serverClaimSigner: SIGNER,
  issuedCount: 23,
  maxParticipants: 40,
  claimStart: 0,
  claimEnd: 1,
  secret: "k",
  origin: "https://proofly-chi-two.vercel.app",
  nowMs: T0,
};

test("QR is refused with 409 while the claim signer is not active", () => {
  for (const issuerClaimSigner of [null, AUTH])
    assert.throws(
      () => qrForIssuer({ ...base, issuerClaimSigner }),
      (e: unknown) => e instanceof HttpError && e.status === 409
    );
  const qr = qrForIssuer({ ...base, issuerClaimSigner: SIGNER });
  assert.ok(qr.url.startsWith(`https://proofly-chi-two.vercel.app/c/${S}.`));
  assert.equal(qr.issued, 23);
});
