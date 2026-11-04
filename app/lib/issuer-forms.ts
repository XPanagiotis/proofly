// The issuer dashboard's forms (docs/spec.md, flow Α and create_session). Pure and tested. These
// checks only give a clear message before the wallet opens: every rule here is also enforced by the
// program (NameTooLong, InvalidWindow, InvalidCap, NotRecurring), which has the last word.

import { MAX_DESCRIPTION_CHARS, charCount } from "./text";

export const MAX_ISSUER_NAME_BYTES = 50;
export const MAX_EVENT_NAME_BYTES = 64;
export const MAX_PLACE_BYTES = 48;
export const MAX_PARTICIPANTS = 1000;
export const MAX_WINDOW_S = 7 * 24 * 60 * 60;
/** Default claim window: 1 hour before to 24 hours after the session starts (spec). */
export const DEFAULT_OPEN_BEFORE_S = 60 * 60;
export const DEFAULT_CLOSE_AFTER_S = 24 * 60 * 60;

export const EVENT_KINDS = [
  "Workshop",
  "Talk",
  "Meetup",
  "Course",
  "Conference",
] as const;
export type EventKindName = (typeof EVENT_KINDS)[number];

/** UTF-8 bytes, as the program counts them (Greek letters are 2 bytes each). */
export function byteLen(s: string): number {
  return new TextEncoder().encode(s).length;
}

/**
 * `<input type="datetime-local">` value ("2026-11-05T18:30") in the browser's time zone → unix
 * seconds. Null if empty or invalid.
 */
export function localInputToUnix(value: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const ms = new Date(value).getTime(); // no zone suffix → local time
  return Number.isNaN(ms) ? null : Math.floor(ms / 1000);
}

/** Unix seconds → `datetime-local` value in the browser's time zone. */
export function unixToLocalInput(unixS: number): string {
  const d = new Date(unixS * 1000);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

export function defaultWindow(startsAt: number): {
  claimStart: number;
  claimEnd: number;
} {
  return {
    claimStart: startsAt - DEFAULT_OPEN_BEFORE_S,
    claimEnd: startsAt + DEFAULT_CLOSE_AFTER_S,
  };
}

/** The next id after the existing ones (1 if none). Ids are u64, chosen by the client. */
export function nextId(existing: readonly bigint[]): bigint {
  return existing.reduce((m, id) => (id > m ? id : m), 0n) + 1n;
}

export function issuerNameError(name: string): string | null {
  if (!name.trim()) return "Give the issuer a name.";
  if (byteLen(name) > MAX_ISSUER_NAME_BYTES)
    return `Name is ${byteLen(name)} bytes; the limit is ${MAX_ISSUER_NAME_BYTES} (Greek letters count as 2).`;
  return null;
}

export type EventForm = {
  name: string;
  kind: EventKindName;
  description: string;
  recurring: boolean;
};

export function eventFormErrors(f: EventForm): string[] {
  const out: string[] = [];
  if (!f.name.trim()) out.push("Give the event a name.");
  else if (byteLen(f.name) > MAX_EVENT_NAME_BYTES)
    out.push(
      `Name is ${byteLen(f.name)} bytes; the limit is ${MAX_EVENT_NAME_BYTES} (Greek letters count as 2).`
    );
  if (!EVENT_KINDS.includes(f.kind)) out.push("Pick a kind.");
  if (charCount(f.description) > MAX_DESCRIPTION_CHARS)
    out.push(`Description is over ${MAX_DESCRIPTION_CHARS} characters.`);
  return out;
}

export type SessionForm = {
  /** datetime-local values, browser time zone */
  startsAt: string;
  claimStart: string;
  claimEnd: string;
  place: string;
  /** Optional: empty → metadataHash(""), and the page shows the event's description. */
  description: string;
  maxParticipants: string;
};

export type SessionValues = {
  startsAt: number;
  claimStart: number;
  claimEnd: number;
  place: string;
  description: string;
  maxParticipants: number;
};

/** Parsed values, or the list of problems. Mirrors create_session's checks. */
export function parseSessionForm(
  f: SessionForm
): { ok: true; values: SessionValues } | { ok: false; errors: string[] } {
  const errors: string[] = [];
  const startsAt = localInputToUnix(f.startsAt);
  const claimStart = localInputToUnix(f.claimStart);
  const claimEnd = localInputToUnix(f.claimEnd);
  if (startsAt === null) errors.push("Set the date and time.");
  if (claimStart === null || claimEnd === null)
    errors.push("Set when claims open and close.");
  else if (claimEnd <= claimStart)
    errors.push("Claims must close after they open.");
  else if (claimEnd > claimStart + MAX_WINDOW_S)
    errors.push("The claim window can be at most 7 days.");
  if (!f.place.trim()) errors.push("Add a place.");
  else if (byteLen(f.place) > MAX_PLACE_BYTES)
    errors.push(
      `Place is ${byteLen(f.place)} bytes; the limit is ${MAX_PLACE_BYTES} (Greek letters count as 2).`
    );
  if (charCount(f.description) > MAX_DESCRIPTION_CHARS)
    errors.push(`Description is over ${MAX_DESCRIPTION_CHARS} characters.`);
  const max = /^\d+$/.test(f.maxParticipants.trim())
    ? Number(f.maxParticipants.trim())
    : NaN;
  if (!Number.isInteger(max) || max < 1 || max > MAX_PARTICIPANTS)
    errors.push(`Max participants must be 1 to ${MAX_PARTICIPANTS}.`);
  if (errors.length) return { ok: false, errors };
  return {
    ok: true,
    values: {
      startsAt: startsAt!,
      claimStart: claimStart!,
      claimEnd: claimEnd!,
      place: f.place,
      description: f.description,
      maxParticipants: max,
    },
  };
}

/** A new session form: starts at the next full hour, default window, 50 people. */
export function newSessionForm(nowMs: number): SessionForm {
  const startsAt = Math.ceil(nowMs / 1000 / 3600) * 3600;
  const w = defaultWindow(startsAt);
  return {
    startsAt: unixToLocalInput(startsAt),
    claimStart: unixToLocalInput(w.claimStart),
    claimEnd: unixToLocalInput(w.claimEnd),
    place: "",
    description: "",
    maxParticipants: "50",
  };
}

/** The window fields follow the start time unless the issuer edited them. */
export function withStartsAt(f: SessionForm, startsAt: string): SessionForm {
  const prev = localInputToUnix(f.startsAt);
  const next = localInputToUnix(startsAt);
  const followed =
    prev !== null &&
    localInputToUnix(f.claimStart) === prev - DEFAULT_OPEN_BEFORE_S &&
    localInputToUnix(f.claimEnd) === prev + DEFAULT_CLOSE_AFTER_S;
  if (next === null || !followed) return { ...f, startsAt };
  const w = defaultWindow(next);
  return {
    ...f,
    startsAt,
    claimStart: unixToLocalInput(w.claimStart),
    claimEnd: unixToLocalInput(w.claimEnd),
  };
}

export type WindowState = "upcoming" | "open" | "closed";

export function windowState(
  s: { claimStart: number; claimEnd: number },
  nowS: number
): WindowState {
  if (nowS < s.claimStart) return "upcoming";
  if (nowS > s.claimEnd) return "closed";
  return "open";
}
