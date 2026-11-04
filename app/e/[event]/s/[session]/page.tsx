"use client";

import { useParams } from "next/navigation";
import type { Address } from "@solana/kit";
import { useIndex, useReviews } from "../../../../lib/client/api";
import { average, plural, sessionLabel } from "../../../../lib/view";
import { Description } from "../../../../components/description";
import { ReviewGate } from "../../../../components/review-gate";
import { ReviewsList } from "../../../../components/reviews-list";
import {
  Back,
  Kind,
  LoadError,
  Loading,
  Stars,
} from "../../../../components/ui";

export default function SessionPage() {
  const params = useParams<{ event: string; session: string }>();
  const index = useIndex();
  const { reviews, error: reviewsError } = useReviews({
    session: params.session,
  });

  if (index.error && !index.data) return <LoadError error={index.error} />;
  if (!index.data) return <Loading what="session" />;
  const session = index.data.sessions.find((s) => s.address === params.session);
  const event = index.data.events.find((e) => e.address === session?.event);
  if (!session || !event || event.address !== params.event)
    return (
      <>
        <Back href={`/e/${params.event}`} label="Event" />
        <p className="empty">
          No session of this event at this address. A new session can take a few
          seconds to appear.
        </p>
      </>
    );
  const issuer = index.data.issuers.find((i) => i.address === event.issuer);
  const all = reviews ?? [];
  const avg = average(all);

  return (
    <>
      <Back href={`/e/${event.address}`} label={event.name} />
      <div className="subj-hero">
        <Kind kind={event.kind} />
        <h2>{event.name}</h2>
        <div className="by">
          {sessionLabel(session, event.recurring)} · issued by{" "}
          {issuer?.name ?? "unknown"}
        </div>
      </div>
      <Description
        event={event.address as Address}
        session={session.address as Address}
      />
      <div className="rate-big">
        {avg !== null ? (
          <>
            <b>{avg.toFixed(1)}</b>
            <Stars value={avg} />
            <span className="muted small">
              {plural(all.length, "verified review")}
            </span>
          </>
        ) : (
          <span className="muted">No reviews yet</span>
        )}
      </div>
      {issuer && (
        <ReviewGate
          event={event.address}
          issuer={issuer}
          sessions={[session]}
          reviews={all}
          showLabels={false}
        />
      )}
      {reviewsError && !reviews && <LoadError error={reviewsError} />}
      {reviews ? (
        <ReviewsList
          reviews={all}
          sessions={[session]}
          issuerName={issuer?.name ?? ""}
          showSession={false}
          empty="No reviews for this session yet. People with a participation credential can write the first one."
        />
      ) : (
        !reviewsError && <Loading what="reviews" />
      )}
    </>
  );
}
