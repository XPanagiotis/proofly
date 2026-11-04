// Run with: npm test
import assert from "node:assert/strict";
import { test } from "node:test";
import { assertDevnetUrl, isDevnetUrl, maskUrl, toWsUrl } from "./devnet";

const HELIUS = "https://devnet.helius-rpc.com/?api-key=SECRET123";

test("devnet hostnames pass", () => {
  assert.ok(isDevnetUrl("https://api.devnet.solana.com"));
  assert.ok(isDevnetUrl(HELIUS));
});

test("mainnet, a devnet query string, and garbage are rejected", () => {
  assert.equal(isDevnetUrl("https://api.mainnet-beta.solana.com"), false);
  assert.equal(
    isDevnetUrl("https://mainnet.helius-rpc.com/?cluster=devnet"),
    false
  );
  assert.equal(isDevnetUrl("not a url"), false);
  assert.equal(isDevnetUrl(""), false);
});

test("assertDevnetUrl never leaks the URL in its error", () => {
  const bad = "https://mainnet.helius-rpc.com/?api-key=SECRET123";
  assert.throws(
    () => assertDevnetUrl(bad),
    (e: Error) => !e.message.includes("SECRET123") && /devnet/.test(e.message)
  );
  assert.equal(assertDevnetUrl(HELIUS), HELIUS);
});

test("maskUrl hides the api-key", () => {
  const masked = maskUrl(HELIUS);
  assert.ok(!masked.includes("SECRET123"));
  assert.ok(masked.includes("devnet.helius-rpc.com"));
});

test("toWsUrl switches the protocol and keeps the query", () => {
  assert.equal(
    toWsUrl("https://api.devnet.solana.com"),
    "wss://api.devnet.solana.com/"
  );
  assert.equal(
    toWsUrl(HELIUS),
    "wss://devnet.helius-rpc.com/?api-key=SECRET123"
  );
});
