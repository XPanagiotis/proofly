// Logic of /api/auth (docs/spec.md, "Η σύνδεση του εκδότη"). Pure: the nonce store is injected,
// so tests run without a database. Route: app/api/auth/route.ts.

import type { Address } from "@solana/kit";
import { SIWS_TTL_MS, newNonce, verifySiws } from "../siws";
import { HttpError } from "./http";

/** Unexpired nonces one IP may hold at once (a nonce lives 5 minutes). Only issuers sign in, so a
 * room on one Wi-Fi stays far below it. */
export const NONCES_PER_IP = 20;

export type NonceStore = {
  /** Saves a new nonce that expires at `expiresAt`, requested from `ip`. */
  insert(nonce: string, expiresAt: Date, ip: string): Promise<void>;
  /** Deletes every nonce whose expires_at is at or before `now` (used or not). */
  deleteExpired(now: Date): Promise<void>;
  /** Nonces requested from `ip` that have not expired yet (used or not). */
  countActiveByIp(ip: string, now: Date): Promise<number>;
  /** Marks the nonce used if it is unused and unexpired. True only if this call consumed it. */
  consume(nonce: string, now: Date): Promise<boolean>;
};

/**
 * Deletes expired nonces, then refuses with 429 if `ip` already holds NONCES_PER_IP unexpired
 * nonces, then saves a new one. The limit only protects the table: it is not an on-chain rule.
 */
export async function issueNonce(
  store: NonceStore,
  ip: string,
  now = Date.now()
): Promise<{ nonce: string; expiresAt: string }> {
  const at = new Date(now);
  await store.deleteExpired(at);
  if ((await store.countActiveByIp(ip, at)) >= NONCES_PER_IP)
    throw new HttpError(429, "Too many sign-in attempts. Try again in a few minutes.");
  const nonce = newNonce();
  const expiresAt = new Date(now + SIWS_TTL_MS);
  await store.insert(nonce, expiresAt, ip);
  return { nonce, expiresAt: expiresAt.toISOString() };
}

/**
 * Checks message and signature first, then consumes the nonce, so a bad request never burns a
 * valid nonce. Returns the signed-in wallet or throws 401.
 */
export async function signIn(
  input: { message: string; signature: string; host: string },
  store: NonceStore,
  now = Date.now()
): Promise<Address> {
  const r = await verifySiws({
    message: input.message,
    signature: input.signature,
    expectedDomain: input.host,
    now,
  });
  if (!r.ok) throw new HttpError(401, `Sign-in rejected: ${r.reason}`);
  if (!(await store.consume(r.nonce, new Date(now))))
    throw new HttpError(
      401,
      "Sign-in rejected: nonce unknown, used or expired"
    );
  return r.address;
}
