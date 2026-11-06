// Run with: npm test
import assert from "node:assert/strict";
import { test } from "node:test";
import type { Step } from "./verify";
import { verifyRow, verifySummary } from "./verify-view";

const HEX = "7f3a0000000000000000000000000000000000000000000000000000000000c21e";
const OTHER = "b90d000000000000000000000000000000000000000000000000000000004e07";
const ADDRESS = "9Gz4aNiC8zyFk7Bvfn1Csy9wxgwZyTLXTVSj5uAkfdAB";

const step = (over: Partial<Step> & Pick<Step, "id" | "state">): Step => ({
  title: "Title",
  body: "Body",
  ...over,
});

test("the summary counts passes and failures from the real states", () => {
  const ok = step({ id: "review", state: "ok" });
  const bad = step({ id: "content", state: "bad" });
  assert.deepEqual(verifySummary([ok, ok, ok, ok, ok]), {
    text: "5/5 pass",
    tone: "pass",
  });
  assert.deepEqual(verifySummary([ok, bad, ok, ok, ok]), {
    text: "4/5 · 1 fail",
    tone: "fail",
  });
  // with photos a tampered review fails two of six steps
  assert.equal(verifySummary([ok, bad, bad, ok, ok, ok]).text, "4/6 · 2 fail");
});

test("only a full pass gets the pass tone", () => {
  const ok = step({ id: "review", state: "ok" });
  const warn = verifySummary([ok, step({ id: "credential", state: "warn" })]);
  assert.deepEqual(warn, { text: "1/2 · 1 warning", tone: "warn" });
  const na = verifySummary([ok, step({ id: "content", state: "na" })]);
  assert.deepEqual(na, { text: "1/2 · 1 n/a", tone: "warn" });
  assert.equal(
    verifySummary([step({ id: "review", state: "bad" })]).tone,
    "fail"
  );
});

test("a label says the check passed only when it did", () => {
  const ids = [
    "review",
    "content",
    "photos",
    "credential",
    "not-issuer",
    "issuer",
  ] as const;
  const good = /exists|^fingerprint matches|^photos match|valid ·|is not the/;
  for (const id of ids) {
    const bad = verifyRow(step({ id, state: "bad" })).label;
    assert.doesNotMatch(bad, good, `${id}: ${bad}`);
  }
  assert.equal(
    verifyRow(step({ id: "content", state: "ok" })).label,
    "fingerprint matches"
  );
  assert.equal(
    verifyRow(step({ id: "content", state: "bad" })).label,
    "fingerprint does not match"
  );
});

test("a failed fingerprint shows both hashes, short, and the reason", () => {
  const row = verifyRow(
    step({
      id: "content",
      state: "bad",
      body: "The text shown is not the text that was signed.",
      hashes: { onchain: HEX, recomputed: OTHER },
    })
  );
  assert.deepEqual(row.hashes, {
    onchain: "7f3a…c21e",
    recomputed: "b90d…4e07",
  });
  assert.equal(row.note, "The text shown is not the text that was signed.");
  assert.equal(row.right, undefined);
});

test("a passed fingerprint shows the hash on the right, no note, no hash block", () => {
  const row = verifyRow(
    step({
      id: "content",
      state: "ok",
      hashes: { onchain: HEX, recomputed: HEX },
    })
  );
  assert.deepEqual(row.right, { text: "sha-256 7f3a…c21e" });
  assert.equal(row.note, undefined);
  assert.equal(row.hashes, undefined);
});

test("a removed review keeps the moderator's words and the on-chain hash", () => {
  const row = verifyRow(
    step({
      id: "content",
      state: "na",
      title: "Removed by moderator",
      body: "Reason: spam.",
      hashes: { onchain: HEX },
    })
  );
  assert.equal(row.label, "removed by moderator");
  assert.equal(row.note, "Reason: spam.");
  assert.deepEqual(row.hashes, { onchain: "7f3a…c21e", recomputed: undefined });
});

test("an invalid salt is shown as words, not cut like a hash", () => {
  const row = verifyRow(
    step({
      id: "content",
      state: "bad",
      hashes: { onchain: HEX, recomputed: "(invalid salt)" },
    })
  );
  assert.equal(row.hashes?.recomputed, "(invalid salt)");
});

test("the address on the right links to the Explorer", () => {
  const path = `/address/${ADDRESS}`;
  const expected = { text: "9Gz4…fdAB", path };
  const links = [{ label: "Review", path }];
  assert.deepEqual(
    verifyRow(step({ id: "review", state: "ok", links })).right,
    expected
  );
  assert.deepEqual(
    verifyRow(
      step({
        id: "issuer",
        state: "ok",
        links: [{ label: "Session", path: "/address/x" }, ...links],
      })
    ).right,
    expected
  );
  assert.deepEqual(
    verifyRow(step({ id: "not-issuer", state: "ok" }), ADDRESS).right,
    expected
  );
  assert.equal(
    verifyRow(step({ id: "not-issuer", state: "bad" }), ADDRESS).right,
    undefined
  );
});
