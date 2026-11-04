// The rotating QR code (docs/spec.md, "Ο κωδικός του QR"):
//   code = base64url(HMAC-SHA256(QR_SECRET, session bytes ‖ u64 LE interval)), first 12 characters
// interval = floor(unix seconds / 30). The server accepts the current and the previous interval,
// so a code is valid for 30 to 60 seconds. No database: the server recomputes and compares.
// The QR shows <origin>/c/<session>.<code>. No `server-only` (pure, tested).

import { createHmac, timingSafeEqual } from "node:crypto";
import { type Address, getAddressEncoder, isAddress } from "@solana/kit";

export const QR_INTERVAL_S = 30;
export const QR_CODE_LENGTH = 12;

export function intervalOf(nowMs: number): number {
  return Math.floor(nowMs / 1000 / QR_INTERVAL_S);
}

export function codeFor(
  secret: string,
  session: Address,
  interval: number
): string {
  const msg = new Uint8Array(40);
  msg.set(getAddressEncoder().encode(session), 0);
  new DataView(msg.buffer).setBigUint64(32, BigInt(interval), true);
  return createHmac("sha256", secret)
    .update(msg)
    .digest("base64url")
    .slice(0, QR_CODE_LENGTH);
}

/** True if `code` is the code of the current or the previous interval. Constant-time compare. */
export function verifyCode(
  secret: string,
  session: Address,
  code: string,
  nowMs: number
): boolean {
  if (code.length !== QR_CODE_LENGTH) return false;
  const given = Buffer.from(code);
  const n = intervalOf(nowMs);
  let ok = false;
  for (const i of [n, n - 1]) {
    const expected = Buffer.from(codeFor(secret, session, i));
    if (expected.length === given.length && timingSafeEqual(expected, given))
      ok = true;
  }
  return ok;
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

/** What the issuer's QR screen needs right now. */
export function currentQr(
  secret: string,
  origin: string,
  session: Address,
  nowMs: number
) {
  const n = intervalOf(nowMs);
  const token = claimToken(session, codeFor(secret, session, n));
  return {
    token,
    url: `${origin}/c/${token}`,
    refreshAt: new Date((n + 1) * QR_INTERVAL_S * 1000).toISOString(),
    expiresAt: new Date((n + 2) * QR_INTERVAL_S * 1000).toISOString(),
  };
}
