// Run with: npm test
// GET /api/auth/me (app/api/auth/me/route.ts): the wallet of a valid cookie, else {wallet: null};
// never a database write, a nonce or an RPC call. Every network call (Supabase, RPC) goes through
// fetch, so a fetch that records calls must see none.
import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import { address } from "@solana/kit";
import { NextRequest } from "next/server";
import { GET } from "../../api/auth/me/route";
import { AUTH_COOKIE, signAuthCookie } from "./auth-cookie";

const SECRET = "test-auth-secret";
const W = address("9GzGc1ZDmYqZ4bGLX3qSSpDuGhkwQZ6S1qxMHB4DfdAB");
const OTHER = address("11111111111111111111111111111111");

let fetches = 0;
const realFetch = globalThis.fetch;
const saved = { ...process.env };

beforeEach(() => {
  fetches = 0;
  globalThis.fetch = (async () => {
    fetches++;
    throw new Error("no network in this test");
  }) as typeof fetch;
  process.env.AUTH_SECRET = SECRET;
  // If the route touched Supabase or the RPC, these would let it try (and fetch would count it).
  process.env.SUPABASE_URL = "https://example.supabase.co";
  process.env.SUPABASE_SECRET_KEY = "x";
  process.env.RPC_URL = "https://example.invalid";
});

afterEach(() => {
  globalThis.fetch = realFetch;
  process.env = { ...saved };
});

async function me(cookie?: string) {
  const req = new NextRequest("http://localhost:3000/api/auth/me", {
    headers: cookie ? { cookie: `${AUTH_COOKIE}=${cookie}` } : {},
  });
  const res = GET(req);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("cache-control"), "no-store");
  return (await res.json()) as { wallet: string | null; expiresAt?: string };
}

test("a valid cookie → {wallet, expiresAt} (8 hours ahead); no fetch", async () => {
  const before = Date.now();
  const body = await me(signAuthCookie(SECRET, W));
  assert.equal(body.wallet, W);
  const exp = Date.parse(body.expiresAt!);
  assert.ok(exp > before + 8 * 3600_000 - 2_000 && exp <= Date.now() + 8 * 3600_000);
  assert.equal(fetches, 0);
});

test("an expired cookie → {wallet: null}", async () => {
  const old = signAuthCookie(SECRET, W, Date.now() - 8 * 3600_000 - 1_000);
  assert.deepEqual(await me(old), { wallet: null });
  assert.equal(fetches, 0);
});

test("a tampered cookie (other wallet, other secret, broken tag) → {wallet: null}", async () => {
  const c = signAuthCookie(SECRET, W);
  assert.deepEqual(await me(c.replace(W, OTHER)), { wallet: null });
  assert.deepEqual(await me(signAuthCookie("other-secret", W)), { wallet: null });
  assert.deepEqual(await me(`${c.slice(0, -1)}${c.endsWith("A") ? "B" : "A"}`), { wallet: null });
  assert.equal(fetches, 0);
});

test("no cookie → {wallet: null}; no nonce, no database, no RPC (zero fetch calls)", async () => {
  assert.deepEqual(await me(), { wallet: null });
  assert.equal(fetches, 0);
});
