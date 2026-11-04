// The claim link token "<session>.<code>" (docs/spec.md, "Ο κωδικός του QR"). Shared by the server
// (qr-code.ts, claim.ts) and the browser (/c/[token]). Pure: no node:crypto, no secrets.

import { type Address, isAddress } from "@solana/kit";

export function claimToken(session: Address, code: string): string {
  return `${session}.${code}`;
}

/** `<session>.<code>` → parts, or null. base64url never contains ".". */
export function parseClaimToken(
  token: string
): { session: Address; code: string } | null {
  const dot = token.lastIndexOf(".");
  if (dot < 0) return null;
  const session = token.slice(0, dot);
  const code = token.slice(dot + 1);
  if (!isAddress(session) || !/^[A-Za-z0-9_-]{12}$/.test(code)) return null;
  return { session, code };
}
