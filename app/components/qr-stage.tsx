// The QR screen for the projector (docs/design/qr-stage.dc.html). Presentation only: the page owns
// the code, the reads, full screen and the wake lock. Cyan here stands on accounts read from the
// RPC in the browser: the "Just claimed" list and the open window. The counter and "+1" come from
// the server's response, so they stay neutral.
import type { ReactNode, Ref } from "react";
import Link from "next/link";
import { ringOffset, shortClaimUrl } from "../lib/qr-view";
import { short } from "../lib/view";
import { Icon } from "./ui";
import { QrSvg } from "./qr-svg";

export type QrStageProps = {
  stageRef?: Ref<HTMLDivElement>;
  eventName?: string;
  sessionLine?: string;
  url: string;
  /** Seconds until the next code. */
  secs: number;
  issued: number;
  max: number;
  /** New claims since the last change, while the "+1" shows. */
  bump: number;
  window: { open: boolean; verified: boolean; text: string };
  /** Latest holders from the RPC; null while not read yet or if the read failed. */
  claims: { holder: string; age: string }[] | null;
  claimsFailed: boolean;
  notices?: ReactNode;
  full: boolean;
  copied: boolean;
  onFull: () => void;
  onCopy: () => void;
  exitHref: string;
};

const STEPS = [
  "Open your phone camera",
  "Scan the code",
  "Tap “Open in Phantom”",
];

export function QrStage({ stageRef, ...p }: QrStageProps) {
  const warn = p.secs <= 5;
  const pct = p.max > 0 ? Math.min(100, (p.issued / p.max) * 100) : 0;
  return (
    <div className="qr-stage" ref={stageRef}>
      <header className="qs-head">
        <div className="qs-title">
          <svg width="30" height="30" viewBox="0 0 32 32" role="img" aria-label="Proofly">
            <rect x="2" y="2" width="28" height="28" rx="8" fill="none" stroke="#9A7CFF" strokeWidth="1.8" />
            <path d="M11 23V9h6.2a4.4 4.4 0 0 1 0 8.8H11" fill="none" stroke="#F3F2F8" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
            <circle cx="22.5" cy="22.5" r="2.6" fill="#43E5D2" />
          </svg>
          <span className="qs-divider" aria-hidden="true" />
          <div className="qs-names">
            <span className="qs-event">{p.eventName ?? "Scan to claim"}</span>
            {p.sessionLine && <span className="qs-session">{p.sessionLine}</span>}
          </div>
        </div>
        <div className="qs-actions">
          <button type="button" className="btn small" onClick={p.onCopy}>
            {p.copied ? "Copied" : "Copy URL"}
          </button>
          <button type="button" className="btn small" onClick={p.onFull}>
            {p.full ? "Exit full screen" : "Full screen"}
          </button>
          {!p.full && (
            <Link href={p.exitHref} className="qs-exit">
              Exit
            </Link>
          )}
        </div>
      </header>

      <div className="qs-main">
        <div className="qs-code">
          <div className={`qs-frame${warn ? " warn" : ""}`}>
            {/* The frame is square, so the ring scales with it: pathLength needs a scaled stroke, and
                non-scaling-stroke would measure the dashes in screen pixels instead. */}
            <svg aria-hidden="true" width="100%" height="100%" viewBox="0 0 100 100">
              <rect className="qs-ring-bg" x="0.4" y="0.4" width="99.2" height="99.2" rx="4.5" fill="none" strokeWidth="0.6" />
              <rect
                className="qs-ring"
                x="0.4"
                y="0.4"
                width="99.2"
                height="99.2"
                rx="4.5"
                fill="none"
                strokeWidth="0.6"
                pathLength={100}
                strokeDasharray="100"
                strokeDashoffset={ringOffset(p.secs)}
              />
            </svg>
            <div className="qs-tile">
              <QrSvg text={p.url} label="QR code that opens the claim page for this session" />
            </div>
          </div>
          <div className="qs-under">
            <span className={`qs-secs${warn ? " warn" : ""}`}>New code in {p.secs} s</span>
            <span className="qs-url" title={p.url}>
              {shortClaimUrl(p.url)}
            </span>
          </div>
        </div>

        <div className="qs-side">
          <div className="qs-count">
            <span className="qs-label">Claimed</span>
            <div className="qs-number">
              <span className="qs-big" aria-live="polite">
                {p.issued}
              </span>
              <span className="qs-max">/ {p.max}</span>
              {p.bump > 0 && <span className="qs-bump">+{p.bump}</span>}
            </div>
          </div>
          <div className="qs-bar" aria-hidden="true">
            <div style={{ width: `${pct}%` }} />
          </div>
          <span className="qs-label qs-window">
            {p.window.open && (
              <span className={p.window.verified ? "qs-dot on" : "qs-dot"} aria-hidden="true">
                ●
              </span>
            )}{" "}
            {p.window.text}
          </span>
          {p.notices}

          <section className="qs-feed" aria-label="Latest claims">
            <span className="qs-feed-title">Just claimed</span>
            {p.claims?.map((c) => (
              <div key={c.holder} className="qs-claim">
                <span className="qs-holder">
                  <Icon name="ok" />
                  <span title={c.holder}>{short(c.holder)}</span>
                </span>
                <span className="qs-age">{c.age}</span>
              </div>
            ))}
            {p.claims && !p.claims.length && <p className="qs-empty">No claims yet.</p>}
            {!p.claims && (
              <p className="qs-empty">
                {p.claimsFailed ? "Could not read the claims from Solana just now." : "Reading from Solana…"}
              </p>
            )}
          </section>
        </div>
      </div>

      <footer className="qs-steps">
        {STEPS.map((s, i) => (
          <div key={s} className="qs-step">
            <span className="qs-step-num">{i + 1}</span>
            <span>{s}</span>
          </div>
        ))}
      </footer>
    </div>
  );
}
