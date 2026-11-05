// Issuer page /i/[issuer] (docs/spec.md F26, "Ρίσκα": σύγκρουση συμφέροντος). Pure (tested).
//
// Sources:
//   - events, sessions, reviews: /api/index (decoded from Solana by the server, cached 10 s);
//   - credentials and revocations: read in the browser from the RPC (getProgramAccounts,
//     memcmp issuer @8), because /api/index carries no participation credentials (since 3ε it
//     carries the expertise ones only, for the badges).
// Reviews are the on-chain Review accounts: one whose text a moderator removed is still there and
// still counts (A7); a withdrawn one was closed (close_review) and is gone, so it does not count.

import { CredentialKind } from "../generated/reviews";
import { average } from "./view";
import type { IndexData, ReviewDto } from "./server/index-data";

export type IssuerCredential = {
  address: string;
  issuer: string;
  scope: string;
  holder: string;
  kind: CredentialKind;
  issuedAt: bigint | number;
  revoked: boolean;
  revokedAt: bigint | number;
};

export type RevokedAfterReview = {
  review: ReviewDto;
  credential: string;
  revokedAt: number;
  /** revoked_at − created_at of the review, in seconds (≥ 0). */
  afterSeconds: number;
};

/**
 * Credentials revoked after their holder wrote a review with them. write_review refuses a revoked
 * credential (CredentialRevoked), so every revoked credential that a live review points to was
 * revoked after that review; the time gap is shown. Newest revocation first.
 */
export function revokedAfterReview(
  reviews: readonly ReviewDto[],
  credentials: readonly IssuerCredential[]
): RevokedAfterReview[] {
  const byAddress = new Map(credentials.map((c) => [c.address, c]));
  const out: RevokedAfterReview[] = [];
  for (const r of reviews) {
    const c = byAddress.get(r.credential);
    if (!c || !c.revoked) continue;
    const revokedAt = Number(c.revokedAt);
    if (revokedAt < r.createdAt) continue; // cannot happen on-chain; never shown as "after"
    out.push({
      review: r,
      credential: c.address,
      revokedAt,
      afterSeconds: revokedAt - r.createdAt,
    });
  }
  return out.sort((a, b) => b.revokedAt - a.revokedAt);
}

export type IssuerStats = {
  events: number;
  sessions: number;
  reviews: number;
  average: number | null;
  /** Sum of Session.issued_count: the on-chain counter of participation credentials. */
  claimedCount: number;
  /** null until the credentials are read from the RPC. */
  credentials: {
    issued: number;
    participation: number;
    expertise: number;
    revoked: number;
    revokedAfterReview: RevokedAfterReview[];
  } | null;
};

export function issuerStats(
  index: IndexData,
  issuer: string,
  credentials: readonly IssuerCredential[] | null
): IssuerStats {
  const events = index.events.filter((e) => e.issuer === issuer);
  const eventSet = new Set(events.map((e) => e.address as string));
  const sessions = index.sessions.filter(
    (s) => s.issuer === issuer && eventSet.has(s.event)
  );
  const sessionSet = new Set(sessions.map((s) => s.address as string));
  const reviews = index.reviews.filter((r) => sessionSet.has(r.session));
  const own = credentials?.filter((c) => c.issuer === issuer) ?? null;
  return {
    events: events.length,
    sessions: sessions.length,
    reviews: reviews.length,
    average: average(reviews),
    claimedCount: sessions.reduce((n, s) => n + s.issuedCount, 0),
    credentials: own && {
      issued: own.length,
      participation: own.filter((c) => c.kind === CredentialKind.Participation)
        .length,
      expertise: own.filter((c) => c.kind === CredentialKind.Expertise).length,
      revoked: own.filter((c) => c.revoked).length,
      revokedAfterReview: revokedAfterReview(reviews, own),
    },
  };
}

/** 42 → "42 s", 3 700 → "1 h 1 min", 200 000 → "2 d 7 h". */
export function formatDelay(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  if (s < 60) return `${s} s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  if (h < 24) return m % 60 ? `${h} h ${m % 60} min` : `${h} h`;
  const d = Math.floor(h / 24);
  return h % 24 ? `${d} d ${h % 24} h` : `${d} d`;
}
