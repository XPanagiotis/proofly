"use client";
// Issuer dashboard (docs/spec.md, flows Α and Β; F25, F04). Sign in with one message (SIWS), then:
// "Become an issuer", QR claims on/off, new events (single or recurring), sessions with window and
// cap, the participants of each session, and "Revoke" on each of them (F09). Everything is read fresh from the RPC: the dashboard
// must see what it just created, so it never waits for the /api/index cache.

import { useState } from "react";
import Link from "next/link";
import useSWR from "swr";
import { toast } from "sonner";
import { type Address, unwrapOption } from "@solana/kit";
import { EventKind } from "../generated/reviews";
import { issuerCatalog, readDecoded, sessionCredentials } from "../lib/chain";
import { api, useIndex, useNow, useRpc } from "../lib/client/api";
import { useIssuerAuth } from "../lib/client/issuer-auth";
import { useMetaOutbox, useMetaOutboxRunner } from "../lib/client/meta-outbox";
import { parseTransactionError } from "../lib/errors";
import { useBalance } from "../lib/hooks/use-balance";
import { useSendTransaction } from "../lib/hooks/use-send-transaction";
import { nextId, windowState } from "../lib/issuer-forms";
import {
  issuerAddress,
  revokeCredentialIx,
  setClaimSignerIx,
} from "../lib/issuer-tx";
import { type ParticipantRow, participantRows } from "../lib/participants";
import { formatTime, plural, sessionLabel, short } from "../lib/view";
import { useWallet } from "../lib/wallet/context";
import { AddSession, BecomeIssuer, NewEvent } from "../components/issuer/forms";
import {
  AddrLink,
  ExplorerLink,
  Icon,
  Kind,
  LoadError,
  Loading,
} from "../components/ui";

type ClaimSignerInfo = { address: Address; low: boolean };

export default function IssuerDashboard() {
  const { wallet, signer } = useWallet();
  const auth = useIssuerAuth();
  const rpc = useRpc();
  const me = wallet?.account.address;

  const issuerAddr = useSWR(me ? ["issuer-pda", me] : null, () =>
    issuerAddress(me!)
  );
  const issuer = useSWR(
    issuerAddr.data && auth.signedIn ? ["issuer", issuerAddr.data] : null,
    () => readDecoded(rpc, issuerAddr.data!, "issuer")
  );
  useMetaOutboxRunner(auth.signedIn);

  if (!wallet)
    return (
      <div className="focus">
        <div className="scr-head">
          <span className="lbl">Issuer dashboard</span>
          <h2>Run events with verified reviews</h2>
          <p className="sub">
            Connect your wallet (top right) to create events and sessions and
            show the QR in the room. Proofly runs on Solana devnet.
          </p>
        </div>
      </div>
    );

  if (auth.loading) return <Loading what="your sign-in" />;

  if (!auth.signedIn)
    return (
      <div className="focus">
        <div className="scr-head">
          <span className="lbl">Issuer dashboard</span>
          <h2>Sign in</h2>
          <p className="sub">
            Your wallet signs one message to prove it is{" "}
            <span className="mono">{short(wallet.account.address)}</span>. It
            is free: not a transaction. The sign-in lasts 8 hours.
          </p>
        </div>
        {auth.otherWallet && (
          <div className="notice">
            Signed in as{" "}
            <span className="mono">{short(auth.otherWallet)}</span>, not the
            connected wallet. Sign in again with this one.
          </div>
        )}
        {auth.error && (
          <div className="notice bad" role="alert">
            {auth.error}
          </div>
        )}
        <button
          type="button"
          className="btn primary wide"
          disabled={auth.signing}
          onClick={auth.signIn}
        >
          {auth.signing ? "Waiting for the wallet…" : "Sign in with wallet"}
        </button>
      </div>
    );

  if (issuer.error) return <LoadError error={issuer.error} />;
  if (!issuer.data && issuer.isLoading) return <Loading what="your issuer" />;
  if (!signer) return <Loading what="your wallet" />;

  if (!issuer.data)
    return (
      <BecomeIssuer
        signer={signer}
        onDone={() => void issuer.mutate(undefined, { revalidate: true })}
      />
    );

  return (
    <Dashboard
      issuer={issuerAddr.data!}
      name={issuer.data.name}
      authority={issuer.data.authority}
      claimSigner={unwrapOption(issuer.data.claimSigner)}
      onIssuerChanged={() => void issuer.mutate()}
      onSignOut={auth.signOut}
    />
  );
}

function sol(lamports: bigint | null): string {
  if (lamports === null) return "…";
  return (Number(lamports) / 1e9).toFixed(3);
}

