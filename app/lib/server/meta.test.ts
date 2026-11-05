// Run with: npm test
import assert from "node:assert/strict";
import { test } from "node:test";
import { address } from "@solana/kit";
import { metadataHash, toHex } from "../hash";
import { HttpError } from "./http";
import { memoryPhotoStore } from "./memory-photos";

const photos = memoryPhotoStore();
import {
  type MetaRow,
  type MetaStore,
  type MetaTarget,
  metaView,
  postMeta,
} from "./meta";

const AUTHORITY = address("9GzGc1ZDmYqZ4bGLX3qSSpDuGhkwQZ6S1qxMHB4DfdAB");
const STRANGER = address("11111111111111111111111111111112");
const EVENT = address("11111111111111111111111111111113");
const TEXT = "A monthly meetup for people building on Solana.";

function memoryStore(): MetaStore & { rows: Map<string, MetaRow> } {
  const rows = new Map<string, MetaRow>();
  return {
    rows,
    async get(a) {
      return rows.get(a) ?? null;
    },
    async insertIfAbsent(r) {
      if (!rows.has(r.account))
        rows.set(r.account, { ...r, status: "active", removed_reason: null });
    },
  };
}

async function target(): Promise<MetaTarget> {
  return {
    account: EVENT,
    kind: "event",
    metadataHash: toHex(await metadataHash(TEXT)),
    authority: AUTHORITY,
  };
}

const status = (s: number) => (e: unknown) =>
  e instanceof HttpError && e.status === s;

test("a signed-in wallet that is not the authority gets 403 and nothing is stored", async () => {
  const store = memoryStore();
  await assert.rejects(
    postMeta(
      { target: await target(), wallet: STRANGER, description: TEXT },
      store,
      photos
    ),
    status(403)
  );
  assert.equal(store.rows.size, 0);
});

test("a description that does not match metadata_hash gets 422", async () => {
  const store = memoryStore();
  await assert.rejects(
    postMeta(
      { target: await target(), wallet: AUTHORITY, description: TEXT + " " },
      store,
      photos
    ),
    status(422)
  );
});

test("the matching description is stored once; a removed row stays removed", async () => {
  const store = memoryStore();
  const input = {
    target: await target(),
    wallet: AUTHORITY,
    description: TEXT,
  };
  assert.equal((await postMeta(input, store, photos)).created, true);
  store.rows.get(EVENT)!.status = "removed";
  assert.deepEqual(await postMeta(input, store, photos), {
    account: EVENT,
    status: "removed",
    created: false,
  });
});

test('GET with no row: an empty on-chain description is active and "", any other hash is missing', async () => {
  const SESSION = "11111111111111111111111111111114";
  assert.deepEqual(
    await metaView(SESSION, "session", null, toHex(await metadataHash(""))),
    {
      account: SESSION,
      kind: "session",
      status: "active",
      description: "",
      removedReason: null,
      photos: [],
    }
  );
  assert.deepEqual(
    await metaView(SESSION, "session", null, toHex(await metadataHash(TEXT))),
    {
      account: SESSION,
      kind: "session",
      status: "missing",
      description: null,
      removedReason: null,
      photos: [],
    }
  );
});
