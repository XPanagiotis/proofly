// The claim link token "<session>.<code>" (docs/spec.md, "Ο κωδικός του QR"). Shared by the server
// (qr-code.ts, claim.ts) and the browser (/c/[token]). Pure: no node:crypto, no secrets.

import { type Address, isAddress } from "@solana/kit";

/** A code is accepted in its 30-second interval and the next one, so never more than 60 s. */
export const CLAIM_CODE_MAX_AGE_MS = 60_000;

/** The server's 400 for an expired code; the claim page matches it to offer a new scan. */
export const CLAIM_CODE_EXPIRED = "This QR code has expired. Scan the current one.";

/**
 * The claim page's code is certainly expired: the server said so, or the page has been open longer
 * than any code lives (the code was made no earlier than the page was opened). Pure.
 */
export function claimCodeExpired(input: {
  openedAtMs: number;
  nowMs: number;
  serverError?: string;
}): boolean {
  return (
    input.serverError === CLAIM_CODE_EXPIRED ||
    input.nowMs - input.openedAtMs > CLAIM_CODE_MAX_AGE_MS
  );
}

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

export type ClaimLinkResult =
  | { ok: true; path: string }
  | { ok: false; error: string };

const CLAIM_LINK_ERROR =
  "Not a claim link. Paste the link under the QR (…/c/<session>.<code>) or scan the QR.";

/**
 * A pasted or scanned claim link → the path of our claim page, or an error. Accepts only:
 *   - the token "<session>.<code>";
 *   - an absolute URL on `origin` (this site) whose path is exactly /c/<session>.<code>.
 * The path is rebuilt from the parsed session and code, never copied from the input, so it can
 * only ever be /c/<valid token> on this site: no redirect to another site. Pure.
 */
export function claimPathFromInput(
  input: string,
  origin: string
): ClaimLinkResult {
  const text = input.trim();
  if (!text) return { ok: false, error: "Paste a claim link first." };
  const fromToken = (token: string): ClaimLinkResult => {
    const p = parseClaimToken(token);
    return p
      ? { ok: true, path: `/c/${claimToken(p.session, p.code)}` }
      : { ok: false, error: CLAIM_LINK_ERROR };
  };
  if (!text.includes("/") && !text.includes(":")) return fromToken(text);
  let url: URL;
  try {
    url = new URL(text); // absolute only: "//host/…" and "/c/…" throw
  } catch {
    return { ok: false, error: CLAIM_LINK_ERROR };
  }
  if (url.protocol !== "https:" && url.protocol !== "http:")
    return { ok: false, error: CLAIM_LINK_ERROR };
  if (url.origin !== new URL(origin).origin)
    return {
      ok: false,
      error: `This link is not from ${new URL(origin).host}. Only Proofly claim links open here.`,
    };
  const m = /^\/c\/([^/]+)$/.exec(url.pathname);
  if (!m) return { ok: false, error: CLAIM_LINK_ERROR };
  let token: string;
  try {
    token = decodeURIComponent(m[1]);
  } catch {
    return { ok: false, error: CLAIM_LINK_ERROR };
  }
  return fromToken(token);
}
