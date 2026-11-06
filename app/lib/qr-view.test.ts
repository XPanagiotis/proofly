// Run with: npm test
import assert from "node:assert/strict";
import { test } from "node:test";
import { CredentialKind } from "../generated/reviews";
import type { CredentialAccount } from "./chain";
import {
  claimAge,
  latestClaims,
  ringOffset,
  shortClaimUrl,
} from "./qr-view";

const cred = (
  holder: string,
  issuedAt: number,
  over: Partial<CredentialAccount> = {}
) =>
  ({
    holder,
    issuedAt: BigInt(issuedAt),
    kind: CredentialKind.Participation,
    revoked: false,
    ...over,
  }) as CredentialAccount;

test("latestClaims: the 5 newest, newest first", () => {
  const list = [1, 7, 3, 5, 2, 6, 4].map((n) => cred(`w${n}`, n));
  assert.deepEqual(
    latestClaims(list).map((c) => c.holder),
    ["w7", "w6", "w5", "w4", "w3"]
  );
  assert.equal(latestClaims(list)[0].issuedAt, 7);
});

test("latestClaims: no revoked credential, no expertise credential", () => {
  const list = [
    cred("gone", 9, { revoked: true }),
    cred("expert", 8, { kind: CredentialKind.Expertise }),
    cred("kept", 1),
  ];
  assert.deepEqual(
    latestClaims(list).map((c) => c.holder),
    ["kept"]
  );
});

test("claimAge", () => {
  assert.equal(claimAge(100, 101), "just now");
  assert.equal(claimAge(100, 99), "just now"); // a clock a little behind the chain
  assert.equal(claimAge(100, 112), "12 s ago");
  assert.equal(claimAge(100, 100 + 180), "3 min ago");
  assert.equal(claimAge(100, 100 + 7300), "2 h ago");
  assert.equal(claimAge(100, 100 + 2 * 86400), "2 d ago");
});

test("ringOffset is clamped to a 30 s code", () => {
  assert.equal(ringOffset(30), 0);
  assert.equal(ringOffset(15), 50);
  assert.equal(ringOffset(0), 100);
  assert.equal(ringOffset(45), 0);
  assert.equal(ringOffset(-3), 100);
});

test("shortClaimUrl", () => {
  assert.equal(
    shortClaimUrl(
      "https://x.vercel.app/c/Cg9C5Xv4Ns2eDFuMHKWaKk9Yn2UwkYXE7yAqRosmEM97.k3F9xQ"
    ),
    "x.vercel.app/c/Cg9C…EM97.k3F9xQ"
  );
  assert.equal(shortClaimUrl("https://x.app/other"), "x.app/other");
  assert.equal(shortClaimUrl("not a url"), "not a url");
});
