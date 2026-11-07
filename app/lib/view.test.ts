// Run with: npm test
import assert from "node:assert/strict";
import { test } from "node:test";
import { type Address, address } from "@solana/kit";
import type { ReviewView } from "./server/reviews";
import {
  type IndexData,
  type IssuerDto,
  type ReviewDto,
  type SessionDto,
  average,
  eventCards,
  formatTime,
  reviewGate,
  sessionLabel,
  sessionsOf,
} from "./view";
import { LOCAL_TTL_MS, mergeLocal, pruneLocal } from "./local-reviews";
import { afterPost, parseOutbox, putEntry, removeEntry } from "./outbox";

const a = (n: number) => address(`1111111111111111111111111111111${n}`);
const AUTH = a(2);
const SIGNER = a(3);
const ME = a(4);
const EV = a(5);
const S1 = a(6);
const S2 = a(7);

const issuer: IssuerDto = {
  address: a(8),
  creator: AUTH,
  authority: AUTH,
  claimSigner: SIGNER,
  name: "Issuer",
};
const sess = (address: Address, startsAt: number, id = "1"): SessionDto => ({
  address,
  event: EV,
  issuer: issuer.address,
  sessionId: id,
  startsAt,
  place: "Lisbon",
  metadataHash: "00",
  claimStart: 0,
  claimEnd: 1,
  maxParticipants: 10,
  issuedCount: 0,
});
const rev = (session: Address, author: Address, rating: number): ReviewDto => ({
  address: a(9),
  author,
  session,
  event: EV,
  credential: a(9),
  contentHash: "aa",
  rating,
  createdAt: 100,
});

test("average: null without reviews, mean otherwise", () => {
  assert.equal(average([]), null);
  assert.equal(average([{ rating: 4 }, { rating: 5 }]), 4.5);
});

test("sessionsOf sorts by start time; eventCards counts all sessions", () => {
  const index: IndexData = {
    issuers: [issuer],
    events: [
      {
        address: EV,
        issuer: issuer.address,
        eventId: "1",
        kind: "Workshop",
        recurring: true,
        name: "E",
        metadataHash: "00",
      },
    ],
    sessions: [sess(S2, 200, "2"), sess(S1, 100)],
    reviews: [rev(S1, ME, 4), rev(S2, ME, 2)],
    fetchedAt: "",
  };
  assert.deepEqual(
    sessionsOf(index, EV).map((s) => s.address),
    [S1, S2]
  );
  const [card] = eventCards(index);
  assert.equal(card.sessions, 2);
  assert.equal(card.reviews, 2);
  assert.equal(card.average, 3);
});

test("gate: issuer authority and claim signer see the SelfReview notice", () => {
  const base = { issuer, sessions: [sess(S1, 1)], creds: new Map(), mine: [] };
  assert.deepEqual(reviewGate({ ...base, wallet: undefined }), {
    kind: "connect",
  });
  assert.deepEqual(reviewGate({ ...base, wallet: AUTH }), { kind: "issuer" });
  assert.deepEqual(reviewGate({ ...base, wallet: SIGNER }), { kind: "issuer" });
  assert.deepEqual(reviewGate({ ...base, wallet: ME }), {
    kind: "no-credential",
  });
});

test("gate: write, revoked and reviewed per session", () => {
  const r = rev(S2, ME, 5);
  const g = reviewGate({
    wallet: ME,
    issuer,
    sessions: [sess(S1, 1), sess(S2, 2), sess(a(9), 3)],
    creds: new Map([
      [S1, { revoked: false, revokedAt: 0 }],
      [S2, { revoked: false, revokedAt: 0 }],
      [a(9), { revoked: true, revokedAt: 5 }],
    ]),
    mine: [r],
  });
  assert.equal(g.kind, "rows");
  if (g.kind !== "rows") return;
  assert.deepEqual(
    g.rows.map((x) => x.state),
    ["write", "reviewed", "revoked"]
  );
});

const view = (address: Address, contentHash: string): ReviewView => ({
  ...rev(S1, ME, 5),
  address,
  contentHash,
  status: "active",
  photos: [],
  text: "hi",
  salt: "00",
  removedReason: null,
});

