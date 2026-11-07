// Run with: npm test
import assert from "node:assert/strict";
import { test } from "node:test";
import { type Address, address, none } from "@solana/kit";
import {
  CredentialKind,
  EventKind,
  REVIEWS_PROGRAM_ADDRESS,
  findCredentialPda,
  findReviewPda,
  getCredentialEncoder,
  getEventEncoder,
  getIssuerEncoder,
  getReviewEncoder,
  getSessionEncoder,
} from "../generated/reviews";
import type { RawAccount } from "./accounts";
import {
  type ChainReads,
  canRecompute,
  checkRecentReview,
  excerpt,
  liveStats,
} from "./explore-check";
import { reviewHash, toHex } from "./hash";
import type { EventDto, ReviewDto, SessionDto } from "./server/index-data";
import type { ReviewView } from "./server/reviews";

const a = (n: number) => address(`1111111111111111111111111111111${n}`);
const AUTHOR = a(2);
const AUTHORITY = a(3);
const ISSUER = a(5);
const EVENT = a(6);
const SESSION = a(7);
const SALT = new Uint8Array(16).fill(7);
const TEXT = "Clear, hands-on and well paced.";

type World = {
  dto: ReviewDto;
  index: { reviews: ReviewDto[]; sessions: SessionDto[]; events: EventDto[] };
  view: ReviewView;
  raws: RawAccount[];
  reads: ChainReads;
  calls: { reviews: number; accounts: Address[][]; sessions: Address[] };
};

async function world(): Promise<World> {
  const [REVIEW] = await findReviewPda({ session: SESSION, author: AUTHOR });
  const [CRED] = await findCredentialPda({ session: SESSION, holder: AUTHOR });
  const contentHash = await reviewHash(SALT, TEXT);
  const raw = (data: NonNullable<RawAccount>["data"]): RawAccount => ({
    owner: REVIEWS_PROGRAM_ADDRESS,
    data,
  });
  const raws = [
    raw(
      getReviewEncoder().encode({
        author: AUTHOR,
        session: SESSION,
        event: EVENT,
        credential: CRED,
        contentHash,
        rating: 5,
        createdAt: 100n,
        bump: 1,
      })
    ),
    raw(
      getCredentialEncoder().encode({
        issuer: ISSUER,
        scope: SESSION,
        holder: AUTHOR,
        kind: CredentialKind.Participation,
        level: 0,
        issuedAt: 50n,
        revoked: false,
        revokedAt: 0n,
        bump: 1,
      })
    ),
    raw(
      getSessionEncoder().encode({
        event: EVENT,
        issuer: ISSUER,
        sessionId: 2n,
        startsAt: 1_700_000_000n,
        place: "Online",
        metadataHash: new Uint8Array(32),
        claimStart: 0n,
        claimEnd: 1n,
        maxParticipants: 10,
        issuedCount: 1,
        bump: 1,
      })
    ),
    raw(
      getEventEncoder().encode({
        issuer: ISSUER,
        eventId: 1n,
        kind: EventKind.Meetup,
        recurring: true,
        name: "Solana Builders Meetup",
        metadataHash: new Uint8Array(32),
        nextSessionId: 3n,
        bump: 1,
      } as never)
    ),
    raw(
      getIssuerEncoder().encode({
        creator: AUTHORITY,
        authority: AUTHORITY,
        claimSigner: none(),
        name: "Proofly Demo Issuer",
        nextEventId: 2n,
        bump: 1,
      } as never)
    ),
  ];
  const dto: ReviewDto = {
    address: REVIEW,
    author: AUTHOR,
    session: SESSION,
    event: EVENT,
    credential: CRED,
    contentHash: toHex(contentHash as Uint8Array),
    rating: 5,
    createdAt: 100,
  };
  const view: ReviewView = {
    ...dto,
    status: "active",
    text: TEXT,
    salt: toHex(SALT),
    removedReason: null,
    photos: [],
  };
  const w: World = {
    dto,
    view,
    raws,
    index: {
      reviews: [dto],
      sessions: [{ address: SESSION, issuer: ISSUER } as SessionDto],
      events: [],
    },
    calls: { reviews: 0, accounts: [], sessions: [] },
    reads: {
      async reviewsOfSession(session) {
        w.calls.reviews += 1;
        w.calls.sessions.push(session);
        return [w.view];
      },
      async accounts(addresses) {
        w.calls.accounts.push(addresses);
        return w.raws;
      },
    },
  };
  return w;
}

test("a good review: 5/5 pass, five nodes, one read of exactly five accounts", async () => {
  const w = await world();
  const check = await checkRecentReview(w.index, w.reads);
  assert.equal(check?.summary, "5/5 pass");
  assert.deepEqual(
    check?.nodes.map((n) => n.kind),
    ["Review", "Credential", "Session", "Event", "Issuer"]
  );
  assert.equal(check?.nodes[0].rating, 5);
  assert.equal(check?.nodes[3].title, "Solana Builders Meetup");
  assert.equal(check?.nodes[4].title, "Proofly Demo Issuer");
  assert.equal(w.calls.accounts.length, 1);
  assert.equal(w.calls.accounts[0].length, 5);
});