function Dashboard({
  issuer,
  name,
  authority,
  claimSigner,
  onIssuerChanged,
  onSignOut,
}: {
  issuer: Address;
  name: string;
  authority: Address;
  claimSigner: Address | null;
  onIssuerChanged: () => void;
  onSignOut: () => void;
}) {
  const rpc = useRpc();
  const { signer } = useWallet();
  const { lamports } = useBalance(authority);
  const catalog = useSWR(["issuer-catalog", issuer], () =>
    issuerCatalog(rpc, issuer), { refreshInterval: 15_000 }
  );
  const server = useSWR<ClaimSignerInfo>("/api/claim-signer", api, {
    refreshInterval: 60_000,
  });
  const metaOutbox = useMetaOutbox();
  const pendingMeta = metaOutbox.length;
  const unconfirmedMeta = metaOutbox.filter((e) => e.unconfirmed).length;
  const [form, setForm] = useState<
    { type: "event" } | { type: "session"; event: Address; name: string } | null
  >(null);

  if (!signer) return null;
  const claimsOn = !!server.data && claimSigner === server.data.address;

  async function freshCatalog() {
    const c = await issuerCatalog(rpc, issuer);
    void catalog.mutate(c, { revalidate: false });
    return c;
  }

  const events = [...(catalog.data?.events ?? [])].sort((a, b) =>
    Number(b.eventId - a.eventId)
  );

  return (
    <>
      <div className="page-hero">
        <div className="scr-head">
          <span className="lbl">Issuer dashboard</span>
          <h2>{name}</h2>
          <p className="sub">
            Authority <span className="mono">{short(authority)}</span> ·{" "}
            {sol(lamports)} SOL ·{" "}
            <ExplorerLink path={`/address/${issuer}`}>Issuer ↗</ExplorerLink>
          </p>
        </div>
      </div>

      <div className="split">
        <div className="split-side">
          <QrClaims
            issuer={issuer}
            claimSigner={claimSigner}
            server={server.data}
            serverError={server.error}
            onChanged={onIssuerChanged}
          />
          {pendingMeta > 0 && (
            <div className="notice">
              {plural(pendingMeta, "description")} waiting to be sent to the
              server. Retrying every 20 seconds.
              {unconfirmedMeta > 0 && (
                <>
                  {" "}
                  {unconfirmedMeta} of them belong to a transaction that
                  reported an error but may still land: kept until Solana shows
                  it can&apos;t (about 3 minutes at most).
                </>
              )}
            </div>
          )}
          <button
            type="button"
            className="btn primary wide"
            onClick={() => setForm({ type: "event" })}
            disabled={form?.type === "event"}
          >
            New event
          </button>
          <button type="button" className="btn ghost" onClick={onSignOut}>
            Sign out
          </button>
        </div>

        <div className="split-main">
          {form?.type === "event" && (
            <NewEvent
              issuer={issuer}
              signer={signer}
              nextEventId={async () =>
                nextId((await freshCatalog()).events.map((e) => e.eventId))
              }
              onDone={() => {
                setForm(null);
                void freshCatalog();
              }}
              onCancel={() => setForm(null)}
            />
          )}
          {form?.type === "session" && (
            <AddSession
              issuer={issuer}
              event={form.event}
              eventName={form.name}
              signer={signer}
              nextSessionId={async () =>
                nextId(
                  (await freshCatalog()).sessions
                    .filter((s) => s.event === form.event)
                    .map((s) => s.sessionId)
                )
              }
              onDone={() => {
                setForm(null);
                void freshCatalog();
              }}
              onCancel={() => setForm(null)}
            />
          )}

          <h3 className="h3">Your events ({events.length})</h3>
          {catalog.error && !catalog.data && <LoadError error={catalog.error} />}
          {!catalog.data && !catalog.error && <Loading what="your events" />}
          {catalog.data && !events.length && (
            <p className="empty">No events yet. Start with “New event”.</p>
          )}
          {events.map((e) => {
            const sessions = catalog
              .data!.sessions.filter((s) => s.event === e.address)
              .sort((a, b) => Number(a.sessionId - b.sessionId));
            return (
              <section className="panel" key={e.address}>
                <div className="row">
                  <Kind kind={kindName(e.kind)} />
                  {e.recurring && <span className="badge">Recurring</span>}
                </div>
                <h3 className="h3">
                  <Link className="plain" href={`/e/${e.address}`}>
                    {e.name}
                  </Link>
                </h3>
                <ul className="dsess-list">
                  {sessions.map((s) => (
                    <SessionRow
                      key={s.address}
                      session={s}
                      recurring={e.recurring}
                      event={e.address}
                      issuer={issuer}
                      claimsOn={claimsOn}
                    />
                  ))}
                  {!sessions.length && (
                    <li className="empty">No sessions yet.</li>
                  )}
                </ul>
                {e.recurring && (
                  <button
                    type="button"
                    className="btn ghost small"
                    onClick={() =>
                      setForm({ type: "session", event: e.address, name: e.name })
                    }
                  >
                    + Add session
                  </button>
                )}
              </section>
            );
          })}
        </div>
      </div>
    </>
  );
}

