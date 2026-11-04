"use client";
// The issuer's QR screen (docs/spec.md, flow Β; F29). The code changes every 30 s and each one is
// valid for 30–60 s; the server computes it (GET /api/sessions/:session/qr, authority only, QR
// claims on). Polled every 5 s and right at each change. Shows the claim URL as text and the
// on-chain counter issued_count / max_participants. Full screen and screen wake lock on request.

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import useSWR from "swr";
import { type Address, isAddress } from "@solana/kit";
import { readDecoded } from "../../../../lib/chain";
import { ApiError, api, useNow, useRpc } from "../../../../lib/client/api";
import { useIssuerAuth } from "../../../../lib/client/issuer-auth";
import { windowState } from "../../../../lib/issuer-forms";
import { formatTime, sessionLabel } from "../../../../lib/view";
import { useWallet } from "../../../../lib/wallet/context";
import { QrSvg } from "../../../../components/qr-svg";
import { Back, Loading } from "../../../../components/ui";

type QrData = {
  token: string;
  url: string;
  refreshAt: string;
  expiresAt: string;
  issued: number;
  max: number;
  claimStart: number;
  claimEnd: number;
};

export default function QrScreen() {
  const { session } = useParams<{ session: string }>();
  const valid = isAddress(session);
  const { wallet } = useWallet();
  const auth = useIssuerAuth();

  if (!valid)
    return (
      <>
        <Back href="/issue" label="Dashboard" />
        <p className="empty">This is not a session address.</p>
      </>
    );
  if (!wallet || auth.loading || !auth.signedIn)
    return (
      <div className="focus">
        <Back href="/issue" label="Dashboard" />
        <div className="scr-head">
          <span className="lbl">QR screen</span>
          <h2>Sign in to show the QR</h2>
          <p className="sub">
            Only the issuer&apos;s authority can show this code.{" "}
            {wallet
              ? "One free message signature."
              : "Connect your wallet first (top right)."}
          </p>
        </div>
        {auth.error && (
          <div className="notice bad" role="alert">
            {auth.error}
          </div>
        )}
        {wallet && !auth.loading && (
          <button
            type="button"
            className="btn primary wide"
            disabled={auth.signing}
            onClick={auth.signIn}
          >
            {auth.signing ? "Waiting for the wallet…" : "Sign in with wallet"}
          </button>
        )}
      </div>
    );
  return (
    <Screen session={session as Address} onSignedOut={auth.markSignedOut} />
  );
}