test("local reviews: a written review shows until the server has the same hash", () => {
  const mine = view(a(9), "new");
  const entries = [{ kind: "written" as const, at: 0, review: mine }];
  const all = () => true;
  assert.deepEqual(mergeLocal([], entries, 1000, all), [mine]);
  // server still has the old review at the same PDA: replaced by the local one
  assert.deepEqual(mergeLocal([view(a(9), "old")], entries, 1000, all), [mine]);
  // server caught up: entry pruned
  assert.equal(pruneLocal(entries, [view(a(9), "new")], 1000).length, 0);
  // expired
  assert.deepEqual(mergeLocal([], entries, LOCAL_TTL_MS + 1, all), []);
  // other scope
  assert.deepEqual(
    mergeLocal([], entries, 1000, () => false),
    []
  );
});

test("local reviews: a withdrawn review is hidden until the server drops it", () => {
  const old = view(a(9), "old");
  const entries = [
    { kind: "withdrawn" as const, at: 0, address: a(9), contentHash: "old" },
  ];
  assert.deepEqual(
    mergeLocal([old], entries, 1000, () => true),
    []
  );
  assert.equal(pruneLocal(entries, [], 1000).length, 0);
});

test("outbox: parse, put, remove and the retry decision", () => {
  assert.deepEqual(parseOutbox(null), []);
  assert.deepEqual(parseOutbox("not json"), []);
  assert.deepEqual(parseOutbox('[{"review":1}]'), []);
  const e = { review: "R", text: "t", salt: "s", at: 1 };
  let list = putEntry([], e);
  list = putEntry(list, { ...e, text: "t2" });
  assert.equal(list.length, 1);
  assert.equal(list[0].text, "t2");
  assert.deepEqual(parseOutbox(JSON.stringify(list)), list);
  assert.deepEqual(removeEntry(list, "R"), []);
  assert.equal(afterPost(200), "done");
  assert.equal(afterPost(422), "drop");
  assert.equal(afterPost(400), "drop");
  assert.equal(afterPost(404), "keep");
  assert.equal(afterPost(429), "keep");
  assert.equal(afterPost(500), "keep");
  assert.equal(afterPost("network"), "keep");
});

test("sessionLabel: session number only in a recurring event, with start time", () => {
  const s = { ...sess(S2, 1_762_112_700, "2"), place: "Online" };
  const when = formatTime(s.startsAt);
  assert.match(when, /^\d{1,2} [A-Z][a-z]{2}, \d{2}:\d{2}$/);
  assert.equal(sessionLabel(s, true), `Session 2 · Online · ${when}`);
  assert.equal(sessionLabel(s, false), `Online · ${when}`);
});

test("A7: a review whose text a moderator removed still counts in the average", async () => {
  const { reviewsView } = await import("./server/reviews");
  const dto = (n: number, rating: number): ReviewDto => ({
    address: a(n),
    author: ME,
    session: S1,
    event: EV,
    credential: a(9),
    contentHash: "00".repeat(32),
    rating,
    createdAt: 1,
  });
  const views = reviewsView(
    [dto(2, 5), dto(3, 1)],
    [
      {
        review: a(3),
        session: S1,
        event: EV,
        author: ME,
        content_hash: "00".repeat(32),
        text: null,
        salt: null,
        status: "removed",
        removed_reason: "Spam",
      },
    ]
  );
  assert.equal(views[1].status, "removed");
  assert.equal(average(views), 3);
});

test("eventCards leaves out only the Test events of El Pana's and Tester's issuers", () => {
  const EL_PANA = address("5YqtZWSFnUbq67V9RUGfz7dVuJG88311MM6DyKmzrSzV");
  const TESTER = address("HJEPpGk7BfMpMKhi4BE7CzjDqG8dogKxxoiRHZ5zCdpf");
  const event = (name: string, issuer: Address) => ({
    address: a(7),
    issuer,
    eventId: "1",
    kind: "Workshop",
    recurring: false,
    name,
    metadataHash: "00",
  });
  const names = eventCards({
    issuers: [],
    sessions: [],
    reviews: [],
    topics: [],
    expertise: [],
    fetchedAt: 0,
    events: [
      event("Test · Photos", EL_PANA),
      event("Test", TESTER),
      event("Real meetup", EL_PANA),
      event("Testing on Solana", a(8)),
    ],
  } as unknown as IndexData).map((c) => c.event.name);
  assert.deepEqual(names, ["Real meetup", "Testing on Solana"]);
});
