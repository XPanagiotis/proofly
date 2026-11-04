// Run with: npm test (no network).
// The seed descriptions in scripts/seed-data.json must stay byte-for-byte identical, because the
// on-chain metadata_hash was computed from them. Expected values were read once from devnet
// (public RPC, 4 Nov 2026) with the Codama fetchEvent / fetchSession and pasted here as constants.
import assert from "node:assert/strict";
import { test } from "node:test";
import seed from "../../scripts/seed-data.json";
import { metadataHash, toHex } from "./hash";

const ON_CHAIN: Record<string, string> = {
  // event 1, qKnwu4wxUwHk71g9kDnnokmnun6Rmtuiyqp8Gxd8VUk
  "1": "3eb139b47d7c451678ef5cd781540c40bc90b5b3b13ad9b264c69245d77870f4",
  // event 2, 2TqkAwc6Drc4Zy7DtxY2qygwe48tvty6ich17XhRhvJb
  "2": "f19607fdc707f8d97133039fdad3fa7a326fa2ef4c475532f1da9ec164f53a27",
  // session 1/1, BvMMJDkqRvEPGyUP6MT7KnXjAnArYdtzFjXqcyS6m37s
  "1/1": "6280a909437490478cb0ebf29abb7578566e9f0e936f367fb883c6caa94c0ce5",
  // session 1/2, Cg9C5Xv4Ns2eDFuMHKWaKk9Yn2UwkYXE7yAqRosmEM97
  "1/2": "de7eb1568c90e3312d8f73f85406039bf2fc5b8da40f56e5e232ab010af26cfd",
  // session 2/1, 93WkR5jeHVPRM9gzozvAfMkhyKekr77te74URKWpqCgq (empty description)
  "2/1": "5df6e0e2761359d30a8275058e299fcc0381534545f55cf43e41983f5d4c9456",
};

test("seed-data.json descriptions match the on-chain metadata_hash", async () => {
  const seen: string[] = [];
  for (const ev of seed.events) {
    const key = String(ev.eventId);
    assert.equal(
      toHex(await metadataHash(ev.description)),
      ON_CHAIN[key],
      `event ${key}`
    );
    seen.push(key);
    for (const s of ev.sessions) {
      const skey = `${ev.eventId}/${s.sessionId}`;
      assert.equal(
        toHex(await metadataHash(s.description)),
        ON_CHAIN[skey],
        `session ${skey}`
      );
      seen.push(skey);
    }
  }
  assert.deepEqual(seen.sort(), Object.keys(ON_CHAIN).sort());
});
