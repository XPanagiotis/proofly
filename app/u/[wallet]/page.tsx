"use client";
// Profile: the portable reputation of a wallet. Credentials are read straight from Solana
// (getProgramAccounts, memcmp holder @72), grouped by issuer; reviews come from the index.

import Link from "next/link";
import { useParams } from "next/navigation";
import useSWR from "swr";
import { type Address, isAddress } from "@solana/kit";
import { CredentialKind } from "../../generated/reviews";
import { credentialsOf } from "../../lib/chain";
import { topicName } from "../../lib/expertise";
import { useIndex, useRpc } from "../../lib/client/api";
import { useWallet } from "../../lib/wallet/context";
import {
  formatTime,
  newestFirst,
  plural,
  sessionLabel,
  short,
} from "../../lib/view";
import {
  Back,
  ExplorerLink,
  LoadError,
  Loading,
  Stars,
} from "../../components/ui";

export default function ProfilePage() {
  const { wallet: param } = useParams<{ wallet: string }>();
  const valid = isAddress(param);
  const rpc = useRpc();
  const index = useIndex();
  const { wallet } = useWallet();
  const creds = useSWR(valid ? ["profile-creds", param] : null, () =>
    credentialsOf(rpc, param as Address)
  );

  if (!valid)
    return (
      <>
        <Back href="/" label="Explore" />
        <p className="empty">This is not a wallet address.</p>
      </>
    );

  const own = wallet?.account.address === param;
  const data = index.data;
  const byIssuer = new Map<string, NonNullable<typeof creds.data>>();
  for (const c of creds.data ?? []) {
    const list = byIssuer.get(c.issuer) ?? [];
    list.push(c);
    byIssuer.set(c.issuer, list);
  }
  const reviews = data
    ? newestFirst(data.reviews.filter((r) => r.author === param))
    : [];

  return (
    <>
      <div className="page-hero">
        <Back href="/" label="Explore" />
        <div className="scr-head">
          <span className="lbl">Wallet</span>
          <h2 className="mono" style={{ fontSize: 20 }} title={param}>
            {short(param, 6)}
          </h2>
          <p className="sub">
            {own ? "Your reputation. " : ""}
            {creds.data
              ? `Credentials from ${plural(byIssuer.size, "independent issuer")}. `
              : ""}
            Any app can read them from Solana.{" "}
            <ExplorerLink path={`/address/${param}`}>Explorer ↗</ExplorerLink>
          </p>
        </div>
      </div>

      <div className="split">
        <div className="split-side">
          {creds.error && <LoadError error={creds.error} />}
          {!creds.data && !creds.error && <Loading what="credentials" shape="list" />}
          {creds.data && !creds.data.length && (
            <p className="empty">No credentials yet.</p>
          )}
          {[...byIssuer.entries()].map(([issuerAddr, list]) => {
            const issuer = data?.issuers.find((i) => i.address === issuerAddr);
            return (
              <section className="iss-group" key={issuerAddr}>
                <header>
                  <Link href={`/i/${issuerAddr}`} className="linkish">
                    {issuer?.name ?? short(issuerAddr)}
                  </Link>
                </header>
                <ul className="creds">
                  {list
                    .sort((a, b) => Number(b.issuedAt - a.issuedAt))
                    .map((c) => {
                      const session = data?.sessions.find(
                        (s) => s.address === c.scope
                      );
                      const event = data?.events.find(
                        (e) => e.address === session?.event
                      );
                      const participation =
                        c.kind === CredentialKind.Participation;
                      return (
                        <li key={c.address}>
                          <span>
                            {participation && session && event ? (
                              <Link
                                className="linkish"
                                href={`/e/${event.address}/s/${session.address}`}
                              >
                                {event.name} ·{" "}
                                {sessionLabel(session, event.recurring)}
                              </Link>
                            ) : !participation &&
                              topicName(data, c.scope) ? (
                              <span>{topicName(data, c.scope)}</span>
                            ) : (
                              <span className="mono">{short(c.scope)}</span>
                            )}
                          </span>
                          {participation ? (
                            <span className="badge">Participation</span>
                          ) : (
                            <span className="badge">
                              Expertise · L{c.level}
                            </span>
                          )}
                          <span className="meta">
                            Issued {formatTime(Number(c.issuedAt))}
                            {c.revoked && (
                              <>
                                {" · "}
                                <span className="bad">
                                  revoked {formatTime(Number(c.revokedAt))}
                                </span>
                              </>
                            )}
                            {" · "}
                            <ExplorerLink path={`/address/${c.address}`}>
                              Explorer ↗
                            </ExplorerLink>
                          </span>
                        </li>
                      );
                    })}
                </ul>
              </section>
            );
          })}
        </div>
        <div className="split-main">
          <h3 className="h3">Reviews written{data ? ` (${reviews.length})` : ""}</h3>
          {index.error && !data && <LoadError error={index.error} />}
          <ul className="myrevs">
            {reviews.map((r) => {
              const session = data?.sessions.find(
                (s) => s.address === r.session
              );
              const event = data?.events.find((e) => e.address === r.event);
              return (
                <li key={r.address}>
                  <Link href={`/e/${r.event}/s/${r.session}`}>
                    {event?.name ?? short(r.event)}
                    {session
                      ? ` · ${sessionLabel(session, event?.recurring ?? false)}`
                      : ""}
                  </Link>
                  <Stars value={r.rating} />
                </li>
              );
            })}
            {data && !reviews.length && <li className="muted">None yet.</li>}
          </ul>
        </div>
      </div>
    </>
  );
}
