"use client";
// Explore (docs/design/Main.dc.html, explore-mobile.dc.html). The lists and numbers come from
// /api/index; the only cyan on the page is the chain card, which checks a review for real.

import { useState } from "react";
import Link from "next/link";
import { REVIEWS_PROGRAM_ADDRESS } from "./generated/reviews";
import { useIndex } from "./lib/client/api";
import { liveStats } from "./lib/explore-check";
import { eventCards, plural, short } from "./lib/view";
import { ChainCard } from "./components/chain-card";
import { Cover, ExplorerLink, Kind, LoadError, Loading } from "./components/ui";

const KINDS = ["Workshop", "Talk", "Meetup"];

const HOW = [
  {
    title: "Scan the QR in the room",
    text: "The code changes every 30 seconds, and each session has a time window and a seat limit on-chain. A photo sent outside the room expires in a minute.",
    icon: (
      <>
        <path d="M4 8V5a1 1 0 0 1 1-1h3" />
        <path d="M16 4h3a1 1 0 0 1 1 1v3" />
        <path d="M20 16v3a1 1 0 0 1-1 1h-3" />
        <path d="M8 20H5a1 1 0 0 1-1-1v-3" />
        <rect x="9" y="9" width="6" height="6" rx="1" />
      </>
    ),
  },
  {
    title: "Write one review per session",
    text: "Your text and photos stay off-chain, so they can be removed. Solana stores only their fingerprint, bound to your wallet and your credential.",
    icon: (
      <>
        <path d="M4 20h4L18.5 9.5a2.1 2.1 0 0 0-3-3L5 17v3z" />
        <path d="M13.5 8.5l3 3" />
      </>
    ),
  },
  {
    title: "Anyone can verify",
    text: "Press Verify on any review. Your browser re-reads the chain, recomputes the fingerprint and checks that the author really was in the room.",
    icon: (
      <>
        <path d="M12 3l7 3v6c0 4.4-3 7.6-7 9-4-1.4-7-4.6-7-9V6l7-3z" />
        <path d="M9 12l2 2 4-4" />
      </>
    ),
  },
];

