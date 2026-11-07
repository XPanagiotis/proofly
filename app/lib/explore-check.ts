// The chain card of Explore: one recent review, checked for real in this browser. The server's
// lists only say which review to look at and hand over its text and salt. The five accounts come
// from one getMultipleAccounts, and app/lib/verify.ts decides, the same check as the verify panel.
// Anything short of a full pass returns null, and the card stays neutral with no ✓.
// Pure: the reads are passed in.

import type { Address } from "@solana/kit";
import { findCredentialPda, findReviewPda } from "../generated/reviews";
import { type RawAccount, tryDecode } from "./accounts";
import type { IndexData, ReviewDto } from "./server/index-data";
import type { ReviewView } from "./server/reviews";
import { verifyReview } from "./verify";
import { verifySummary } from "./verify-view";
import { exploreReviews, newestFirst, sessionLabel, short } from "./view";

/** At most this many /api/reviews reads looking for a review with text. */
export const MAX_SESSIONS_TRIED = 3;

export const CHAIN_KINDS = [
  "Review",
  "Credential",
  "Session",
  "Event",
  "Issuer",
] as const;

export type ChainNode = {
  kind: (typeof CHAIN_KINDS)[number];
  /** Short address, read on-chain. */
  meta: string;
  title: string;
  /** Rating on the Review account, on the first node only. */
  rating?: number;
};

export type ChainCheck = { summary: string; nodes: ChainNode[] };

/** Text and salt, and no photos to download on the landing page. */
export function canRecompute(v: ReviewView): boolean {
  return (
    v.status === "active" &&
    v.text !== null &&
    !!v.salt &&
    (v.photos ?? []).length === 0
  );
}

/** The first characters of a text, on one line, never cutting a character in two. */
export function excerpt(text: string, max = 64): string {
  const line = text.replace(/\s+/g, " ").trim();
  const chars = [...line];
  return chars.length <= max ? line : `${chars.slice(0, max).join("").trimEnd()}…`;
}

export type ChainReads = {
  /** GET /api/reviews?session=… */
  reviewsOfSession(session: Address): Promise<ReviewView[]>;
  /** One getMultipleAccounts. */
  accounts(addresses: Address[]): Promise<RawAccount[]>;
};

export async function checkRecentReview(
  index: Pick<IndexData, "reviews" | "sessions" | "events">,
  reads: ChainReads
): Promise<ChainCheck | null> {
  const tried = new Set<string>();
  const reviews = exploreReviews(index);
  for (const dto of newestFirst(reviews)) {
    if (tried.has(dto.session)) continue;
    if (tried.size >= MAX_SESSIONS_TRIED) return null;
    tried.add(dto.session);
    const views = await reads.reviewsOfSession(dto.session);
    // Newest first: the newest review of this session that has text.
    const ours = new Map(views.map((v) => [v.address, v]));
    const pick = newestFirst(
      reviews.filter((r) => r.session === dto.session)
    ).find((r) => {
      const v = ours.get(r.address);
      return v && canRecompute(v);
    });
    if (pick) return checkOne(pick, ours.get(pick.address)!, index, reads);
  }
  return null;
}

async function checkOne(
  dto: ReviewDto,
  view: ReviewView,
  index: Pick<IndexData, "sessions">,
  reads: ChainReads
): Promise<ChainCheck | null> {
  const hint = index.sessions.find((s) => s.address === dto.session);
  if (!hint) return null;
  const raw = await reads.accounts([
    dto.address,
    dto.credential,
    dto.session,
    dto.event,
    hint.issuer,
  ]);
  const review = tryDecode(raw[0] ?? null, "review");
  const credential = tryDecode(raw[1] ?? null, "credential");
  const session = tryDecode(raw[2] ?? null, "session");
  const event = tryDecode(raw[3] ?? null, "event");
  const issuer = tryDecode(raw[4] ?? null, "issuer");
  if (!review || !credential || !session || !event || !issuer) return null;
  // The accounts must be the ones the review points to on-chain, not just the server's word.
  if (
    review.session !== dto.session ||
    review.credential !== dto.credential ||
    review.event !== dto.event ||
    session.issuer !== hint.issuer
  )
    return null;
  const [[reviewPda], [credentialPda]] = await Promise.all([
    findReviewPda({ session: review.session, author: review.author }),
    findCredentialPda({ session: review.session, holder: review.author }),
  ]);
  const steps = await verifyReview({
    reviewAddress: dto.address,
    expectedReviewPda: reviewPda,
    review,
    expectedCredentialPda: credentialPda,
    credential,
    session,
    event,
    issuer,
    content: { status: "active", text: view.text, salt: view.salt },
  });
  if (!steps.every((s) => s.state === "ok")) return null;
  return {
    summary: verifySummary(steps).text,
    nodes: [
      {
        kind: "Review",
        meta: short(dto.address),
        title: `“${excerpt(view.text!)}”`,
        rating: review.rating,
      },
      {
        kind: "Credential",
        meta: short(dto.credential),
        title: "Participation · not revoked",
      },
      {
        kind: "Session",
        meta: short(dto.session),
        title: sessionLabel(
          {
            sessionId: session.sessionId.toString(),
            place: session.place,
            startsAt: Number(session.startsAt),
          },
          event.recurring
        ),
      },
      { kind: "Event", meta: short(dto.event), title: event.name },
      { kind: "Issuer", meta: short(hint.issuer), title: issuer.name },
    ],
  };
}

export type LiveStats = {
  credentials: number;
  reviews: number;
  issuers: number;
  sessions: number;
};

/** The four numbers of "Live on devnet", from /api/index. Revoked credentials stay counted as issued. */
export function liveStats(
  index: Pick<IndexData, "sessions" | "expertise" | "reviews" | "issuers">
): LiveStats {
  return {
    credentials:
      index.sessions.reduce((n, s) => n + s.issuedCount, 0) +
      (index.expertise ?? []).length,
    reviews: index.reviews.length,
    issuers: index.issuers.length,
    sessions: index.sessions.length,
  };
}
