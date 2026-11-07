"use client";
// Claim (flow Β, steps 3–5): the page the rotating QR opens, /c/<session>.<code>.
// The wallet signs nothing here: the server's claim signer sends issue_credential (+ top-up).
// Window, cap and one credential per wallet are enforced by the program.

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import useSWR from "swr";
import type { Address } from "@solana/kit";
import { claimCodeExpired, parseClaimToken } from "../../lib/claim-token";
import { participationCredentials, readDecoded } from "../../lib/chain";
import { ApiError, api, useNow, useRpc } from "../../lib/client/api";
import { claimWalletOptions, phantomBrowseLink } from "../../lib/phantom";
import { useWallet } from "../../lib/wallet/context";
import { formatTime, sessionLabel } from "../../lib/view";
import { WalletButton } from "../../components/wallet-button";
import { ExplorerLink } from "../../components/ui";
import { ClaimTicket } from "../../components/claim-ticket";

const noop = () => () => {};

type ClaimResult = {
  signature: string;
  status: "confirmed" | "pending";
  session: string;
  toppedUp: boolean;
};

function useClaimTarget(session: Address | undefined) {
  const rpc = useRpc();
  return useSWR(
    session ? ["claim-target", session] : null,
    async () => {
      const s = await readDecoded(rpc, session!, "session");
      if (!s) return null;
      const [event, issuer] = await Promise.all([
        readDecoded(rpc, s.event, "event"),
        readDecoded(rpc, s.issuer, "issuer"),
      ]);
      return event && issuer ? { s, event, issuer } : null;
    },
    { refreshInterval: 10_000 }
  );
}