export default function Explore() {
  const { data, error } = useIndex();
  const [kind, setKind] = useState<string | null>(null);
  const cards = data ? eventCards(data) : [];
  const shown = kind ? cards.filter((c) => c.event.kind === kind) : cards;
  const stats = data ? liveStats(data) : null;
  const tiles = [
    { label: "Credentials issued", value: stats?.credentials },
    { label: "Reviews with a fingerprint", value: stats?.reviews },
    { label: "Issuers", value: stats?.issuers },
    { label: "Sessions", value: stats?.sessions },
  ];

  return (
    <div className="explore">
      <section className="ex-hero">
        <div className="ex-lead">
          <span className="ex-claim">Verified provenance, not verified truth</span>
          <h1 className="ex-title">Reviews only from people who were there.</h1>
          <p className="ex-text narrow">
            Each review is unlocked by a credential in the reviewer&rsquo;s own
            wallet. Check any of them yourself, straight from the chain.
          </p>
          <p className="ex-text wide">
            Every review on Proofly is unlocked by a participation credential in
            the reviewer&rsquo;s own wallet. Its fingerprint lives on Solana, so
            you can check any review yourself, straight from the chain.
          </p>
          <div className="ex-cta narrow">
            <Link href="/claim" className="btn primary wide">
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                aria-hidden="true"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M4 8V5a1 1 0 0 1 1-1h3" />
                <path d="M16 4h3a1 1 0 0 1 1 1v3" />
                <path d="M20 16v3a1 1 0 0 1-1 1h-3" />
                <path d="M8 20H5a1 1 0 0 1-1-1v-3" />
                <path d="M7 12h10" />
              </svg>
              Scan a QR to claim
            </Link>
            <a href="#events" className="btn wide">
              Explore events
            </a>
          </div>
          <div className="ex-cta wide">
            <a href="#events" className="btn primary">
              Explore events
            </a>
            <Link href="/issue" className="btn">
              Host a session
            </Link>
          </div>
        </div>
        <ChainCard index={data} indexFailed={!!error && !data} />
      </section>

      <ol className="ex-steps">
        <li>
          <span className="ex-num">01</span>Scan the QR in the room
        </li>
        <li>
          <span className="ex-num">02</span>Write one review per session
        </li>
        <li>
          <span className="ex-num">03</span>Anyone can verify it on-chain
        </li>
      </ol>

      <section className="ex-how" aria-labelledby="how">
        <h2 id="how" className="ex-label">
          How it works
        </h2>
        <div className="ex-how-grid">
          {HOW.map((h, i) => (
            <div key={h.title} className="ex-how-card">
              <div className="ex-how-top">
                <div className="ex-icon">
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    {h.icon}
                  </svg>
                </div>
                <span className="ex-num">0{i + 1}</span>
              </div>
              <h3>{h.title}</h3>
              <p>{h.text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="ex-live" aria-labelledby="live">
        <h2 id="live" className="ex-label">
          Live on devnet
        </h2>
        <dl className="ex-live-grid">
          {tiles.map((t) => (
            <div key={t.label} className="ex-tile">
              <dt>{t.label}</dt>
              <dd>{t.value ?? "—"}</dd>
            </div>
          ))}
        </dl>
        <p className="ex-live-note">
          Counted from program accounts · refreshed every 15 s
        </p>
      </section>

      <section id="events" className="ex-events" aria-labelledby="events-title">
        <div className="ex-events-head">
          <h2 id="events-title">Events</h2>
          <div className="ex-filters" role="group" aria-label="Filter by kind">
            {[null, ...KINDS].map((k) => (
              <button
                key={k ?? "all"}
                type="button"
                className="ex-filter"
                aria-pressed={kind === k}
                onClick={() => setKind(k)}
              >
                {k ?? "All"}
              </button>
            ))}
          </div>
        </div>
        {error && !data && <LoadError error={error} />}
        {!data && !error && <Loading what="events" shape="cards" />}
        {data && !shown.length && (
          <p className="empty">
            {kind ? `No ${kind.toLowerCase()} events yet.` : "No events yet."}
          </p>
        )}
        <div className="ev-grid">
          {shown.map((c) => (
            <article key={c.event.address} className="ev-card">
              <Cover seed={c.event.address} src={data?.covers?.[c.event.address]} />
              <div className="ev-body">
                <div className="ev-chips">
                  <Kind kind={c.event.kind} />
                  {c.event.recurring && <span className="badge">Recurring</span>}
                </div>
                <h3>
                  <Link href={`/e/${c.event.address}`} className="ev-link">
                    {c.event.name}
                  </Link>
                </h3>
                <p className="ev-by">
                  by{" "}
                  {c.issuer ? (
                    <Link href={`/i/${c.issuer.address}`}>{c.issuer.name}</Link>
                  ) : (
                    "unknown"
                  )}
                </p>
                <div className="ev-rate">
                  {c.average !== null ? (
                    <span>
                      <span className="star">★</span> {c.average.toFixed(1)}
                    </span>
                  ) : (
                    <span>No reviews yet</span>
                  )}
                  {c.average !== null && <span>{plural(c.reviews, "review")}</span>}
                  <span>{plural(c.sessions, "session")}</span>
                </div>
              </div>
            </article>
          ))}
          <article className="ex-host">
            <div className="ex-icon">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M12 5v14M5 12h14" />
              </svg>
            </div>
            <h3>Host a session</h3>
            <p>
              Create an event from your wallet. People in the room claim with one
              scan, and every review they write is tied to your public record.
            </p>
            <Link href="/issue" className="btn">
              Open the dashboard →
            </Link>
          </article>
        </div>
      </section>

      <footer className="ex-foot">
        <span>Program {short(REVIEWS_PROGRAM_ADDRESS)} · Solana devnet</span>
        <ExplorerLink path={`/address/${REVIEWS_PROGRAM_ADDRESS}`} className="link">
          explorer.solana.com ↗
        </ExplorerLink>
      </footer>
    </div>
  );
}
