// Run with: npm test
// Expected hex values were computed independently in the shell with sha256sum, e.g.
//   printf '%s' "$T" | sha256sum | cut -d' ' -f1 | xxd -r -p | sha256sum
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  contentHashFromDigests,
  fromHex,
  metadataHash,
  reviewHash,
  sha256Hex,
  toHex,
} from "./hash";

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

test("no photos gives the same hash as before photos existed", async () => {
  // Same constant as "metadata hash of a fixed text": seed descriptions and existing reviews
  // keep verifying.
  const before =
    "e957cb497b4a04519ec032e6a3009add3a8998d219df56e95fa7fb93e4c53708";
  assert.equal(toHex(await metadataHash(GREEK, [])), before);
  assert.equal(toHex(await metadataHash(GREEK)), before);
  const salt = fromHex("000102030405060708090a0b0c0d0e0f");
  assert.equal(
    toHex(await reviewHash(salt, GREEK, [])),
    toHex(await reviewHash(salt, GREEK))
  );
});

test("metadata hash with three photos matches sha256sum", async () => {
  const photos = ["photo-1", "photo-2", "photo-3"].map((p) =>
    new TextEncoder().encode(p)
  );
  assert.equal(
    toHex(await metadataHash(GREEK, photos)),
    "f34b721c7eb8da61035b1aab9e0e23e4a894a250385b874d2301da17b166ea4a"
  );
  // order matters: swapping photos 1 and 2 gives another hash
  assert.equal(
    toHex(await metadataHash(GREEK, [photos[1], photos[0], photos[2]])),
    "906151180babd14599e6623ea36a24e6dda1659a28526702ff58b546b897946f"
  );
});

test("sha256Hex of one photo matches sha256sum", async () => {
  assert.equal(
    await sha256Hex(new TextEncoder().encode("photo-1")),
    "9e6dbb065c29ce8052addfabf844817acd39577c4420f4fc9cfa9230e11b425d"
  );
});

test("contentHashFromDigests equals contentHash with the photo bytes", async () => {
  const salt = fromHex("000102030405060708090a0b0c0d0e0f");
  const photos = ["photo-1", "photo-2"].map((p) => new TextEncoder().encode(p));
  const digests = await Promise.all(
    photos.map(async (p) => fromHex(await sha256Hex(p)))
  );
  assert.equal(
    toHex(await contentHashFromDigests(salt, GREEK, digests)),
    toHex(await reviewHash(salt, GREEK, photos))
  );
  assert.equal(
    toHex(await contentHashFromDigests(new Uint8Array(0), GREEK, [])),
    toHex(await metadataHash(GREEK))
  );
  await assert.rejects(
    contentHashFromDigests(salt, GREEK, [new Uint8Array(31)])
  );
});
