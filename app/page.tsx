"use client";

import Link from "next/link";
import { useIndex } from "./lib/client/api";
import { eventCards, plural } from "./lib/view";
import { Cover, Kind, LoadError, Loading, Stars } from "./components/ui";

export default function Explore() {
  const { data, error } = useIndex();
  const cards = data ? eventCards(data) : [];

  return (
    <>
      <div className="scr-head">
        <h2>Explore</h2>
        <p className="sub">
          Reviews only from people an issuer verified as participants.
        </p>
      </div>
      {error && !data && <LoadError error={error} />}
      {!data && !error && <Loading what="events" />}
      {data && !cards.length && <p className="empty">No events yet.</p>}
      <div className="cards">
        {cards.map((c) => (
          <article key={c.event.address} className="card-ev">
            <Cover
              seed={c.event.address}
              src={data?.covers?.[c.event.address]}
              small
            />
            <span className="ev-body">
              <Kind kind={c.event.kind} />
              <Link
                href={`/e/${c.event.address}`}
                className="subj-name card-link"
              >
                {c.event.name}
              </Link>
              <span className="subj-by">
                by{" "}
                {c.issuer ? (
                  <Link href={`/i/${c.issuer.address}`} className="issuer-link">
                    {c.issuer.name}
                  </Link>
                ) : (
                  "unknown"
                )}
              </span>
              <span className="subj-rate">
                {c.average !== null ? (
                  <>
                    <Stars value={c.average} />
                    <b>{c.average.toFixed(1)}</b> ·
                  </>
                ) : (
                  "No reviews yet ·"
                )}{" "}
                {plural(c.sessions, "session")} · {plural(c.reviews, "review")}
              </span>
            </span>
          </article>
        ))}
      </div>
    </>
  );
}
