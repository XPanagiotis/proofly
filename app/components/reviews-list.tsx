"use client";

import { useState } from "react";
import { useCardChain, useIndex } from "../lib/client/api";
import { useHiddenAuthors } from "../lib/client/use-hidden-authors";
import { expertiseOf } from "../lib/expertise";
import type { ReviewView } from "../lib/server/reviews";
import { type SessionDto, newestFirst, plural, sessionLabel } from "../lib/view";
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
  const { hidden, toggle } = useHiddenAuthors();
  const [showHidden, setShowHidden] = useState(false);
  if (!reviews.length) return <p className="empty">{empty}</p>;
  const hiddenCount = reviews.filter((r) => hidden.includes(r.author)).length;
  const shown = showHidden
    ? reviews
    : reviews.filter((r) => !hidden.includes(r.author));
  return (
    <div className="revs">
      {hiddenCount > 0 && (
        <p className="hidden-note muted small">
          <span>
            {plural(hiddenCount, "review")} from authors you hid on this device.
          </span>
          <button
            type="button"
            className="btn ghost small"
            aria-pressed={showHidden}
            onClick={() => setShowHidden(!showHidden)}
          >
            {showHidden ? "Hide them again" : "Show hidden authors"}
          </button>
        </p>
      )}
      {newestFirst(shown).map((r) => (
        <ReviewCard
          key={`${r.address}:${r.contentHash}`}
          review={r}
          sessionTag={showSession ? label(r.session) : undefined}
          issuerName={issuerName}
          chain={chain(r.address)}
          expertise={expertiseOf(index.data, r.author)}
          authorHidden={hidden.includes(r.author)}
          onToggleHide={() => toggle(r.author)}
        />
      ))}
    </div>
  );
}