function kindName(kind: EventKind): string {
  return EventKind[kind] ?? "Event";
}

function QrClaims({
  issuer,
  claimSigner,
  server,
  serverError,
  onChanged,
}: {
  issuer: Address;
  claimSigner: Address | null;
  server: ClaimSignerInfo | undefined;
  serverError: unknown;
  onChanged: () => void;
}) {
  const { signer } = useWallet();
  const { send, isSending } = useSendTransaction();
  if (!signer) return null;
  const on = !!server && claimSigner === server.address;
  const other = !!claimSigner && !!server && claimSigner !== server.address;

  async function setTo(key: Address | null) {
    try {
      await send({ instructions: [setClaimSignerIx(issuer, signer!, key)] });
      toast.success(key ? "QR claims are on." : "QR claims are off.");
      onChanged();
    } catch (e) {
      toast.error(parseTransactionError(e));
    }
  }

  return (
    <section className="panel" aria-labelledby="qr-h">
      <div className="row between">
        <h3 className="h3" id="qr-h">
          QR claims
        </h3>
        {on ? (
          <span className="badge good">
            <Icon name="ok" />
            On
          </span>
        ) : (
          <span className="badge">Off</span>
        )}
      </div>
      {serverError ? (
        <LoadError error={serverError} />
      ) : !server ? (
        <Loading what="the server's claim key" />
      ) : on ? (
        <p className="small muted">
          The server&apos;s claim key{" "}
          <span className="mono">{short(server.address)}</span> can issue
          participation credentials for your sessions, inside each
          session&apos;s window and up to its cap. Nothing else: no events, no
          revocations, no expertise.
        </p>
      ) : (
        <p className="small muted">
          {other ? (
            <>
              Your claim signer is another key (
              <span className="mono">{short(claimSigner!)}</span>), so this
              server can&apos;t issue for you. Turning on replaces it.{" "}
            </>
          ) : (
            "Off. "
          )}
          Turn it on once: your wallet authorizes the server&apos;s claim key{" "}
          <span className="mono">{short(server.address)}</span> to issue
          participation credentials for your sessions, and nothing else.
        </p>
      )}
      {server?.low && (
        <div className="notice warn" role="status">
          The server&apos;s claim key is low on devnet SOL, so claims are
          paused until it is topped up.
        </div>
      )}
      {server &&
        (on ? (
          <button
            type="button"
            className="btn small"
            disabled={isSending}
            onClick={() => setTo(null)}
          >
            {isSending ? "Waiting for the wallet…" : "Turn off"}
          </button>
        ) : (
          <button
            type="button"
            className="btn primary wide"
            disabled={isSending}
            onClick={() => setTo(server.address)}
          >
            {isSending ? "Waiting for the wallet…" : "Turn on QR claims"}
          </button>
        ))}
    </section>
  );
}

function SessionRow({
  session: s,
  recurring,
  event,
  issuer,
  claimsOn,
}: {
  session: Awaited<ReturnType<typeof issuerCatalog>>["sessions"][number];
  recurring: boolean;
  event: Address;
  issuer: Address;
  claimsOn: boolean;
}) {
  const now = useNow(30_000);
  const [open, setOpen] = useState(false);
  const label = sessionLabel(
    { sessionId: String(s.sessionId), place: s.place, startsAt: Number(s.startsAt) },
    recurring
  );
  const state = windowState(
    { claimStart: Number(s.claimStart), claimEnd: Number(s.claimEnd) },
    Math.floor(now / 1000)
  );
  const page = recurring ? `/e/${event}/s/${s.address}` : `/e/${event}`;

  return (
    <li className="dsess">
      <div className="dsess-top">
        <div className="dsess-info">
          <Link className="plain" href={page}>
            <b>{label}</b>
          </Link>
          <span className="mono small muted">
            {s.issuedCount} / {s.maxParticipants} claimed ·{" "}
            <span className={`wstate ${state}`}>{state}</span> · claims{" "}
            {formatTime(Number(s.claimStart))} – {formatTime(Number(s.claimEnd))}
          </span>
        </div>
        <div className="row">
          {claimsOn ? (
            <Link className="btn small primary" href={`/issue/s/${s.address}/qr`}>
              Show QR
            </Link>
          ) : (
            <button
              type="button"
              className="btn small"
              disabled
              title="Turn on QR claims first"
            >
              Show QR
            </button>
          )}
          <button
            type="button"
            className="btn small"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
          >
            Participants
          </button>
        </div>
      </div>
      {open && <Participants session={s.address} issuer={issuer} />}
    </li>
  );
}

