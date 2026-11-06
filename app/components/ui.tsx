// Small presentational pieces shared by the screens (look from docs/prototype.html).
import { useId } from "react";
import Link from "next/link";
import { getExplorerUrl } from "../lib/explorer";
import { hueOf, short } from "../lib/view";

const ICON_PATHS = {
  ok: "M5 12.5l4.5 4.5L19 7.5",
  bad: "M6.5 6.5l11 11M17.5 6.5l-11 11",
  warn: "M12 4L2.8 20h18.4L12 4zM12 10v4.5M12 17.6v.1",
  na: "M7 12h10",
  sun: "M12 8a4 4 0 1 0 0 8a4 4 0 0 0 0-8zM12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4",
  moon: "M20.5 13.5A8.5 8.5 0 1 1 10.5 3.5a6.8 6.8 0 0 0 10 10z",
} as const;

/** The Proofly mark (docs/brand.md, Logo): its colors are tokens, so it follows the theme. */
export function Mark({ label }: { label?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })}
    >
      <rect
        className="mark-frame"
        x="2"
        y="2"
        width="28"
        height="28"
        rx="8"
        fill="none"
        strokeWidth="1.8"
      />
      <path
        className="mark-p"
        d="M11 23V9h6.2a4.4 4.4 0 0 1 0 8.8H11"
        fill="none"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle className="mark-dot" cx="22.5" cy="22.5" r="2.6" />
    </svg>
  );
}

/** Inline stroke icon (docs/brand.md: 2–2.4px stroke, round caps, no emoji). */
export function Icon({ name }: { name: keyof typeof ICON_PATHS }) {
  return (
    <svg
      className="icon"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={ICON_PATHS[name]} />
    </svg>
  );
}

export function Stars({ value }: { value: number }) {
  const n = Math.round(value);
  return (
    <span
      className="stars"
      role="img"
      aria-label={`${Math.round(value * 10) / 10} of 5`}
    >
      {"★".repeat(n)}
      <span className="off">{"★".repeat(5 - n)}</span>
    </span>
  );
}

/** The drawing of an event without a photo: decorative, in line colors, nothing cyan. */
function CoverPattern({ seed }: { seed: string }) {
  const id = `cover${useId().replace(/\W/g, "")}`;
  const svg = {
    width: "100%",
    height: "100%",
    viewBox: "0 0 320 180",
    preserveAspectRatio: "xMidYMid slice",
    "aria-hidden": true,
  };
  if (hueOf(seed) % 2 === 0)
    return (
      <svg {...svg}>
        <defs>
          <pattern id={id} width="16" height="16" patternUnits="userSpaceOnUse">
            <circle className="cp-dot" cx="2" cy="2" r="1.2" />
          </pattern>
        </defs>
        <rect width="320" height="180" fill={`url(#${id})`} />
        <rect
          className="cp-accent"
          x="132"
          y="62"
          width="56"
          height="56"
          rx="15"
          fill="none"
          strokeWidth="2"
        />
        <path
          className="cp-line"
          d="M152 103V77h11.5a8.2 8.2 0 0 1 0 16.4H152"
          fill="none"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle className="cp-fill" cx="174" cy="104" r="4.5" />
      </svg>
    );
  return (
    <svg {...svg}>
      <defs>
        <pattern id={id} width="20" height="20" patternUnits="userSpaceOnUse">
          <path className="cp-grid" d="M20 0H0V20" fill="none" strokeWidth="1" />
        </pattern>
      </defs>
      <rect width="320" height="180" fill={`url(#${id})`} />
      <circle className="cp-accent" cx="96" cy="90" r="9" fill="none" strokeWidth="2" />
      <circle className="cp-accent" cx="160" cy="90" r="9" fill="none" strokeWidth="2" />
      <circle className="cp-line" cx="224" cy="90" r="9" fill="none" strokeWidth="2" />
      <path className="cp-line" d="M105 90h46M169 90h46" strokeWidth="2" />
    </svg>
  );
}

/**
 * Event cover: photo 1 of the event when it has one (Explore), else an SVG pattern chosen by the
 * address. Decorative: the event name is next to it.
 */
