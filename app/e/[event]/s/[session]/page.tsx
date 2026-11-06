"use client";

import Link from "next/link";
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
  StatTiles,
} from "../../../../components/ui";

export default function SessionPage() {
  const params = useParams<{ event: string; session: string }>();
  const index = useIndex();
  const { reviews, error: reviewsError } = useReviews({
    session: params.session,
  });

  if (index.error && !index.data) return <LoadError error={index.error} />;
  if (!index.data) return <Loading what="session" shape="page" />;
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
      <div className="page-hero">
        <Back href={`/e/${event.address}`} label={event.name} />
        <div className="subj-hero">
          <Kind kind={event.kind} />
          <h2>{event.name}</h2>
          <div className="by">
            {sessionLabel(session, event.recurring)} · issued by{" "}
            {issuer ? (
              <Link href={`/i/${issuer.address}`} className="linkish">
                {issuer.name}
              </Link>
            ) : (
              "unknown"
            )}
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
          ) : reviews ? (
            <span className="muted">No reviews yet</span>
          ) : null}
        </div>
        <StatTiles
          stats={[
            {
              label: "Average",
              value: avg !== null ? avg.toFixed(1) : "–",
              suffix: "/ 5",
            },
            { label: "Reviews", value: reviews ? String(all.length) : "–" },
            {
              label: "Claimed",
              value: String(session.issuedCount),
              suffix: `/ ${session.maxParticipants}`,
            },
          ]}
        />
      </div>
      <div className="split">
        <aside className="split-side">
          {issuer && (
            <ReviewGate
              event={event.address}
              issuer={issuer}
              sessions={[session]}
              reviews={all}
              showLabels={false}
            />
          )}
        </aside>
        <div className="split-main">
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
            !reviewsError && <Loading what="reviews" shape="list" />
          )}
        </div>
      </div>
    </>
  );
}
