// Moderator sign-in for /admin (docs/spec.md, DELETE /api/admin/content/:id, "Admin token").
// No `server-only` (pure, tested).
//
// The token is typed into a password field on /admin and sent once, in the JSON body of
// POST /api/admin/session: never in a URL, never in a NEXT_PUBLIC_ variable, never logged.
// It is compared in constant time: SHA-256 of both sides, then timingSafeEqual, so not even the
// length of ADMIN_TOKEN leaks.
//
// The answer is the 1-hour cookie `proofly_admin`:
//   <expiry in unix seconds>.<base64url(HMAC-SHA256(ADMIN_TOKEN, "admin.<expiry>"))>
// HttpOnly (no script reads it), SameSite=Strict, Path=/api/admin. The HMAC key is the token
// itself, so changing ADMIN_TOKEN invalidates every cookie at once.
// Every admin request also needs an Origin equal to its own host (CSRF).

import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { HttpError } from "./http";

export const ADMIN_COOKIE = "proofly_admin";
export const ADMIN_COOKIE_MAX_AGE = 60 * 60; // seconds
export const ADMIN_TOKEN_MIN_LENGTH = 32;

/** The configured token, or 503 if it is missing or too short (fail closed). */
export function adminTokenFrom(value: string | undefined): string {
  if (!value || value.length < ADMIN_TOKEN_MIN_LENGTH)
    throw new HttpError(503, "Moderation is not configured on this server");
  return value;
}

const sha = (s: string) => createHash("sha256").update(s, "utf8").digest();

/** Constant-time comparison of the typed token with the configured one. */
export function tokenMatches(token: string, given: string): boolean {
  return timingSafeEqual(sha(given), sha(token));
}

function mac(token: string, expiry: string): string {
  return createHmac("sha256", token)
    .update(`admin.${expiry}`)
    .digest("base64url");
}

export function signAdminCookie(token: string, nowMs = Date.now()): string {
  const expiry = String(Math.floor(nowMs / 1000) + ADMIN_COOKIE_MAX_AGE);
  return `${expiry}.${mac(token, expiry)}`;
}

/** The expiry (ISO) of a valid, unexpired cookie, or null. */
export function readAdminCookie(
  token: string,
  value: string | undefined,
  nowMs = Date.now()
): { expiresAt: string } | null {
  if (!value) return null;
  const parts = value.split(".");
  if (parts.length !== 2) return null;
  const [expiry, tag] = parts;
  if (!/^\d{1,12}$/.test(expiry)) return null;
  const expected = Buffer.from(mac(token, expiry));
  const given = Buffer.from(tag);
  if (given.length !== expected.length || !timingSafeEqual(given, expected))
    return null;
  const expiryMs = Number(expiry) * 1000;
  if (expiryMs <= nowMs) return null;
  return { expiresAt: new Date(expiryMs).toISOString() };
}

/** Attributes for the Set-Cookie header. `Secure` is off only on http://localhost. */
export function adminCookieOptions(secure: boolean) {
  return {
    httpOnly: true,
    secure,
    sameSite: "strict" as const,
    path: "/api/admin",
    maxAge: ADMIN_COOKIE_MAX_AGE,
  };
}

/** 403 unless the request carries an Origin equal to its own scheme + host. */
export function requireSameOrigin(request: {
  headers: Headers;
  url: string;
}): void {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  const scheme = new URL(request.url).protocol;
  if (!origin || !host || origin !== `${scheme}//${host}`)
    throw new HttpError(403, "Cross-origin request refused");
}

/** For the admin routes: same origin and a valid cookie, else 403 / 401. */
export function requireAdmin(
  token: string,
  request: {
    headers: Headers;
    url: string;
    cookies: { get(name: string): { value: string } | undefined };
  },
  nowMs = Date.now()
): void {
  requireSameOrigin(request);
  if (!readAdminCookie(token, request.cookies.get(ADMIN_COOKIE)?.value, nowMs))
    throw new HttpError(401, "Sign in as moderator first");
}
