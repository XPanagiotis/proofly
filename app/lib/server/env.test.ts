// Run with: npm test
import assert from "node:assert/strict";
import { test } from "node:test";
import { serverEnv } from "./env";
import { createServerRpc } from "./rpc";

test("a missing variable throws with its name, only when asked for", () => {
  delete process.env.QR_SECRET;
  assert.throws(
    () => serverEnv("QR_SECRET"),
    /Missing environment variable QR_SECRET/
  );
  process.env.QR_SECRET = "x";
  assert.equal(serverEnv("QR_SECRET"), "x");
  delete process.env.QR_SECRET;
});

test("server RPC refuses a non-devnet host without leaking the URL", () => {
  assert.throws(
    () => createServerRpc("https://mainnet.helius-rpc.com/?api-key=SECRET123"),
    (e: Error) => /devnet/.test(e.message) && !e.message.includes("SECRET123")
  );
  assert.ok(createServerRpc("https://devnet.helius-rpc.com/?api-key=k"));
});