function Screen({
  session,
  onSignedOut,
}: {
  session: Address;
  onSignedOut: () => void;
}) {
  const rpc = useRpc();
  const now = useNow(1_000);
  const box = useRef<HTMLDivElement>(null);
  const [full, setFull] = useState(false);
  const [copied, setCopied] = useState(false);

  const qr = useSWR<QrData>(`/api/sessions/${session}/qr`, api, {
    refreshInterval: 5_000,
    revalidateOnFocus: true,
    shouldRetryOnError: (e) => !(e instanceof ApiError && e.status < 500),
  });
  const info = useSWR(["qr-session", session], async () => {
    const s = await readDecoded(rpc, session, "session");
    const e = s ? await readDecoded(rpc, s.event, "event") : null;
    return s && e ? { s, e } : null;
  });

  // Fetch again right when the code changes (plus a little slack for clock skew).
  const refreshAt = qr.data ? Date.parse(qr.data.refreshAt) : null;
  const { mutate } = qr;
  useEffect(() => {
    if (!refreshAt) return;
    const t = setTimeout(
      () => void mutate(),
      Math.max(0, refreshAt - Date.now()) + 400
    );
    return () => clearTimeout(t);
  }, [refreshAt, mutate]);

  const unauthorized = qr.error instanceof ApiError && qr.error.status === 401;
  useEffect(() => {
    if (unauthorized) onSignedOut();
  }, [unauthorized, onSignedOut]);

  // Keep the screen on while the QR is shown (where the browser supports it).
  useEffect(() => {
    let lock: WakeLockSentinel | null = null;
    const acquire = async () => {
      try {
        if (document.visibilityState === "visible" && "wakeLock" in navigator)
          lock = await navigator.wakeLock.request("screen");
      } catch {
        /* not allowed or not supported: the screen may sleep */
      }
    };
    void acquire();
    document.addEventListener("visibilitychange", acquire);
    return () => {
      document.removeEventListener("visibilitychange", acquire);
      void lock?.release().catch(() => {});
    };
  }, []);

  useEffect(() => {
    const onChange = () => setFull(document.fullscreenElement === box.current);
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  async function toggleFull() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await box.current?.requestFullscreen();
    } catch {
      /* fullscreen refused: the page still works */
    }
  }

  async function copy() {
    if (!qr.data) return;
    try {
      await navigator.clipboard.writeText(qr.data.url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard refused */
    }
  }

  const title = info.data
    ? `${info.data.e.name}${
        info.data.e.recurring
          ? ` · ${sessionLabel(
              {
                sessionId: String(info.data.s.sessionId),
                place: info.data.s.place,
                startsAt: Number(info.data.s.startsAt),
              },
              true
            )}`
          : ""
      }`
    : null;

  if (qr.error && !qr.data)
    return (
      <div className="focus">
        <Back href="/issue" label="Dashboard" />
        <div className="notice bad" role="alert">
          {qr.error instanceof Error ? qr.error.message : "Could not load the QR."}
        </div>
        <Link className="btn" href="/issue">
          Back to the dashboard
        </Link>
      </div>
    );
  if (!qr.data) return <Loading what="the QR code" />;

  const d = qr.data;
  const nowS = Math.floor(now / 1000);
  const state = windowState(d, nowS);
  const isFull = d.issued >= d.max;
  const secs = Math.max(0, Math.ceil((Date.parse(d.refreshAt) - now) / 1000));

  return (
    <div className={`qr-screen${full ? " is-full" : ""}`} ref={box}>
      {!full && <Back href="/issue" label="Dashboard" />}
      <div className="qr-grid">
        <div className="qr-tile">
          <QrSvg text={d.url} label="QR code to claim a participation credential" />
        </div>
        <div className="qr-side">
          <div className="scr-head">
            <span className="lbl">Scan to claim · Proofly</span>
            {title && <h2>{title}</h2>}
            {info.data && !info.data.e.recurring && (
              <p className="sub">
                {info.data.s.place} · {formatTime(Number(info.data.s.startsAt))}
              </p>
            )}
          </div>
          <dl className="stats qr-stats">
            <div className="stat">
              <dt>Claimed</dt>
              <dd>
                {d.issued}
                <small> / {d.max}</small>
              </dd>
            </div>
            <div className="stat">
              <dt>New code in</dt>
              <dd>
                {secs}
                <small> s</small>
              </dd>
            </div>
            <div className="stat">
              <dt>Window</dt>
              <dd className={`wstate ${state}`}>{state}</dd>
            </div>
          </dl>
          {state === "upcoming" && (
            <div className="notice warn" role="status">
              Claims open at {formatTime(d.claimStart)}. Until then the program
              rejects every claim.
            </div>
          )}
          {state === "closed" && (
            <div className="notice warn" role="status">
              The claim window closed at {formatTime(d.claimEnd)}. The program
              rejects every claim.
            </div>
          )}
          {isFull && (
            <div className="notice warn" role="status">
              This session is full ({d.max}). The program rejects more claims.
            </div>
          )}
          <div className="field">
            <span className="flabel">Claim URL · valid 30–60 s</span>
            <code className="qr-url">{d.url}</code>
          </div>
          <div className="row">
            <button type="button" className="btn primary" onClick={toggleFull}>
              {full ? "Exit full screen" : "Full screen"}
            </button>
            <button type="button" className="btn" onClick={copy}>
              {copied ? "Copied" : "Copy URL"}
            </button>
          </div>
          <p className="small muted">
            Scan with the phone camera. Outside a wallet, the page offers
            “Open in Phantom”. A photo of this code stops working within a
            minute.
          </p>
        </div>
      </div>
    </div>
  );
}
