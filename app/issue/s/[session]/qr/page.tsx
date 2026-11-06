"use client";
// The issuer's QR screen (docs/spec.md, flow Β; F29). The code changes every 30 s and each one is
// valid for 30–60 s; the server computes it (GET /api/sessions/:session/qr, authority only, QR
// claims on). Polled every 5 s and right at each change. Shows the claim URL as text and the
// on-chain counter issued_count / max_participants. Full screen and screen wake lock on request.
// "Just claimed" reads the session's credentials straight from the RPC: one getProgramAccounts per
// 10 s at most, from this browser, with no new route.

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import useSWR from "swr";
import { type Address, isAddress } from "@solana/kit";
import { readDecoded, sessionCredentials } from "../../../../lib/chain";
import { ApiError, api, useNow, useRpc } from "../../../../lib/client/api";
import { useIssuerAuth } from "../../../../lib/client/issuer-auth";
import { windowState } from "../../../../lib/issuer-forms";
import { claimAge, latestClaims } from "../../../../lib/qr-view";
import { formatTime, sessionLabel } from "../../../../lib/view";
import { useWallet } from "../../../../lib/wallet/context";
import { QrStage } from "../../../../components/qr-stage";
import { Back, Loading } from "../../../../components/ui";

/** How long "+1" stays next to the counter. */
const BUMP_MS = 1_600;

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

  const claims = useSWR(
    ["qr-claims", session],
    () => sessionCredentials(rpc, session),
    {
      refreshInterval: 10_000,
      dedupingInterval: 9_000,
      revalidateOnFocus: false,
      revalidateOnReconnect: false,
      shouldRetryOnError: false,
    }
  );

  // "+1" when the counter goes up (adjusted during render, the way React documents it).
  const issued = qr.data?.issued;
  const [count, setCount] = useState({ issued, bump: 0, until: 0 });
  if (count.issued !== issued)
    setCount(
      count.issued !== undefined && issued !== undefined && issued > count.issued
        ? { issued, bump: issued - count.issued, until: now + BUMP_MS }
        : { issued, bump: 0, until: 0 }
    );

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
  if (!qr.data) return <Loading what="the QR code" shape="page" />;

  const d = qr.data;
  const nowS = Math.floor(now / 1000);
  const isFull = d.issued >= d.max;
  const secs = Math.max(0, Math.ceil((Date.parse(d.refreshAt) - now) / 1000));

  // The window as read from the RPC when it has been; until then the server's copy, without cyan.
  const read = info.data?.s;
  const start = read ? Number(read.claimStart) : d.claimStart;
  const end = read ? Number(read.claimEnd) : d.claimEnd;
  const state = windowState({ claimStart: start, claimEnd: end }, nowS);

  return (
    <QrStage
      stageRef={box}
      eventName={info.data?.e.name}
      sessionLine={
        info.data
          ? sessionLabel(
              {
                sessionId: String(info.data.s.sessionId),
                place: info.data.s.place,
                startsAt: Number(info.data.s.startsAt),
              },
              info.data.e.recurring
            )
          : undefined
      }
      url={d.url}
      secs={secs}
      issued={d.issued}
      max={d.max}
      bump={now < count.until ? count.bump : 0}
      window={{
        open: state === "open",
        verified: !!read,
        text:
          state === "open"
            ? `Window open · closes ${formatTime(end)}`
            : state === "upcoming"
              ? `Window opens ${formatTime(start)}`
              : `Window closed ${formatTime(end)}`,
      }}
      claims={
        claims.data
          ? latestClaims(claims.data).map((c) => ({
              holder: c.holder,
              age: claimAge(c.issuedAt, nowS),
            }))
          : null
      }
      claimsFailed={!!claims.error}
      notices={
        <>
          {state === "upcoming" && (
            <div className="notice warn" role="status">
              Claims open at {formatTime(start)}. Until then the program rejects
              every claim.
            </div>
          )}
          {state === "closed" && (
            <div className="notice warn" role="status">
              The claim window closed at {formatTime(end)}. The program rejects
              every claim.
            </div>
          )}
          {isFull && (
            <div className="notice warn" role="status">
              This session is full ({d.max}). The program rejects more claims.
            </div>
          )}
        </>
      }
      full={full}
      copied={copied}
      onFull={toggleFull}
      onCopy={copy}
      exitHref="/issue"
    />
  );
}
