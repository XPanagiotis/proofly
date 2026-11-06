"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import type { Address } from "@solana/kit";
import { useIndex, useNow, useReviews } from "../../lib/client/api";
import {
  average,
  isUpcoming,
  plural,
  sessionLabel,
  sessionsOf,
} from "../../lib/view";
import { Description } from "../../components/description";
import { ReviewGate } from "../../components/review-gate";
import { ReviewsList } from "../../components/reviews-list";
import {
  Back,
  Cover,
  Kind,
  LoadError,
  Loading,
  Stars,
  StatTiles,
} from "../../components/ui";

export default function EventPage() {
  const { event: eventParam } = useParams<{ event: string }>();
  const index = useIndex();
  const { reviews, error: reviewsError } = useReviews({ event: eventParam });
  const [filter, setFilter] = useState<string>("all");
  const now = useNow(60_000);

  if (index.error && !index.data) return <LoadError error={index.error} />;
  if (!index.data) return <Loading what="event" shape="page" />;
  const event = index.data.events.find((e) => e.address === eventParam);
  if (!event)
    return (
      <>
        <Back href="/" label="Explore" />
        <p className="empty">
          No event at this address. A new event can take a few seconds to
          appear.
        </p>
      </>
    );
  const issuer = index.data.issuers.find((i) => i.address === event.issuer);
  const sessions = sessionsOf(index.data, event.address);
  const all = reviews ?? [];
  const avg = average(all);
  const single = !event.recurring ? sessions[0] : undefined;
  const shown =
    filter === "all" ? all : all.filter((r) => r.session === filter);

  return (
    <>
      <div className="page-hero">
        <Back href="/" label="Explore" />
        {/* With photos, they show in full under the description instead. */}
        {!index.data.covers?.[event.address] && <Cover seed={event.address} />}
        <div className="subj-hero">
          <Kind kind={event.kind} />
          <h2>{event.name}</h2>
          <div className="by">
            Issued by{" "}
            {issuer ? (
              <Link href={`/i/${issuer.address}`} className="linkish">
                {issuer.name}
              </Link>
            ) : (
              "unknown issuer"
            )}
          </div>
          {single && <div className="by">{sessionLabel(single, false)}</div>}
        </div>
        <Description
          event={event.address as Address}
          session={single?.address as Address | undefined}
        />
        <div className="rate-big">
          {avg !== null ? (
            <>
              <b>{avg.toFixed(1)}</b>
              <Stars value={avg} />
              <span className="muted small">
                {plural(all.length, "verified review")}
                {event.recurring
                  ? ` across ${plural(sessions.length, "session")}`
                  : ""}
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
            single
              ? {
                  label: "Claimed",
                  value: String(single.issuedCount),
                  suffix: `/ ${single.maxParticipants}`,
                }
              : { label: "Sessions", value: String(sessions.length) },
          ]}
        />
      </div>

      <div className="split">
        <aside className="split-side">
          {event.recurring && (
            <div className="section">
              <h3 className="h3">Sessions</h3>
              <div
                className="chips"
                role="group"
                aria-label="Filter by session"
              >
                <button
                  type="button"
                  className="chip"
                  aria-pressed={filter === "all"}
                  onClick={() => setFilter("all")}
                >
                  All sessions{reviews ? ` · ${all.length}` : ""}
                </button>
                {sessions.map((s) => {
                  const rv = all.filter((r) => r.session === s.address);
                  const sa = average(rv);
                  return (
                    <button
                      type="button"
                      key={s.address}
                      className="chip"
                      aria-pressed={filter === s.address}
                      onClick={() => setFilter(s.address)}
                    >
                      {sessionLabel(s, true)}
                      {isUpcoming(s, now)
                        ? " · upcoming"
                        : `${sa !== null ? ` · ${sa.toFixed(1)}★` : ""} ${reviews ? ` · ${rv.length}` : ""}`}
                    </button>
                  );
                })}
              </div>
              {filter !== "all" && (
                <Link
                  className="linkish small"
                  href={`/e/${event.address}/s/${filter}`}
                >
                  Open this session →
                </Link>
              )}
            </div>
          )}

          {issuer && (
            <ReviewGate
              event={event.address}
              issuer={issuer}
              sessions={sessions}
              reviews={all}
              showLabels={event.recurring}
            />
          )}
        </aside>
        <div className="split-main">
          {reviewsError && !reviews && <LoadError error={reviewsError} />}
          {reviews ? (
            <ReviewsList
              reviews={shown}
              sessions={sessions}
              issuerName={issuer?.name ?? ""}
              showSession={event.recurring && filter === "all"}
              empty={
                filter === "all"
                  ? "No reviews yet. People with a participation credential can write the first one."
                  : "No reviews for this session yet. People with a participation credential can write the first one."
              }
            />
          ) : (
            !reviewsError && <Loading what="reviews" shape="list" />
          )}
        </div>
      </div>
    </>
  );
}
