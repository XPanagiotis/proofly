import assert from "node:assert/strict";
import { test } from "node:test";
import { parseHiddenAuthors, toggleHiddenAuthor } from "./hidden-authors";

test("parseHiddenAuthors reads a list and ignores anything else", () => {
  assert.deepEqual(parseHiddenAuthors('["a","b"]'), ["a", "b"]);
  assert.deepEqual(parseHiddenAuthors('["a",1,null]'), ["a"]);
  assert.deepEqual(parseHiddenAuthors('{"a":1}'), []);
  assert.deepEqual(parseHiddenAuthors("not json"), []);
  assert.deepEqual(parseHiddenAuthors(null), []);
});

test("toggleHiddenAuthor hides, and a second call undoes it", () => {
  const hidden = toggleHiddenAuthor(["a"], "b");
  assert.deepEqual(hidden, ["a", "b"]);
  assert.deepEqual(toggleHiddenAuthor(hidden, "b"), ["a"]);
});
