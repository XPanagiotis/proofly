// Run with: npm test
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  generateKeyPairSigner,
  type Instruction,
  type InstructionWithData,
} from "@solana/kit";
import {
  CREATE_EVENT_DISCRIMINATOR,
  CREATE_SESSION_DISCRIMINATOR,
  REVIEWS_PROGRAM_ADDRESS,
  findSessionPda,
  getCreateEventInstructionDataDecoder,
  getCreateSessionInstructionDataDecoder,
} from "../generated/reviews";
import { metadataHash, sha256Hex, toHex } from "./hash";
import {
  type SessionForm,
  byteLen,
  defaultWindow,
  eventFormErrors,
  issuerNameError,
  localInputToUnix,
  newSessionForm,
  nextId,
  parseSessionForm,
  unixToLocalInput,
  windowState,
  withStartsAt,
} from "./issuer-forms";
import { issuerAddress, newEventIxs, newSessionIxs } from "./issuer-tx";

const data = (ix: Instruction) =>
  (ix as InstructionWithData<Uint8Array>).data as Uint8Array;
const startsWith = (a: Uint8Array, b: Uint8Array) =>
  b.every((x, i) => a[i] === x);

const form = (over: Partial<SessionForm> = {}): SessionForm => ({
  startsAt: "2026-11-10T18:00",
  claimStart: "2026-11-10T17:00",
  claimEnd: "2026-11-11T18:00",
  place: "Room A",
  description: "",
  maxParticipants: "40",
  ...over,
});

test("byte limits count UTF-8 bytes: a Greek letter is 2", () => {
  assert.equal(byteLen("abc"), 3);
  assert.equal(byteLen("αβγ"), 6);
  assert.equal(issuerNameError("α".repeat(25)), null); // 50 bytes
  assert.match(issuerNameError("α".repeat(26)) ?? "", /52 bytes/);
  assert.match(issuerNameError("  ") ?? "", /name/);
  const ev = { kind: "Workshop" as const, description: "", recurring: true };
  assert.deepEqual(eventFormErrors({ ...ev, name: "x".repeat(64) }), []);
  assert.equal(eventFormErrors({ ...ev, name: "x".repeat(65) }).length, 1);
  assert.equal(eventFormErrors({ ...ev, name: "x", description: "d".repeat(2001) }).length, 1);
});

test("datetime-local ↔ unix seconds round-trip in the browser's zone", () => {
  const s = localInputToUnix("2026-11-05T19:46")!;
  assert.equal(unixToLocalInput(s), "2026-11-05T19:46");
  assert.equal(localInputToUnix(""), null);
  assert.equal(localInputToUnix("2026-11-05"), null);
});

test("default window: 1 hour before to 24 hours after the start", () => {
  assert.deepEqual(defaultWindow(100_000), {
    claimStart: 100_000 - 3600,
    claimEnd: 100_000 + 86_400,
  });
  const f = newSessionForm(Date.parse("2026-11-05T10:20:00Z"));
  const st = localInputToUnix(f.startsAt)!;
  assert.equal(st % 3600, 0); // next full hour
  assert.equal(localInputToUnix(f.claimStart), st - 3600);
  assert.equal(localInputToUnix(f.claimEnd), st + 86_400);
});

test("the window follows the start time until the issuer edits it", () => {
  const f = newSessionForm(Date.parse("2026-11-05T10:20:00Z"));
  const moved = withStartsAt(f, "2026-11-12T09:00");
  assert.equal(moved.claimStart, "2026-11-12T08:00");
  assert.equal(moved.claimEnd, "2026-11-13T09:00");
  const edited = { ...moved, claimEnd: "2026-11-12T12:00" };
  const again = withStartsAt(edited, "2026-11-14T09:00");
  assert.equal(again.claimStart, "2026-11-12T08:00");
  assert.equal(again.claimEnd, "2026-11-12T12:00");
});

test("session form mirrors create_session: window, 7 days, place bytes, cap 1–1000", () => {
  const ok = parseSessionForm(form());
  assert.ok(ok.ok);
  if (ok.ok) assert.equal(ok.values.maxParticipants, 40);
  const bad = (f: Partial<SessionForm>) => {
    const r = parseSessionForm(form(f));
    return r.ok ? [] : r.errors;
  };
  assert.match(bad({ claimEnd: "2026-11-10T17:00" })[0], /close after/); // end == start
  assert.match(bad({ claimEnd: "2026-11-17T17:01" })[0], /7 days/);
  assert.deepEqual(bad({ claimEnd: "2026-11-17T17:00" }), []); // exactly 7 days
  assert.match(bad({ place: "π".repeat(25) })[0], /50 bytes/);
  assert.match(bad({ maxParticipants: "0" })[0], /1 to 1000/);
  assert.match(bad({ maxParticipants: "1001" })[0], /1 to 1000/);
  assert.match(bad({ maxParticipants: "2.5" })[0], /1 to 1000/);
  assert.deepEqual(bad({ maxParticipants: "1000" }), []);
});

