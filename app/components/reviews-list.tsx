"use client";

import { useCardChain, useIndex } from "../lib/client/api";
import { expertiseOf } from "../lib/expertise";
import type { ReviewView } from "../lib/server/reviews";
import { type SessionDto, newestFirst, sessionLabel } from "../lib/view";
import { ReviewCard } from "./review-card";

export function ReviewsList({
  reviews,
  sessions,
  issuerName,
  showSession,
  empty,
}: {
  reviews: ReviewView[];
  sessions: SessionDto[];
  issuerName: string;
  showSession: boolean;
  empty: string;
}) {
  // Cyan chips only from accounts read here from the RPC, not from the server's list.
  const chain = useCardChain(reviews.map((r) => r.address));
  // Expertise badges from the /api/index cache (SWR shares the page's request): no RPC per card.
  const index = useIndex();
  const label = (s: string) => {
    const session = sessions.find((x) => x.address === s);
    // shown only when showSession, i.e. in a recurring event
    return session ? sessionLabel(session, true) : undefined;
  };
  if (!reviews.length) return <p className="empty">{empty}</p>;
  return (
    <div className="revs">
      {newestFirst(reviews).map((r) => (
        <ReviewCard
          key={`${r.address}:${r.contentHash}`}
          review={r}
          sessionTag={showSession ? label(r.session) : undefined}
          issuerName={issuerName}
          chain={chain(r.address)}
          expertise={expertiseOf(index.data, r.author)}
        />
      ))}
    </div>
  );
}
