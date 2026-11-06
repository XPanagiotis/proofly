"use client";
// Issuer page (docs/spec.md F26, "Ρίσκα": conflict of interest). The issuer is judged by the people
// it verifies and also decides who gets verified, so its whole public record is here, with the
// revocations that came after a review.
//
// Sources: events, sessions, reviews and the average come from /api/index (decoded from Solana by
// the server, cached 10 s). Credentials and revocations are read in this browser from the RPC
// (getProgramAccounts, Credential discriminator @0 + issuer @8). Pure math in app/lib/issuer-stats.ts.

import Link from "next/link";
import { useParams } from "next/navigation";
import useSWR from "swr";
import { type Address, isAddress } from "@solana/kit";
import { issuerCredentials } from "../../lib/chain";
import { useIndex, useRpc } from "../../lib/client/api";
import { formatDelay, issuerStats } from "../../lib/issuer-stats";
import {
  average,
  formatTime,
  plural,
  sessionLabel,
  sessionsOf,
  short,
} from "../../lib/view";
import {
  AddrLink,
  Back,
  ExplorerLink,
  Kind,
  LoadError,
  Loading,
  Stars,
} from "../../components/ui";

export default function IssuerPage() {
  const { issuer: param } = useParams<{ issuer: string }>();
  const valid = isAddress(param);
  const rpc = useRpc();
  const index = useIndex();
  const creds = useSWR(valid ? ["issuer-creds", param] : null, () =>
    issuerCredentials(rpc, param as Address)
  );

  if (!valid)
    return (
      <>
        <Back href="/" label="Explore" />
        <p className="empty">This is not an issuer address.</p>
      </>
    );
  if (index.error && !index.data) return <LoadError error={index.error} />;
  if (!index.data) return <Loading what="issuer" shape="page" />;
  const data = index.data;
  const issuer = data.issuers.find((i) => i.address === param);
  if (!issuer)
    return (
      <>
        <Back href="/" label="Explore" />
        <p className="empty">
          No issuer at this address. A new issuer can take a few seconds to
          appear.
        </p>
      </>
    );

  const stats = issuerStats(data, issuer.address, creds.data ?? null);
  const c = stats.credentials;
  const events = data.events
    .filter((e) => e.issuer === issuer.address)
    .sort((a, b) => a.name.localeCompare(b.name));
  const sessionOf = new Map(data.sessions.map((s) => [s.address, s]));
  const eventOf = new Map(data.events.map((e) => [e.address, e]));
  const pending = !c && !creds.error ? "…" : "–";

  return (
    <>
      <div className="page-hero">
        <Back href="/" label="Explore" />
      </div>

      <div className="split">
        <aside className="split-side">
          <div className="scr-head">
            <span className="lbl">Issuer</span>
            <h2>{issuer.name}</h2>
            <p className="sub">
              Authority{" "}
              <span className="mono" title={issuer.authority}>
                {short(issuer.authority, 6)}
              </span>{" "}
              ·{" "}
              <ExplorerLink path={`/address/${issuer.address}`}>
                Issuer account ↗
              </ExplorerLink>
            </p>
            <p className="sub">
              This issuer is judged by the people it verified, and it also
              decides who gets verified. So its whole record is public,
              including revocations that came after a review.
            </p>
          </div>

          <dl className="stats always">
            <Tile
              label="Average"
              value={stats.average !== null ? stats.average.toFixed(1) : "–"}
              suffix="/ 5"
            />
            <Tile label="Reviews" value={String(stats.reviews)} />
            <Tile label="Events" value={String(stats.events)} />
            <Tile label="Sessions" value={String(stats.sessions)} />
            <Tile label="Credentials" value={c ? String(c.issued) : pending} />
            <Tile label="Revoked" value={c ? String(c.revoked) : pending} />
          </dl>
          {creds.error && (
            <div className="notice bad" role="alert">
              Could not read the credentials from the RPC:{" "}
              {creds.error instanceof Error ? creds.error.message : "error"}.
              The other numbers are unaffected.
            </div>
          )}
          {c && (
            <p className="small muted">
              {plural(c.participation, "participation credential")}
              {c.expertise
                ? ` and ${plural(c.expertise, "expertise badge")}`
                : ""}
              . The sessions&apos; on-chain counters add up to{" "}
              {stats.claimedCount}; revoking does not lower them.
            </p>
          )}

          <section className="section" aria-labelledby="after-review">
            <h3 className="h3" id="after-review">
              Revoked after a review
              {c ? ` · ${c.revokedAfterReview.length}` : ""}
            </h3>
            {!c && !creds.error && <Loading what="revocations" />}
            {c && c.revokedAfterReview.length === 0 && (
              <p className="empty">
                None. No credential was revoked after its holder wrote a review.
              </p>
            )}
            {c && c.revokedAfterReview.length > 0 && (
              <ul className="iss-revoked">
                {c.revokedAfterReview.map((x) => {
                  const s = sessionOf.get(x.review.session);
                  const e = s && eventOf.get(s.event);
                  return (
                    <li key={x.credential} className="notice warn">
                      <span className="row between">
                        <Stars value={x.review.rating} />
                        <span className="mono small">
                          revoked {formatDelay(x.afterSeconds)} after
                        </span>
                      </span>
                      <span className="small">
                        Review by <AddrLink address={x.review.author} />
                        {e && s ? (
                          <>
                            {" "}
                            on{" "}
                            <Link
                              className="linkish"
                              href={`/e/${e.address}/s/${s.address}`}
                            >
                              {e.name}
                              {e.recurring ? ` · ${sessionLabel(s, true)}` : ""}
                            </Link>
                          </>
                        ) : null}
                        , {formatTime(x.review.createdAt)}. Revoked{" "}
                        {formatTime(x.revokedAt)}.
                      </span>
                      <span className="row">
                        <ExplorerLink path={`/address/${x.review.address}`}>
                          Review ↗
                        </ExplorerLink>
                        <ExplorerLink path={`/address/${x.credential}`}>
                          Credential ↗
                        </ExplorerLink>
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <details className="iss-sources small muted">
            <summary>Where these numbers come from</summary>
            <p>
              Events, sessions, reviews and the average: decoded from Solana by
              this site&apos;s server, at most 10 seconds old. Credentials and
              revocations: read by your browser straight from the Solana RPC. A
              withdrawn review is closed on-chain and does not count; a review
              whose text a moderator removed still counts.
            </p>
            <p>
              To check them yourself, call <code>getProgramAccounts</code> on
              the reviews program with a <code>memcmp</code> filter on the
              account type (bytes 0–7) and this issuer:
            </p>
            <ul>
              <li>
                Credentials: issuer at byte <code>8</code>
              </li>
              <li>
                Events: issuer at byte <code>8</code>
              </li>
              <li>
                Sessions: issuer at byte <code>40</code>
              </li>
              <li>
                Reviews: session at byte <code>40</code>, for each session
              </li>
            </ul>
            <code title={issuer.address}>{issuer.address}</code>
          </details>
        </aside>

        <div className="split-main">
          <h3 className="h3">Events · {events.length}</h3>
          {events.length === 0 && <p className="empty">No events yet.</p>}
          <ul className="iss-events">
            {events.map((e) => {
              const sessions = sessionsOf(data, e.address);
              const reviews = data.reviews.filter((r) => r.event === e.address);
              const avg = average(reviews);
              return (
                <li key={e.address}>
                  <Link href={`/e/${e.address}`} className="iss-event">
                    <Kind kind={e.kind} />
                    <span className="subj-name">{e.name}</span>
                    <span className="subj-rate">
                      {avg !== null ? (
                        <>
                          <Stars value={avg} />
                          <b>{avg.toFixed(1)}</b> ·
                        </>
                      ) : (
                        "No reviews yet ·"
                      )}{" "}
                      {plural(sessions.length, "session")} ·{" "}
                      {plural(reviews.length, "review")}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </>
  );
}

function Tile({
  label,
  value,
  suffix,
}: {
  label: string;
  value: string;
  suffix?: string;
}) {
  return (
    <div className="stat">
      <dt>{label}</dt>
      <dd>
        {value}
        {suffix && <small> {suffix}</small>}
      </dd>
    </div>
  );
}
