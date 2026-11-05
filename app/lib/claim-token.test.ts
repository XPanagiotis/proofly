// Run with: npm test
import assert from "node:assert/strict";
import { test } from "node:test";
import { claimPathFromInput, parseClaimToken } from "./claim-token";

const ORIGIN = "https://proofly.example";
const S = "9GzGc1ZDmYqZ4bGLX3qSSpDuGhkwQZ6S1qxMHB4DfdAB";
const CODE = "Ab3_-xYz09Qw";
const TOKEN = `${S}.${CODE}`;
const PATH = `/c/${TOKEN}`;

const ok = (input: string, origin = ORIGIN) => {
  const r = claimPathFromInput(input, origin);
  assert.ok(r.ok, `expected ok for ${input}`);
  return r.ok ? r.path : "";
};
const no = (input: string, origin = ORIGIN) => {
  const r = claimPathFromInput(input, origin);
  assert.equal(r.ok, false, `expected rejection for ${input}`);
  return r.ok ? "" : r.error;
};

test("claim link: the full URL of this site and the bare token both open /c/<token>", () => {
  assert.equal(ok(`${ORIGIN}${PATH}`), PATH);
  assert.equal(ok(`  ${ORIGIN}${PATH}\n`), PATH);
  assert.equal(ok(TOKEN), PATH);
  // query and fragment are dropped: the path is rebuilt from session and code
  assert.equal(ok(`${ORIGIN}${PATH}?x=1#y`), PATH);
  // encoded dot
  assert.equal(ok(`${ORIGIN}/c/${S}%2E${CODE}`), PATH);
  assert.equal(ok(`http://localhost:3000${PATH}`, "http://localhost:3000"), PATH);
});

test("claim link: another host, scheme or port is refused, never followed", () => {
  assert.match(no(`https://evil.example${PATH}`), /not from proofly\.example/);
  assert.match(no(`https://proofly.example.evil.com${PATH}`), /not from/);
  assert.match(no(`https://evil.example/?u=${ORIGIN}${PATH}`), /not from/);
  assert.match(no(`https://user@evil.example${PATH}`), /not from/);
  no(`http://proofly.example${PATH}`);
  no(`https://proofly.example:8443${PATH}`);
  no(`javascript:alert(1)//${TOKEN}`);
  no(`data:text/html,${PATH}`);
  no(`//evil.example${PATH}`);
  no(PATH); // a bare path is not one of the two forms
});

test("claim link: wrong path or token on this site is refused", () => {
  no(`${ORIGIN}/c/${TOKEN}/x`);
  no(`${ORIGIN}/e/${TOKEN}`);
  no(`${ORIGIN}/c/`);
  no(`${ORIGIN}/c/${S}.short`);
  no(`${ORIGIN}/c/notanaddress.${CODE}`);
  no(`${ORIGIN}/c/%E0%A4%A`); // bad percent-encoding
  no(`${S}.${CODE}x`);
  no(`${S}`);
  assert.match(no("   "), /Paste a claim link/);
});

test("claim link: whatever is accepted is exactly /c/ + a token that parses", () => {
  for (const input of [TOKEN, `${ORIGIN}${PATH}`, `${ORIGIN}${PATH}?a`]) {
    const path = ok(input);
    assert.ok(path.startsWith("/c/"));
    assert.ok(parseClaimToken(path.slice(3)));
  }
});

test("claim code expired: the server's message, or the page open longer than 60 s", async () => {
  const { claimCodeExpired, CLAIM_CODE_EXPIRED } = await import("./claim-token");
  assert.equal(claimCodeExpired({ openedAtMs: 0, nowMs: 60_000 }), false);
  assert.equal(claimCodeExpired({ openedAtMs: 0, nowMs: 60_001 }), true);
  assert.equal(
    claimCodeExpired({ openedAtMs: 0, nowMs: 1_000, serverError: CLAIM_CODE_EXPIRED }),
    true
  );
  assert.equal(
    claimCodeExpired({ openedAtMs: 0, nowMs: 1_000, serverError: "Session is full" }),
    false
  );
});