export default function ClaimPage() {
  const { token: raw } = useParams<{ token: string }>();
  const token = decodeURIComponent(raw);
  const parsed = parseClaimToken(token);
  const { wallet, connectors, status } = useWallet();
  const me = wallet?.account.address;
  const rpc = useRpc();
  const target = useClaimTarget(parsed?.session);
  const [openedAt] = useState(() => Date.now());
  const now = useNow(1_000);
  const pageHref = useSyncExternalStore(
    noop,
    () => window.location.href,
    () => null
  );
  const [claiming, setClaiming] = useState(false);
  const [result, setResult] = useState<ClaimResult & { afterS: number }>();
  const [error, setError] = useState<string>();

  const cred = useSWR(
    me && parsed ? ["claim-cred", me, parsed.session] : null,
    () => participationCredentials(rpc, me!, [parsed!.session]),
    // poll while a sent claim is still pending
    { refreshInterval: result?.status === "pending" ? 2_000 : 0 }
  );
  const credential = parsed ? cred.data?.get(parsed.session) : undefined;
  const has = !!credential;

  if (!parsed)
    return (
      <div className="notice bad">
        This QR link is not valid. Scan the code on the screen again.
      </div>
    );

  const t = target.data;
  const isIssuer =
    !!me &&
    !!t &&
    (t.issuer.authority === me ||
      (t.issuer.claimSigner.__option === "Some" &&
        t.issuer.claimSigner.value === me));
  const label = t
    ? sessionLabel(
        {
          sessionId: t.s.sessionId.toString(),
          place: t.s.place,
          startsAt: Number(t.s.startsAt),
        },
        t.event.recurring
      )
    : "";
  const openedS = Math.max(0, Math.floor((now - openedAt) / 1000));
  // Expired: the server said so, or the page is older than any code. Not once claimed or sent.
  const expired =
    !has &&
    result?.status !== "pending" &&
    claimCodeExpired({ openedAtMs: openedAt, nowMs: now, serverError: error });
  const rescan = (
    <div className="notice warn" role="status">
      <span>
        This QR code has expired: a code lasts 30–60 seconds. Scan the one on
        the screen now.
      </span>
      <Link className="btn primary wide" href="/claim">
        Scan the current QR
      </Link>
    </div>
  );

  async function claim() {
    if (!me) return;
    setClaiming(true);
    setError(undefined);
    const afterS = Math.floor((Date.now() - openedAt) / 1000);
    try {
      const r = await api<ClaimResult>("/api/claim", {
        method: "POST",
        body: JSON.stringify({ token, wallet: me }),
      });
      setResult({ ...r, afterS });
      void cred.mutate();
    } catch (e) {
      setError(
        e instanceof ApiError || e instanceof Error
          ? e.message
          : "Claim failed. Try again."
      );
    } finally {
      setClaiming(false);
    }
  }

  let action: React.ReactNode;
  if (!pageHref) {
    action = null; // before hydration: wallets are discovered in the browser only
  } else if (!me) {
    const options = claimWalletOptions(
      connectors.map((c) => c.name),
      navigator.userAgent
    );
    action = (
      <>
        {options.connect && (
          <div className="row">
            <WalletButton />
            {status === "connecting" && (
              <span className="muted small">Connecting…</span>
            )}
          </div>
        )}
        {options.openInPhantom && (
          <div className="notice">
            <span>
              {options.connect
                ? "Or open this page inside Phantom to claim."
                : "No wallet in this browser. Open this page inside Phantom to claim."}
            </span>
            <a
              className={`btn wide${options.connect ? "" : " primary"}`}
              href={phantomBrowseLink(
                pageHref,
                new URL(pageHref).origin,
                navigator.userAgent
              )}
            >
              Open in Phantom
            </a>
            <span className="muted small">
              The QR code changes every 30 seconds. If this one expires, open
              Claim in Proofly&apos;s menu, inside Phantom, and scan the current
              one.
            </span>
          </div>
        )}
      </>
    );
  } else if (isIssuer) {
    action = (
      <p className="muted small">
        This is your own session. Issuers hand out the QR, they don&apos;t claim
        it.
      </p>
    );
  } else if (has) {
    // The ticket below replaces this as soon as the session's accounts are read.
    action = (
      <div className="success">
        <b>Credential in your wallet.</b>
      </div>
    );
  } else if (result?.status === "pending") {
    action = (
      <div className="notice">
        <span>
          Sent. Waiting for Solana to confirm your credential…{" "}
          <ExplorerLink path={`/tx/${result.signature}`}>
            Transaction ↗
          </ExplorerLink>
        </span>
      </div>
    );
  } else if (expired) {
    action = rescan;
  } else {
    action = (
      <button
        type="button"
        className="btn primary wide"
        disabled={claiming || cred.isLoading}
        onClick={claim}
      >
        {claiming ? "Claiming…" : "Claim credential"}
      </button>
    );
  }

  if (t && me && credential && !isIssuer)
    return (
      <ClaimTicket
        eventName={t.event.name}
        sessionLabel={label}
        issuerName={t.issuer.name}
        issuerHref={`/i/${t.s.issuer}`}
        holder={me}
        issuedAt={Number(credential.issuedAt)}
        revoked={credential.revoked}
        writeHref={`/e/${t.s.event}/s/${parsed.session}/write`}
        profileHref={`/u/${me}`}
        claim={
          result && {
            signature: result.signature,
            afterS: result.afterS,
            toppedUp: result.toppedUp,
          }
        }
      />
    );

  return (
    <div className="focus">
      <div className="claim-hero">
        <span className="lbl">Claim</span>
        <h2>{t ? t.event.name : target.isLoading ? "Loading…" : "Session"}</h2>
        {t && (
          <p className="sub">
            {label} · participation credential from {t.issuer.name}
          </p>
        )}
        {target.data === null && (
          <p className="bad small">No session at this address on devnet.</p>
        )}
      </div>
      <ol className="steps">
        <li className={me ? "done" : ""}>
          Switch your wallet to <b>Devnet</b> (Phantom: Settings → Developer
          Settings → Testnet Mode).
        </li>
        <li className={me ? "done" : ""}>Connect your wallet.</li>
        <li className={has ? "done" : ""}>
          Claim. The issuer&apos;s claim key signs and pays the deposit. If your
          wallet is nearly empty, you also get 0.01 devnet SOL once, for your
          review.
        </li>
      </ol>
      {action}
      {error && !expired && (
        <div className="notice bad" role="alert">
          {error}
        </div>
      )}
      {t && (
        <p className="muted small">
          {t.s.issuedCount} of {t.s.maxParticipants} claimed · window{" "}
          {formatTime(Number(t.s.claimStart))} –{" "}
          {formatTime(Number(t.s.claimEnd))} · page opened {openedS}s ago
        </p>
      )}
    </div>
  );
}
