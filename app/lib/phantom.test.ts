// Run with: npm test
import assert from "node:assert/strict";
import { test } from "node:test";
import { phantomBrowseLink } from "./phantom";

test("Phantom browse link: url and ref are both URL-encoded", () => {
  const page =
    "https://proofly-chi-two.vercel.app/c/93WkR5jeHVPRM9gzozvAfMkhyKekr77te74URKWpqCgq.Ab-_c9xYz012?x=1&y=2";
  const ref = "https://proofly-chi-two.vercel.app";
  const link = phantomBrowseLink(page, ref);
  assert.equal(
    link,
    "https://phantom.app/ul/browse/" +
      "https%3A%2F%2Fproofly-chi-two.vercel.app%2Fc%2F93WkR5jeHVPRM9gzozvAfMkhyKekr77te74URKWpqCgq.Ab-_c9xYz012%3Fx%3D1%26y%3D2" +
      "?ref=https%3A%2F%2Fproofly-chi-two.vercel.app"
  );
  const u = new URL(link);
  assert.equal(
    decodeURIComponent(u.pathname.slice("/ul/browse/".length)),
    page
  );
  assert.equal(u.searchParams.get("ref"), ref);
  assert.equal(u.searchParams.size, 1); // the page's own query stays inside the encoded url
});
