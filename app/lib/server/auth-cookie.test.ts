// Run with: npm test
import assert from "node:assert/strict";
import { test } from "node:test";
import { address } from "@solana/kit";
import { signAuthCookie, verifyAuthCookie } from "./auth-cookie";

const W = address("9GzGc1ZDmYqZ4bGLX3qSSpDuGhkwQZ6S1qxMHB4DfdAB");
const OTHER = address("11111111111111111111111111111111");
const NOW = Date.parse("2026-11-04T15:00:00Z");

test("a fresh cookie returns its wallet", () => {
  assert.equal(verifyAuthCookie("s", signAuthCookie("s", W, NOW), NOW), W);
});

test("a tampered wallet, another secret or an expired cookie is rejected", () => {
  const c = signAuthCookie("s", W, NOW);
  assert.equal(verifyAuthCookie("s", c.replace(W, OTHER), NOW), null);
  assert.equal(verifyAuthCookie("other", c, NOW), null);
  assert.equal(verifyAuthCookie("s", c, NOW + 8 * 3600 * 1000), null);
  assert.equal(verifyAuthCookie("s", undefined, NOW), null);
  assert.equal(verifyAuthCookie("s", "a.b", NOW), null);
});
