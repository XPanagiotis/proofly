// Run with: npm test
// Expected hex values were computed independently in the shell with sha256sum, e.g.
//   printf '%s' "$T" | sha256sum | cut -d' ' -f1 | xxd -r -p | sha256sum
import assert from "node:assert/strict";
import { test } from "node:test";
import { fromHex, metadataHash, reviewHash, toHex } from "./hash";

const GREEK = "Ωραία συνάντηση για Solana";

test("NFC and NFD forms of accented Greek text give the same hash", async () => {
  const nfc = GREEK.normalize("NFC");
  const nfd = GREEK.normalize("NFD");
  assert.notEqual(
    nfc,
    nfd,
    "the test text must actually differ between NFC and NFD"
  );
  assert.equal(toHex(await metadataHash(nfd)), toHex(await metadataHash(nfc)));
});

test("metadata hash of a fixed text matches sha256sum", async () => {
  assert.equal(
    toHex(await metadataHash(GREEK)),
    "e957cb497b4a04519ec032e6a3009add3a8998d219df56e95fa7fb93e4c53708"
  );
});

test("review hash with salt and one photo matches sha256sum", async () => {
  const salt = fromHex("000102030405060708090a0b0c0d0e0f");
  const photo = new TextEncoder().encode("photo-1");
  assert.equal(
    toHex(await reviewHash(salt, GREEK, [photo])),
    "00d6e075aeec0b714b815673e745be45fc3ca99d04d7974dbb2ea6093adb9875"
  );
});

test("text is not trimmed", async () => {
  assert.notEqual(
    toHex(await metadataHash("abc ")),
    toHex(await metadataHash("abc"))
  );
});

test("review hash rejects a salt that is not 16 bytes", async () => {
  assert.throws(() => reviewHash(new Uint8Array(15), GREEK));
});
