// Run with: npm test
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  generateKeyPairSigner,
  getBase58Decoder,
  signBytes,
} from "@solana/kit";
import { buildSiwsMessage, newSiwsFields } from "../siws";
import { type NonceStore, issueNonce, signIn } from "./auth";
import { HttpError } from "./http";

const HOST = "proofly-chi-two.vercel.app";

/** In-memory twin of the auth_nonces UPDATE … WHERE used_at IS NULL AND expires_at > now(). */
function memoryStore(): NonceStore & {
  rows: Map<string, { exp: Date; used: boolean }>;
} {
  const rows = new Map<string, { exp: Date; used: boolean }>();
  return {
    rows,
    async insert(nonce, exp) {
      rows.set(nonce, { exp, used: false });
    },
    async consume(nonce, now) {
      const r = rows.get(nonce);
      if (!r || r.used || r.exp <= now) return false;
      r.used = true;
      return true;
    },
  };
}

async function signedRequest(store: NonceStore, origin = `https://${HOST}`) {
  const signer = await generateKeyPairSigner();
  const { nonce } = await issueNonce(store);
  const message = buildSiwsMessage(
    newSiwsFields(origin, signer.address, nonce)
  );
  const sig = await signBytes(
    signer.keyPair.privateKey,
    new TextEncoder().encode(message)
  );
  return {
    signer,
    message,
    signature: getBase58Decoder().decode(sig),
    host: HOST,
  };
}

const is401 = (e: unknown) => e instanceof HttpError && e.status === 401;

test("sign-in succeeds once; replaying the same signed message is rejected", async () => {
  const store = memoryStore();
  const req = await signedRequest(store);
  assert.equal(await signIn(req, store), req.signer.address);
  await assert.rejects(signIn(req, store), is401);
});

test("a message for another domain is rejected and does not burn the nonce", async () => {
  const store = memoryStore();
  const req = await signedRequest(store, "https://evil.example");
  await assert.rejects(signIn(req, store), is401);
  assert.equal([...store.rows.values()][0].used, false);
});
