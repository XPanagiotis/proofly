// Run with: npm test
import assert from "node:assert/strict";
import { test } from "node:test";
import { reviewHash, toHex } from "./hash";
import { tamperOneLetter } from "./tamper";

test("tamper: exactly one letter changes, the first one, and the length stays", () => {
  for (const text of ["Great workshop!", "abc", "Αλλάζει", "  12 x", "𝒜bc", "a"]) {
    const t = tamperOneLetter(text);
    assert.notEqual(t.text, text);
    assert.equal(t.text.length, text.length - t.from.length + t.to.length);
    assert.equal(t.text.slice(0, t.at), text.slice(0, t.at));
    assert.equal(t.text.slice(t.at + t.to.length), text.slice(t.at + t.from.length));
    assert.match(t.from, /\p{L}/u);
  }
  assert.deepEqual(tamperOneLetter("Great"), { text: "areat", at: 0, position: 1, from: "G", to: "a" });
  assert.deepEqual(tamperOneLetter("12 abc"), { text: "12 obc", at: 3, position: 4, from: "a", to: "o" });
});

test("tamper: text without a letter gets a '.' at the end", () => {
  assert.deepEqual(tamperOneLetter("5/5 👍"), { text: "5/5 👍.", at: 6, position: 6, from: "", to: "." });
  assert.deepEqual(tamperOneLetter(""), { text: ".", at: 0, position: 1, from: "", to: "." });
});

test("tamper: the fingerprint of the tampered copy never equals the original (NFC included)", async () => {
  const salt = new Uint8Array(16).fill(3);
  // "é" as e + combining accent: NFC turns it into one letter, the change must survive that
  for (const text of ["Καλό workshop!", "éte", "a"]) {
    const a = toHex(await reviewHash(salt, text));
    const b = toHex(await reviewHash(salt, tamperOneLetter(text).text));
    assert.notEqual(a, b);
  }
});

test("tamper: the letter number counts characters, so an emoji before it counts once", () => {
  const t = tamperOneLetter("👍 great");
  assert.equal(t.at, 3); // UTF-16: the emoji is two code units
  assert.equal(t.position, 3); // a person counts 👍, space, g
  assert.equal(t.from, "g");
});
