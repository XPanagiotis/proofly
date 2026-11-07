// Pure view logic for the screens: averages, ordering, labels and the "Write a review" gate.
// Data comes from /api/index (cached 10 s) and /api/reviews. Nothing here enforces a rule: the
// gate only decides which button to show. The program checks everything again (docs/spec.md).

import type {
  EventDto,
  IndexData,
  IssuerDto,
  ReviewDto,
  SessionDto,
} from "./server/index-data";

export type { EventDto, IndexData, IssuerDto, ReviewDto, SessionDto };

/** Mean rating, or null with no reviews. Removed texts still count (decision Α7). */
export function average(reviews: readonly { rating: number }[]): number | null {
  if (!reviews.length) return null;
  return reviews.reduce((n, r) => n + r.rating, 0) / reviews.length;
}

export function sessionsOf(index: IndexData, event: string): SessionDto[] {
  return index.sessions
    .filter((s) => s.event === event)
    .sort(
      (a, b) =>
        a.startsAt - b.startsAt || Number(a.sessionId) - Number(b.sessionId)
    );
}

/** Newest first. */
export function newestFirst<T extends { createdAt: number }>(rows: T[]): T[] {
  return [...rows].sort((a, b) => b.createdAt - a.createdAt);
}

export function isUpcoming(s: SessionDto, nowMs: number): boolean {
  return s.startsAt * 1000 > nowMs;
}

export type EventCard = {
  event: EventDto;
  issuer: IssuerDto | undefined;
  sessions: number;
  reviews: number;
  average: number | null;
};

/**
 * The issuer accounts of El Pana and Tester. Compared by address, because anyone can register the
 * same name. Their events named "Test…" stay off Explore. They keep their link and the issuer page
 * counts them.
 */
const TEST_EVENT_ISSUERS: readonly string[] = [
  "5YqtZWSFnUbq67V9RUGfz7dVuJG88311MM6DyKmzrSzV",
  "HJEPpGk7BfMpMKhi4BE7CzjDqG8dogKxxoiRHZ5zCdpf",
];

function isHiddenFromExplore(event: { issuer: string; name: string }): boolean {
  return TEST_EVENT_ISSUERS.includes(event.issuer) && event.name.startsWith("Test");
}

/** The reviews Explore's chain card may use: all of them, except those of events hidden from Explore. */
export function exploreReviews(
  index: Pick<IndexData, "reviews" | "events">
): IndexData["reviews"] {
  const hidden = new Set(
    index.events.filter(isHiddenFromExplore).map((e) => e.address as string)
  );
  return index.reviews.filter((r) => !hidden.has(r.event));
}

/** Explore: one card per event, with the reviews of all its sessions. Sorted by name. */
export function eventCards(index: IndexData): EventCard[] {
  return index.events
    .filter((event) => !isHiddenFromExplore(event))
    .map((event) => {
      const reviews = index.reviews.filter((r) => r.event === event.address);
      return {
        event,
        issuer: index.issuers.find((i) => i.address === event.issuer),
        sessions: index.sessions.filter((s) => s.event === event.address)
          .length,
        reviews: reviews.length,
        average: average(reviews),
      };
    })
    .sort((a, b) => a.event.name.localeCompare(b.event.name));
}

/** True if `wallet` is the issuer's authority or its current claim signer (the program's SelfReview). */
export function isIssuerKey(issuer: IssuerDto, wallet: string): boolean {
  return issuer.authority === wallet || issuer.claimSigner === wallet;
}

/** What the reader's wallet holds for a session, as read from the chain. */
export type MyCredential = { revoked: boolean; revokedAt: number };

export type GateRow =
  | { session: SessionDto; state: "write" }
  | { session: SessionDto; state: "revoked" }
  | { session: SessionDto; state: "reviewed"; review: ReviewDto };

export type Gate =
  | { kind: "connect" }
  | { kind: "issuer" }
  | { kind: "no-credential" }
  | { kind: "rows"; rows: GateRow[] };

/**
 * Which "Write a review" buttons to show for `sessions`. `creds` maps session → this wallet's
 * participation credential; `mine` are this wallet's current reviews.
 */
export function reviewGate(input: {
  wallet: string | undefined;
  issuer: IssuerDto;
  sessions: SessionDto[];
  creds: ReadonlyMap<string, MyCredential>;
  mine: ReviewDto[];
}): Gate {
  const { wallet, issuer, sessions, creds, mine } = input;
  if (!wallet) return { kind: "connect" };
  if (isIssuerKey(issuer, wallet)) return { kind: "issuer" };
  const rows: GateRow[] = [];
  for (const session of sessions) {
    const cred = creds.get(session.address);
    if (!cred) continue;
    const review = mine.find(
      (r) => r.session === session.address && r.author === wallet
    );
    if (review) rows.push({ session, state: "reviewed", review });
    else if (cred.revoked) rows.push({ session, state: "revoked" });
    else rows.push({ session, state: "write" });
  }
  return rows.length ? { kind: "rows", rows } : { kind: "no-credential" };
}

const DATE_TIME = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});

/**
 * "Session 2 · Lisbon · 3 Nov, 18:30" in a recurring event; "Lisbon · 3 Nov, 18:30" in a
 * non-recurring one, whose only session is not shown as a level of its own (docs/spec.md, Β1).
 * Time in the reader's time zone.
 */
export function sessionLabel(
  s: Pick<SessionDto, "sessionId" | "place" | "startsAt">,
  recurring: boolean
): string {
  const where = `${s.place} · ${formatTime(s.startsAt)}`;
  return recurring ? `Session ${s.sessionId} · ${where}` : where;
}

/** Unix seconds → "3 Nov, 18:30" in the reader's time zone. */
export function formatTime(unixS: number): string {
  return DATE_TIME.format(new Date(unixS * 1000));
}

/** Hue 0–359 from an address, for the generated cover. */
export function hueOf(address: string): number {
  let h = 0;
  for (let i = 0; i < address.length; i++)
    h = (h * 31 + address.charCodeAt(i)) >>> 0;
  return h % 360;
}

export function short(a: string, n = 4): string {
  return a.length <= n * 2 + 1 ? a : `${a.slice(0, n)}…${a.slice(-n)}`;
}

export function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}
