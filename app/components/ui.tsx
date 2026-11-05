// Small presentational pieces shared by the screens (look from docs/prototype.html).
import Link from "next/link";
import { getExplorerUrl } from "../lib/explorer";
import { hueOf, short } from "../lib/view";

const ICON_PATHS = {
  ok: "M5 12.5l4.5 4.5L19 7.5",
  bad: "M6.5 6.5l11 11M17.5 6.5l-11 11",
  warn: "M12 4L2.8 20h18.4L12 4zM12 10v4.5M12 17.6v.1",
  na: "M7 12h10",
} as const;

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

/**
 * Event cover: photo 1 of the event when it has one (Explore), else a flat colour from the address.
 * Decorative: the event name is next to it.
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
    <div
      className={`cover gen${small ? " sm" : ""}`}
      style={{ ["--h" as string]: hueOf(seed) }}
      aria-hidden="true"
    />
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

export function Loading({ what }: { what: string }) {
  return <p className="empty">Loading {what}…</p>;
}

export function LoadError({ error }: { error: unknown }) {
  return (
    <div className="notice bad" role="alert">
      {error instanceof Error ? error.message : "Something went wrong."}
    </div>
  );
}
