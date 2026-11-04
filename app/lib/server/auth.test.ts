// Run with: npm test
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  generateKeyPairSigner,
  getBase58Decoder,
  signBytes,
} from "@solana/kit";
import { buildSiwsMessage, newSiwsFields } from "../siws";
import { NONCES_PER_IP, type NonceStore, issueNonce, signIn } from "./auth";
import { HttpError } from "./http";

const HOST = "proofly-chi-two.vercel.app";

/** In-memory twin of the auth_nonces UPDATE … WHERE used_at IS NULL AND expires_at > now(). */
function memoryStore(): NonceStore & {
  rows: Map<string, { exp: Date; used: boolean; ip: string }>;
} {
  const rows = new Map<string, { exp: Date; used: boolean; ip: string }>();
  return {
    rows,
    async insert(nonce, exp, ip) {
      rows.set(nonce, { exp, used: false, ip });
    },
    async deleteExpired(now) {
      for (const [k, r] of rows) if (r.exp <= now) rows.delete(k);
    },
    async countActiveByIp(ip, now) {
      return [...rows.values()].filter((r) => r.ip === ip && r.exp > now)
        .length;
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
  const { nonce } = await issueNonce(store, "203.0.113.7");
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

test("GET /api/auth deletes expired nonces, used or not", async () => {
  const store = memoryStore();
  const t0 = Date.now();
  await issueNonce(store, "203.0.113.7", t0);
  const req = await signedRequest(store);
  await signIn(req, store); // one used, one unused
  assert.equal(store.rows.size, 2);
  await issueNonce(store, "198.51.100.1", t0 + 6 * 60 * 1000);
  assert.equal(store.rows.size, 1);
});

test("GET /api/auth: 429 once an IP holds NONCES_PER_IP unexpired nonces; other IPs and later requests pass", async () => {
  const store = memoryStore();
  const t0 = Date.now();
  for (let i = 0; i < NONCES_PER_IP; i++)
    await issueNonce(store, "203.0.113.7", t0);
  await assert.rejects(
    issueNonce(store, "203.0.113.7", t0),
    (e: unknown) => e instanceof HttpError && e.status === 429
  );
  await issueNonce(store, "198.51.100.1", t0);
  // after 5 minutes the old nonces are deleted, so the IP may sign in again
  await issueNonce(store, "203.0.113.7", t0 + 6 * 60 * 1000);
});