test("next id: max + 1, or 1 for the first", () => {
  assert.equal(nextId([]), 1n);
  assert.equal(nextId([1n, 4n, 2n]), 5n);
});

test("window state: claim_start ≤ now ≤ claim_end is open, as in the program", () => {
  const w = { claimStart: 10, claimEnd: 20 };
  assert.equal(windowState(w, 9), "upcoming");
  assert.equal(windowState(w, 10), "open");
  assert.equal(windowState(w, 20), "open");
  assert.equal(windowState(w, 21), "closed");
});

test("non-recurring event: create_event + create_session(session_id = 1) in one instruction list", async () => {
  const authority = await generateKeyPairSigner();
  const issuer = await issuerAddress(authority.address);
  const parsed = parseSessionForm(form({ description: "Session text" }));
  assert.ok(parsed.ok);
  if (!parsed.ok) return;
  const r = await newEventIxs({
    issuer,
    authority,
    eventId: 3n,
    form: { name: "Rust 101", kind: "Workshop", description: "Event text", recurring: false },
    session: parsed.values,
  });
  assert.equal(r.instructions.length, 2);
  for (const ix of r.instructions) assert.equal(ix.programAddress, REVIEWS_PROGRAM_ADDRESS);
  assert.ok(startsWith(data(r.instructions[0]), CREATE_EVENT_DISCRIMINATOR));
  assert.ok(startsWith(data(r.instructions[1]), CREATE_SESSION_DISCRIMINATOR));
  const ev = getCreateEventInstructionDataDecoder().decode(data(r.instructions[0]));
  assert.equal(ev.eventId, 3n);
  assert.equal(ev.recurring, false);
  assert.equal(toHex(new Uint8Array(ev.metadataHash)), toHex(await metadataHash("Event text")));
  const se = getCreateSessionInstructionDataDecoder().decode(data(r.instructions[1]));
  assert.equal(se.sessionId, 1n);
  assert.equal(se.maxParticipants, 40);
  assert.equal(se.claimEnd - se.claimStart, BigInt(25 * 3600));
  assert.equal(toHex(new Uint8Array(se.metadataHash)), toHex(await metadataHash("Session text")));
  assert.equal(r.session, (await findSessionPda({ event: r.event, sessionId: 1n }))[0]);
});

test("recurring event: only create_event; an empty session description hashes as metadataHash(\"\")", async () => {
  const authority = await generateKeyPairSigner();
  const issuer = await issuerAddress(authority.address);
  const r = await newEventIxs({
    issuer,
    authority,
    eventId: 1n,
    form: { name: "Weekly", kind: "Meetup", description: "", recurring: true },
    session: null,
  });
  assert.equal(r.instructions.length, 1);
  assert.equal(r.session, null);
  const parsed = parseSessionForm(form());
  assert.ok(parsed.ok);
  if (!parsed.ok) return;
  const s = await newSessionIxs({ issuer, event: r.event, authority, sessionId: 2n, values: parsed.values });
  const se = getCreateSessionInstructionDataDecoder().decode(data(s.instructions[0]));
  assert.equal(se.sessionId, 2n);
  assert.equal(toHex(new Uint8Array(se.metadataHash)), toHex(await metadataHash("")));
});

test("event and session with photos: metadata_hash = metadataHash(text, photo bytes); without photos unchanged", async () => {
  const authority = await generateKeyPairSigner();
  const issuer = await issuerAddress(authority.address);
  const bytes = ["p1", "p2"].map((p) => new TextEncoder().encode(p));
  const photos = await Promise.all(bytes.map(sha256Hex));
  const r = await newEventIxs({
    issuer,
    authority,
    eventId: 4n,
    form: { name: "Photo day", kind: "Meetup", description: "Event text", recurring: true },
    photos,
    session: null,
  });
  const ev = getCreateEventInstructionDataDecoder().decode(data(r.instructions[0]));
  assert.equal(toHex(new Uint8Array(ev.metadataHash)), toHex(await metadataHash("Event text", bytes)));
  const parsed = parseSessionForm(form());
  assert.ok(parsed.ok);
  if (!parsed.ok) return;
  const s = await newSessionIxs({ issuer, event: r.event, authority, sessionId: 1n, values: parsed.values, photos: [photos[1]] });
  const se = getCreateSessionInstructionDataDecoder().decode(data(s.instructions[0]));
  assert.equal(toHex(new Uint8Array(se.metadataHash)), toHex(await metadataHash("", [bytes[1]])));
});
