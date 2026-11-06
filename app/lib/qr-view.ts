// What the QR screen shows, from accounts the browser read itself (docs/design/qr-stage.dc.html).
// Pure.

import { CredentialKind } from "../generated/reviews";
import type { CredentialAccount } from "./chain";
import { short } from "./view";

export type RecentClaim = { holder: string; issuedAt: number };

/** The latest participation claims of a session, newest first. Revoked ones are left out. */
export function latestClaims(
  credentials: readonly CredentialAccount[],
  count = 5
): RecentClaim[] {
  return credentials
    .filter((c) => c.kind === CredentialKind.Participation && !c.revoked)
    .map((c) => ({ holder: c.holder, issuedAt: Number(c.issuedAt) }))
    .sort((a, b) => b.issuedAt - a.issuedAt)
    .slice(0, count);
}

/** "just now", "12 s ago", "3 min ago", "2 h ago", "4 d ago". */
export function claimAge(issuedAt: number, nowS: number): string {
  const s = Math.max(0, nowS - issuedAt);
  if (s < 2) return "just now";
  if (s < 60) return `${s} s ago`;
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return `${Math.floor(s / 86400)} d ago`;
}

/** The ring around the code: how much of it is gone, 0–100, after `secs` of a 30 s code are left. */
export function ringOffset(secs: number): number {
  return 100 - (Math.min(30, Math.max(0, secs)) / 30) * 100;
}

/** Host and path of a claim URL, with the session cut short: "host/c/Cg9C…EM97.code". */
export function shortClaimUrl(url: string): string {
  try {
    const { host, pathname } = new URL(url);
    const m = /^\/c\/([^.]+)\.(.+)$/.exec(pathname);
    return m ? `${host}/c/${short(m[1])}.${m[2]}` : `${host}${pathname}`;
  } catch {
    return url;
  }
}
