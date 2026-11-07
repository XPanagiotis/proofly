import assert from "node:assert/strict";
import { test } from "node:test";
import { SUPPORT_EMAIL, reportReviewHref } from "./site";

test("reportReviewHref addresses the support inbox and carries the review address", () => {
  const url = new URL(reportReviewHref("Rev1ew"));
  assert.equal(url.protocol, "mailto:");
  assert.equal(url.pathname, SUPPORT_EMAIL);
  assert.equal(url.searchParams.get("subject"), "Report review Rev1ew");
  assert.match(url.searchParams.get("body") ?? "", /^Review address: Rev1ew\n/);
});

test("reportReviewHref encodes spaces as %20, which mail apps read, not as +", () => {
  assert.ok(!reportReviewHref("Rev1ew").includes("+"));
});