export function Cover({
  seed,
  small,
  src,
}: {
  seed: string;
  small?: boolean;
  src?: string;
}) {
  if (src)
    return (
      <div className={`cover photo${small ? " sm" : ""}`} aria-hidden="true">
        {/* eslint-disable-next-line @next/next/no-img-element -- the exact bytes from Storage */}
        <img src={src} alt="" loading="lazy" decoding="async" />
      </div>
    );
  return (
    <div className={`cover gen${small ? " sm" : ""}`} aria-hidden="true">
      <CoverPattern seed={seed} />
    </div>
  );
}

export type Stat = { label: string; value: string; suffix?: string };

/** Row of stat tiles in the hero (docs/brand.md). Shown on desktop only, see globals.css. */
export function StatTiles({ stats }: { stats: Stat[] }) {
  return (
    <dl className="stats">
      {stats.map((s) => (
        <div className="stat" key={s.label}>
          <dt>{s.label}</dt>
          <dd>
            {s.value}
            {s.suffix && <small> {s.suffix}</small>}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export function Kind({ kind }: { kind: string }) {
  return <span className="kind">{kind}</span>;
}

export function Back({ href, label }: { href: string; label: string }) {
  return (
    <Link href={href} className="back">
      ← {label}
    </Link>
  );
}

/** Wallet address, linked to its profile. */
export function AddrLink({ address }: { address: string }) {
  return (
    <Link href={`/u/${address}`} className="addr" title={address}>
      {short(address)}
    </Link>
  );
}

export function ExplorerLink({
  path,
  children,
  className,
}: {
  path: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <a
      href={getExplorerUrl(path)}
      target="_blank"
      rel="noopener noreferrer"
      className={className ?? "linkish"}
    >
      {children}
    </a>
  );
}

/**
 * A skeleton of what is coming, not an empty page. The shapes are only outlines: never a value,
 * never cyan. `page`: hero and two columns · `cards`: event cards · `list`: rows · default: lines.
 */
export function Loading({
  what,
  shape = "lines",
}: {
  what: string;
  shape?: "lines" | "list" | "cards" | "page";
}) {
  const list = (
    <div className="skel-list">
      <div className="skel-card">
        <span className="skel-bar w40" />
        <span className="skel-bar" />
        <span className="skel-bar w70" />
      </div>
      <div className="skel-card">
        <span className="skel-bar w40" />
        <span className="skel-bar w70" />
      </div>
    </div>
  );
  return (
    <div className="skel" role="status">
      <span className="sr-only">Loading {what}…</span>
      {shape === "lines" && (
        <div className="skel-lines" aria-hidden="true">
          <span className="skel-bar w70" />
          <span className="skel-bar w40" />
        </div>
      )}
      {shape === "list" && <div aria-hidden="true">{list}</div>}
      {shape === "cards" && (
        <div className="ev-grid" aria-hidden="true">
          {[0, 1, 2].map((i) => (
            <div key={i} className="ev-card">
              <div className="skel-cover" />
              <div className="ev-body">
                <span className="skel-bar w40" />
                <span className="skel-bar w70" />
                <span className="skel-bar w40" />
              </div>
            </div>
          ))}
        </div>
      )}
      {shape === "page" && (
        <div className="skel-page" aria-hidden="true">
          <div className="skel-lines">
            <span className="skel-bar w20" />
            <span className="skel-bar skel-title w70" />
            <span className="skel-bar w40" />
          </div>
          <div className="skel-tiles">
            {[0, 1, 2].map((i) => (
              <div key={i} className="skel-card">
                <span className="skel-bar w40" />
                <span className="skel-bar skel-title w40" />
              </div>
            ))}
          </div>
          <div className="skel-split">
            <div className="skel-card">
              <span className="skel-bar w70" />
              <span className="skel-bar w40" />
            </div>
            {list}
          </div>
        </div>
      )}
    </div>
  );
}

export function LoadError({ error }: { error: unknown }) {
  return (
    <div className="notice bad" role="alert">
      {error instanceof Error ? error.message : "Something went wrong."}
    </div>
  );
}
