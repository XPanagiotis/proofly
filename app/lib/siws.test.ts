// Run with: npm test
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  generateKeyPairSigner,
  getBase58Decoder,
  signBytes,
} from "@solana/kit";
import {
  buildSiwsMessage,
  newNonce,
  newSiwsFields,
  parseSiwsMessage,
  verifySiws,
} from "./siws";

const NOW = Date.parse("2026-11-04T15:00:00Z");

async function signed(origin = "https://proofly-chi-two.vercel.app") {
  const signer = await generateKeyPairSigner();
  const message = buildSiwsMessage(
    newSiwsFields(origin, signer.address, newNonce(), NOW)
  );
  const sig = await signBytes(
    signer.keyPair.privateKey,
    new TextEncoder().encode(message)
  );
  return { signer, message, signature: getBase58Decoder().decode(sig) };
}

test("a correctly signed message for this domain passes", async () => {
  const { signer, message, signature } = await signed();
  const r = await verifySiws({
    message,
    signature,
    expectedDomain: "proofly-chi-two.vercel.app",
    now: NOW,
  });
  assert.deepEqual(r.ok && r.address, signer.address);
});

test("valid signature but another domain is rejected (phishing site)", async () => {
  const { message, signature } = await signed("https://evil.example");
  const r = await verifySiws({
    message,
    signature,
    expectedDomain: "proofly-chi-two.vercel.app",
    now: NOW,
  });
  assert.deepEqual(r, { ok: false, reason: "wrong domain" });
});

test("a signature by another key is rejected", async () => {
  const a = await signed();
  const b = await signed();
  const r = await verifySiws({
    message: a.message,
    signature: b.signature,
    expectedDomain: "proofly-chi-two.vercel.app",
    now: NOW,
  });
  assert.deepEqual(r, { ok: false, reason: "bad signature" });
});

test("an expired message is rejected", async () => {
  const { message, signature } = await signed();
  const r = await verifySiws({
    message,
    signature,
    expectedDomain: "proofly-chi-two.vercel.app",
    now: NOW + 6 * 60 * 1000,
  });
  assert.deepEqual(r, { ok: false, reason: "message expired" });
});

test("extra lines make the message malformed", async () => {
  const { message } = await signed();
  assert.ok(parseSiwsMessage(message));
  assert.equal(parseSiwsMessage(message + "\nResources: x"), null);
  assert.equal(parseSiwsMessage(message.replace("devnet", "mainnet")), null);
});
