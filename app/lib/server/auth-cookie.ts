// The 8-hour sign-in cookie `proofly_auth` (docs/spec.md, "Η σύνδεση του εκδότη"):
//   <wallet>.<expiry in unix seconds>.<base64url(HMAC-SHA256(AUTH_SECRET, "<wallet>.<expiry>"))>
// Stateless: the server recomputes the HMAC, as with the QR code. No `server-only` (pure, tested).

import { createHmac, timingSafeEqual } from "node:crypto";
import { type Address, isAddress } from "@solana/kit";

export const AUTH_COOKIE = "proofly_auth";
export const AUTH_COOKIE_MAX_AGE = 8 * 60 * 60; // seconds

function mac(secret: string, payload: string): string {
  return createHmac("sha256", secret).update(payload).digest("base64url");
}

export function signAuthCookie(
  secret: string,
  wallet: Address,
  nowMs = Date.now()
): string {
  const expiry = Math.floor(nowMs / 1000) + AUTH_COOKIE_MAX_AGE;
  const payload = `${wallet}.${expiry}`;
  return `${payload}.${mac(secret, payload)}`;
}

/** The wallet and expiry (ISO) of a valid, unexpired cookie, or null. */
export function readAuthCookie(
  secret: string,
  value: string | undefined,
  nowMs = Date.now()
): { wallet: Address; expiresAt: string } | null {
  if (!value) return null;
  const parts = value.split(".");
  if (parts.length !== 3) return null;
  const [wallet, expiryStr, tag] = parts;
  if (!isAddress(wallet) || !/^\d{1,12}$/.test(expiryStr)) return null;
  const expected = Buffer.from(mac(secret, `${wallet}.${expiryStr}`));
  const given = Buffer.from(tag);
  if (given.length !== expected.length || !timingSafeEqual(given, expected))
    return null;
  const expiryMs = Number(expiryStr) * 1000;
  if (expiryMs <= nowMs) return null;
  return { wallet, expiresAt: new Date(expiryMs).toISOString() };
}

/** The wallet in a valid, unexpired cookie, or null. */
export function verifyAuthCookie(
  secret: string,
  value: string | undefined,
  nowMs = Date.now()
): Address | null {
  return readAuthCookie(secret, value, nowMs)?.wallet ?? null;
}

/** Attributes for the Set-Cookie header. `Secure` is off only on http://localhost. */
export function authCookieOptions(secure: boolean) {
  return {
    httpOnly: true,
    secure,
    sameSite: "lax" as const,
    path: "/",
    maxAge: AUTH_COOKIE_MAX_AGE,
  };
}
