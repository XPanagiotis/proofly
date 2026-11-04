// Run with: npm test
import assert from "node:assert/strict";
import { test } from "node:test";
import { generateKeyPairSigner } from "@solana/kit";
import {
  CLAIM_SIGNER_TTL_MS,
  getClaimSignerInfo,
  resetClaimSignerCache,
} from "./claim-signer-info";

test("claim-signer info: one getBalance per 10 s, low below 0.5 SOL, failures not cached", async () => {
  resetClaimSignerCache();
  const { address } = await generateKeyPairSigner();
  let calls = 0;
  let lamports = 400_000_000n;
  const balance = async () => {
    calls++;
    return lamports;
  };
  const t0 = 1_000_000;
  assert.deepEqual(await getClaimSignerInfo(address, balance, t0), { address, low: true });
  lamports = 600_000_000n;
  await getClaimSignerInfo(address, balance, t0 + CLAIM_SIGNER_TTL_MS - 1);
  assert.equal(calls, 1);
  assert.deepEqual(await getClaimSignerInfo(address, balance, t0 + CLAIM_SIGNER_TTL_MS), { address, low: false });
  assert.equal(calls, 2);

  const failing = async () => {
    calls++;
    throw new Error("rpc down");
  };
  await assert.rejects(getClaimSignerInfo(address, failing, t0 + 3 * CLAIM_SIGNER_TTL_MS));
  await getClaimSignerInfo(address, balance, t0 + 3 * CLAIM_SIGNER_TTL_MS + 1);
  assert.equal(calls, 4); // the failure was not cached
});
