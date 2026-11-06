// What the claim page shows once the credential is in the wallet (docs/design/claim-success.dc.html).
// Presentation only: the page passes what it read from the chain and what POST /api/claim returned.
// The cyan chip and steps stand on the credential read from the RPC; a revoked one gets a warning.
import Link from "next/link";
import { short } from "../lib/view";
import { ExplorerLink, Icon } from "./ui";

const CLOCK = new Intl.DateTimeFormat("en-GB", {
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});

/** Unix seconds → "18:42:07" in the reader's time zone. */
export function clockTime(unixS: number): string {
  return CLOCK.format(new Date(unixS * 1000));
}

export type ClaimTicketProps = {
  eventName: string;
  /** e.g. "Session 2 · Online · 6 Nov, 18:30" */
  sessionLabel: string;
  issuerName: string;
  issuerHref: string;
  holder: string;
  /** Credential.issued_at, unix seconds. */
  issuedAt: number;
  revoked: boolean;
  writeHref: string;
  profileHref: string;
  /** Only right after a claim from this page; absent when the page is opened again later. */
  claim?: { signature: string; afterS: number; toppedUp: boolean };
};

export function ClaimTicket(p: ClaimTicketProps) {
  return (
    <div className="focus bare ticket-page">
      <ol className="ticket-steps" aria-label="Progress">
        <li className="done">
          <Icon name="ok" /> Connect
        </li>
        <li className="done">
          <Icon name="ok" /> Claim
        </li>
        <li aria-current="step">3 Review</li>
      </ol>

      <div className="ticket-head">
        <h1>You were there.</h1>
        <p>
          {p.revoked
            ? "The issuer revoked this credential."
            : "Your participation credential is now in your wallet."}
        </p>
      </div>

      <div className="ticket">
        <div className="ticket-top">
          {p.revoked ? (
            <span className="badge warn">
              <Icon name="warn" />
              Revoked
            </span>
          ) : (
            <span className="badge good">
              <Icon name="ok" />
              Participant
            </span>
          )}
          <h2>{p.eventName}</h2>
          <span className="ticket-where">{p.sessionLabel}</span>
          <span className="ticket-by">
            by <Link href={p.issuerHref}>{p.issuerName}</Link>
          </span>
        </div>
        <div className="ticket-tear" aria-hidden="true" />
        <dl className="ticket-data">
          <div>
            <dt>Holder</dt>
            <dd title={p.holder}>{short(p.holder)}</dd>
          </div>
          <div>
            <dt>Issued</dt>
            <dd>{clockTime(p.issuedAt)}</dd>
          </div>
          {p.claim && (
            <>
              <div>
                <dt>Claimed in</dt>
                <dd>{p.claim.afterS} s after opening</dd>
              </div>
              <div>
                <dt>Transaction</dt>
                <dd>
                  <ExplorerLink path={`/tx/${p.claim.signature}`} className="link">
                    {short(p.claim.signature)} ↗
                  </ExplorerLink>
                </dd>
              </div>
            </>
          )}
        </dl>
      </div>

      {!p.revoked && (
        <p className="ticket-note">
          It unlocks one review for this session, and it stays yours wherever you
          go next.
        </p>
      )}
      {p.claim?.toppedUp && (
        <span className="ticket-topup">
          +0.01 devnet SOL added for fees and the review deposit.
        </span>
      )}

      <div className="ticket-actions">
        {!p.revoked && (
          <Link className="btn primary wide" href={p.writeHref}>
            Write a review
          </Link>
        )}
        <Link className="btn wide" href={p.profileHref}>
          See it in your profile
        </Link>
      </div>
    </div>
  );
}