test("no review: neutral, no read of any account", async () => {
  const w = await world();
  w.index.reviews = [];
  assert.equal(await checkRecentReview(w.index, w.reads), null);
  assert.equal(w.calls.accounts.length, 0);
});

test("changed text on the server: neutral", async () => {
  const w = await world();
  w.view = { ...w.view, text: "Glear, hands-on and well paced." };
  assert.equal(await checkRecentReview(w.index, w.reads), null);
});

test("a missing account: neutral", async () => {
  const w = await world();
  w.raws = [...w.raws.slice(0, 4), null];
  assert.equal(await checkRecentReview(w.index, w.reads), null);
});

test("an account of another program: neutral", async () => {
  const w = await world();
  w.raws = [{ owner: a(9), data: w.raws[0]!.data }, ...w.raws.slice(1)];
  assert.equal(await checkRecentReview(w.index, w.reads), null);
});

test("the server's list points to another credential than the review does: neutral", async () => {
  const w = await world();
  w.index.reviews = [{ ...w.dto, credential: a(8) }];
  assert.equal(await checkRecentReview(w.index, w.reads), null);
});

test("a failed read rejects, so the caller shows the neutral card", async () => {
  const w = await world();
  w.reads.accounts = async () => {
    throw new Error("rpc");
  };
  await assert.rejects(checkRecentReview(w.index, w.reads));
});

test("a removed review or one with photos is not used", async () => {
  const w = await world();
  const removed = { ...w.view, status: "removed" as const, text: null, salt: null };
  assert.equal(canRecompute(removed), false);
  assert.equal(canRecompute({ ...w.view, photos: [{}] as never }), false);
  assert.equal(canRecompute(w.view), true);
  w.view = removed;
  assert.equal(await checkRecentReview(w.index, w.reads), null);
  assert.equal(w.calls.accounts.length, 0);
});

test("reads the reviews of at most 3 sessions", async () => {
  const w = await world();
  w.view = { ...w.view, status: "missing", text: null, salt: null };
  w.index.reviews = [1, 2, 3, 4, 5].map((n) => ({
    ...w.dto,
    address: a(n),
    session: a(n),
    createdAt: n,
  }));
  assert.equal(await checkRecentReview(w.index, w.reads), null);
  assert.equal(w.calls.reviews, 3);
});

// The issuer account of Tester, one of the two whose "Test…" events stay off Explore.
const TEST_ISSUER = address("HJEPpGk7BfMpMKhi4BE7CzjDqG8dogKxxoiRHZ5zCdpf");
const hiddenEvent = { address: a(8), issuer: TEST_ISSUER, name: "Test" } as EventDto;

test("a newer review of a hidden test event is skipped: the real one is checked", async () => {
  const w = await world();
  w.index.events = [hiddenEvent];
  w.index.reviews = [
    { ...w.dto, address: a(9), session: a(9), event: hiddenEvent.address, createdAt: 999 },
    w.dto,
  ];
  const check = await checkRecentReview(w.index, w.reads);
  assert.equal(check?.summary, "5/5 pass");
  assert.deepEqual(w.calls.sessions, [SESSION]); // nothing was read for the hidden review
  assert.equal(w.calls.accounts[0][0], w.dto.address);
});

test("the newest real review fails: Not checked, with no fallback to an older review that passes", async () => {
  const w = await world();
  // Same issuer as a hidden event but another name: a real event, so it is not skipped.
  const realEvent = { address: EVENT, issuer: TEST_ISSUER, name: "Real meetup" } as EventDto;
  w.index.events = [hiddenEvent, realEvent];
  w.raws = [
    w.raws[0],
    {
      owner: REVIEWS_PROGRAM_ADDRESS,
      data: getCredentialEncoder().encode({
        issuer: ISSUER,
        scope: SESSION,
        holder: AUTHOR,
        kind: CredentialKind.Participation,
        level: 0,
        issuedAt: 50n,
        revoked: true,
        revokedAt: 60n,
        bump: 1,
      }),
    },
    ...w.raws.slice(2),
  ];
  w.index.reviews = [
    { ...w.dto, address: a(9), session: a(9), event: hiddenEvent.address, createdAt: 999 },
    w.dto,
    { ...w.dto, address: a(4), session: a(4), event: a(4), createdAt: 1 },
  ];
  assert.equal(await checkRecentReview(w.index, w.reads), null);
  assert.deepEqual(w.calls.sessions, [SESSION]);
  assert.equal(w.calls.accounts.length, 1);
});

test("excerpt keeps one line and never cuts a character in two", () => {
  assert.equal(excerpt("short\n text"), "short text");
  assert.equal(excerpt("😀".repeat(70), 3), "😀😀😀…");
  assert.equal(excerpt("abc", 3), "abc");
});

test("liveStats counts participation and expertise credentials", () => {
  assert.deepEqual(
    liveStats({
      sessions: [{ issuedCount: 3 }, { issuedCount: 2 }] as SessionDto[],
      expertise: [{}] as never,
      reviews: [{}] as never,
      issuers: [{}, {}] as never,
    }),
    { credentials: 6, reviews: 1, issuers: 2, sessions: 2 }
  );
});
