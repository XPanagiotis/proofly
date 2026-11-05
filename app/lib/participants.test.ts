// Run with: npm test
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  type Address,
  type Instruction,
  type InstructionWithData,
  address,
  generateKeyPairSigner,
} from "@solana/kit";
import {
  CredentialKind,
  REVIEWS_PROGRAM_ADDRESS,
  REVOKE_CREDENTIAL_DISCRIMINATOR,
} from "../generated/reviews";
import { issuerAddress, revokeCredentialIx } from "./issuer-tx";
import { participantRows } from "./participants";

const S = address("11111111111111111111111111111112");
const C1 = address("11111111111111111111111111111113");
const C2 = address("11111111111111111111111111111114");
const C3 = address("11111111111111111111111111111115");
const ALICE = address("11111111111111111111111111111116");
const BOB = address("11111111111111111111111111111117");
const R1 = address("11111111111111111111111111111118");

const cred = (
  a: Address,
  holder: Address,
  issuedAt: bigint,
  over: { kind?: CredentialKind; revoked?: boolean; revokedAt?: bigint } = {}
) => ({
  address: a,
  holder,
  scope: S,
  kind: CredentialKind.Participation,
  issuedAt,
  revoked: false,
  revokedAt: 0n,
  ...over,
});

test("participants: participation only, oldest first, revoked with its time, review attached", () => {
  const rows = participantRows(
    [
      cred(C1, BOB, 200n, { revoked: true, revokedAt: 500n }),
      cred(C2, ALICE, 100n),
      cred(C3, ALICE, 50n, { kind: CredentialKind.Expertise }),
    ],
    [{ address: R1, credential: C1, author: BOB, rating: 2, createdAt: 300 }]
  );
  assert.deepEqual(rows, [
    { credential: C2, holder: ALICE, issuedAt: 100, revoked: false, revokedAt: null, review: null },
    {
      credential: C1,
      holder: BOB,
      issuedAt: 200,
      revoked: true,
      revokedAt: 500,
      review: { address: R1, rating: 2, createdAt: 300 },
    },
  ]);
});

test("participants: a review by someone else on this credential is not attached", () => {
  const rows = participantRows(
    [cred(C1, BOB, 1n)],
    [{ address: R1, credential: C1, author: ALICE, rating: 5, createdAt: 2 }]
  );
  assert.equal(rows[0].review, null);
});

test("revoke: revoke_credential with issuer, credential and the authority as signer", async () => {
  const authority = await generateKeyPairSigner();
  const issuer = await issuerAddress(authority.address);
  const ix = revokeCredentialIx(issuer, authority, C1) as Instruction &
    InstructionWithData<Uint8Array>;
  assert.equal(ix.programAddress, REVIEWS_PROGRAM_ADDRESS);
  assert.deepEqual([...ix.data], [...REVOKE_CREDENTIAL_DISCRIMINATOR]);
  const accounts = ix.accounts!.map((a) => a.address);
  assert.deepEqual(accounts.slice(0, 3), [issuer, C1, authority.address]);
  const signer = ix.accounts![2] as { signer?: unknown };
  assert.equal(signer.signer, authority);
});