function Participants({
  session,
  issuer,
}: {
  session: Address;
  issuer: Address;
}) {
  const rpc = useRpc();
  const creds = useSWR(["session-creds", session], () =>
    sessionCredentials(rpc, session), { refreshInterval: 15_000 }
  );
  // Only to say which holder already wrote a review (cached 10 s); the credentials are fresh.
  const index = useIndex();
  const [confirming, setConfirming] = useState<Address | null>(null);
  if (creds.error) return <LoadError error={creds.error} />;
  if (!creds.data) return <Loading what="participants" />;
  const rows = participantRows(
    creds.data,
    (index.data?.reviews ?? []).filter((r) => r.session === session)
  );
  if (!rows.length) return <p className="empty">No participants yet.</p>;
  const revoked = rows.filter((r) => r.revoked).length;
  return (
    <>
      {revoked > 0 && (
        <p className="small muted">
          {rows.length - revoked} active · {revoked} revoked. Revoked
          credentials stay listed, here and on your public issuer page.
        </p>
      )}
      <ul className="creds attendees">
        {rows.map((p) => (
          <li key={p.credential} className={p.revoked ? "revoked" : undefined}>
            <AddrLink address={p.holder} />
            {p.revoked ? (
              <span className="badge warn">
                <Icon name="warn" />
                Revoked
              </span>
            ) : (
              <span className="badge">Participation</span>
            )}
            <span className="meta">
              Issued {formatTime(p.issuedAt)}
              {p.revokedAt !== null && <> · revoked {formatTime(p.revokedAt)}</>}
              {p.review && <> · reviewed {formatTime(p.review.createdAt)}</>}
              {" · "}
              <ExplorerLink path={`/address/${p.credential}`}>Explorer ↗</ExplorerLink>
            </span>
            {!p.revoked &&
              (confirming === p.credential ? (
                <RevokeConfirm
                  issuer={issuer}
                  row={p}
                  onCancel={() => setConfirming(null)}
                  onDone={() => {
                    setConfirming(null);
                    void creds.mutate();
                  }}
                />
              ) : (
                <span className="revoke-row">
                  <button
                    type="button"
                    className="btn small"
                    onClick={() => setConfirming(p.credential)}
                  >
                    Revoke
                  </button>
                </span>
              ))}
          </li>
        ))}
      </ul>
    </>
  );
}

/**
 * Before the wallet signs revoke_credential: what a revocation does and does not do (F09). The
 * program, not this page, sets revoked_at once and leaves issued_count as it is.
 */
function RevokeConfirm({
  issuer,
  row,
  onCancel,
  onDone,
}: {
  issuer: Address;
  row: ParticipantRow;
  onCancel: () => void;
  onDone: () => void;
}) {
  const { signer } = useWallet();
  const { send, isSending } = useSendTransaction();
  if (!signer) return null;

  async function revoke() {
    try {
      await send({
        instructions: [revokeCredentialIx(issuer, signer!, row.credential)],
      });
      toast.success("Credential revoked.");
      onDone();
    } catch (e) {
      toast.error(parseTransactionError(e));
    }
  }

  return (
    <div className="revoke-confirm" role="group" aria-label="Confirm revoke">
      <p className="small">
        <b>Revoke the credential of {short(row.holder)}?</b> This cannot be
        undone.
      </p>
      <ul className="small">
        <li>
          The credential stays visible on Solana, marked revoked with the time
          of the revocation.
        </li>
        <li>
          A review that already exists stays, with ⚠ &ldquo;Revoked after this
          review was written&rdquo;.
          {row.review ? (
            <b> This holder wrote one ({row.review.rating} / 5).</b>
          ) : (
            " This holder has not written one, and now never can for this session."
          )}
        </li>
        <li>
          The revocation is public on your issuer page
          {row.review ? ", in \u201cRevoked after a review\u201d" : ""}.
        </li>
        <li>
          issued_count does not go down: the seat stays used, so the cap does
          not free up.
        </li>
      </ul>
      <div className="row">
        <button
          type="button"
          className="btn danger small"
          disabled={isSending}
          onClick={revoke}
        >
          {isSending ? "Waiting for the wallet…" : "Yes, revoke"}
        </button>
        <button
          type="button"
          className="btn small"
          disabled={isSending}
          onClick={onCancel}
        >
          Cancel
        </button>
      </div>
    </div>
  );
}
