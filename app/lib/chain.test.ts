// Run with: npm test
// Every getProgramAccounts with a field memcmp also filters on the account discriminator @0, from
// the Codama client. Offsets collide across types (Credential.scope and Review.session are both
// @40; Credential.issuer and Event.issuer are both @8), so the field filter alone would mix types.
// A fake RPC records the filters and returns a foreign account anyway, as a lax or hostile RPC
// could: tryDecode (owner + discriminator) must drop it.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  type Address,
  generateKeyPairSigner,
  getBase58Decoder,
  getBase64Decoder,
} from "@solana/kit";
import {
  CREDENTIAL_DISCRIMINATOR,
  CredentialKind,
  EVENT_DISCRIMINATOR,
  EventKind,
  REVIEWS_PROGRAM_ADDRESS,
  SESSION_DISCRIMINATOR,
  getCredentialEncoder,
  getEventEncoder,
  getReviewEncoder,
} from "../generated/reviews";
import {
  type ChainRpc,
  credentialsOf,
  issuerCatalog,
  issuerCredentials,
  sessionCredentials,
} from "./chain";

type Filter = { memcmp: { offset: bigint; bytes: string; encoding: string } };
type Fake = { pubkey: Address; owner: Address; data: Uint8Array };

/** An RPC that ignores every filter, returns `accounts`, and records the filters of each call. */
function fakeRpc(accounts: Fake[]) {
  const calls: Filter[][] = [];
  const rpc = {
    getProgramAccounts(_program: Address, config: { filters: Filter[] }) {
      calls.push(config.filters);
      return {
        send: async () =>
          accounts.map((a) => ({
            pubkey: a.pubkey,
            account: {
              owner: a.owner,
              data: [getBase64Decoder().decode(a.data), "base64"],
            },
          })),
      };
    },
  } as unknown as ChainRpc;
  return { rpc, calls };
}

const b58 = (bytes: Uint8Array) => getBase58Decoder().decode(bytes);
const addr = async () => (await generateKeyPairSigner()).address;

async function fixtures() {
  const [issuer, session, holder, event, other] = await Promise.all([
    addr(), addr(), addr(), addr(), addr(),
  ]);
  const credential = new Uint8Array(
    getCredentialEncoder().encode({
      issuer,
      scope: session,
      holder,
      kind: CredentialKind.Participation,
      level: 0,
      issuedAt: 1n,
      revoked: false,
      revokedAt: 0n,
      bump: 255,
    })
  );
  // Review.session @40 = the same session; Review.author @8.
  const review = new Uint8Array(
    getReviewEncoder().encode({
      author: holder,
      session,
      event,
      credential: other,
      contentHash: new Uint8Array(32),
      rating: 5,
      createdAt: 1n,
      bump: 255,
    })
  );
  const eventAcc = new Uint8Array(
    getEventEncoder().encode({
      issuer,
      eventId: 1n,
      kind: EventKind.Workshop,
      recurring: false,
      name: "E",
      metadataHash: new Uint8Array(32),
      bump: 255,
    })
  );
  return { issuer, session, holder, credential, review, eventAcc };
}

test("sessionCredentials: memcmp @0 = Credential discriminator; a Review at the same @40 is dropped", async () => {
  const f = await fixtures();
  const { rpc, calls } = fakeRpc([
    { pubkey: await addr(), owner: REVIEWS_PROGRAM_ADDRESS, data: f.credential },
    { pubkey: await addr(), owner: REVIEWS_PROGRAM_ADDRESS, data: f.review },
  ]);
  const list = await sessionCredentials(rpc, f.session);
  assert.deepEqual(calls[0], [
    { memcmp: { offset: 0n, bytes: b58(CREDENTIAL_DISCRIMINATOR), encoding: "base58" } },
    { memcmp: { offset: 40n, bytes: f.session, encoding: "base58" } },
  ]);
  assert.equal(list.length, 1);
  assert.equal(list[0].holder, f.holder);
});

test("issuerCatalog: Event and Session discriminators @0; a Credential with the same issuer @8 is dropped", async () => {
  const f = await fixtures();
  const { rpc, calls } = fakeRpc([
    { pubkey: await addr(), owner: REVIEWS_PROGRAM_ADDRESS, data: f.eventAcc },
    { pubkey: await addr(), owner: REVIEWS_PROGRAM_ADDRESS, data: f.credential },
  ]);
  const c = await issuerCatalog(rpc, f.issuer);
  const [evFilters, sessFilters] = calls;
  assert.deepEqual(evFilters, [
    { memcmp: { offset: 0n, bytes: b58(EVENT_DISCRIMINATOR), encoding: "base58" } },
    { memcmp: { offset: 8n, bytes: f.issuer, encoding: "base58" } },
  ]);
  assert.deepEqual(sessFilters, [
    { memcmp: { offset: 0n, bytes: b58(SESSION_DISCRIMINATOR), encoding: "base58" } },
    { memcmp: { offset: 40n, bytes: f.issuer, encoding: "base58" } },
  ]);
  assert.equal(c.events.length, 1);
  assert.equal(c.sessions.length, 0); // neither returned account is a Session
});

test("credentialsOf (profile): Credential discriminator @0 + holder @72; foreign owner and other types dropped", async () => {
  const f = await fixtures();
  const { rpc, calls } = fakeRpc([
    { pubkey: await addr(), owner: REVIEWS_PROGRAM_ADDRESS, data: f.credential },
    { pubkey: await addr(), owner: REVIEWS_PROGRAM_ADDRESS, data: f.review },
    { pubkey: await addr(), owner: await addr(), data: f.credential }, // same bytes, other program
  ]);
  const list = await credentialsOf(rpc, f.holder);
  assert.deepEqual(calls[0], [
    { memcmp: { offset: 0n, bytes: b58(CREDENTIAL_DISCRIMINATOR), encoding: "base58" } },
    { memcmp: { offset: 72n, bytes: f.holder, encoding: "base58" } },
  ]);
  assert.equal(list.length, 1);
});

test("issuerCredentials (issuer page): Credential discriminator @0 + issuer @8; an Event with the same issuer @8 is dropped", async () => {
  const f = await fixtures();
  const { rpc, calls } = fakeRpc([
    { pubkey: await addr(), owner: REVIEWS_PROGRAM_ADDRESS, data: f.credential },
    { pubkey: await addr(), owner: REVIEWS_PROGRAM_ADDRESS, data: f.eventAcc },
    { pubkey: await addr(), owner: await addr(), data: f.credential },
  ]);
  const list = await issuerCredentials(rpc, f.issuer);
  assert.deepEqual(calls[0], [
    { memcmp: { offset: 0n, bytes: b58(CREDENTIAL_DISCRIMINATOR), encoding: "base58" } },
    { memcmp: { offset: 8n, bytes: f.issuer, encoding: "base58" } },
  ]);
  assert.equal(list.length, 1);
  assert.equal(list[0].issuer, f.issuer);
});

