// Small presentational pieces shared by the screens (look from docs/prototype.html).
import Link from "next/link";
import { getExplorerUrl } from "../lib/explorer";
import { hueOf, short } from "../lib/view";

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

export function Cover({ seed, small }: { seed: string; small?: boolean }) {
  return (
    <div
      className={`cover gen${small ? " sm" : ""}`}
      style={{ ["--h" as string]: hueOf(seed) }}
      aria-hidden="true"
    />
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
