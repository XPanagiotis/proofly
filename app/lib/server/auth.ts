// Logic of /api/auth (docs/spec.md, "Η σύνδεση του εκδότη"). Pure: the nonce store is injected,
// so tests run without a database. Route: app/api/auth/route.ts.

import type { Address } from "@solana/kit";
import { SIWS_TTL_MS, newNonce, verifySiws } from "../siws";
import { HttpError } from "./http";

export type NonceStore = {
  /** Saves a new nonce that expires at `expiresAt`. */
  insert(nonce: string, expiresAt: Date): Promise<void>;
  /** Marks the nonce used if it is unused and unexpired. True only if this call consumed it. */
  consume(nonce: string, now: Date): Promise<boolean>;
};

export async function issueNonce(
  store: NonceStore,
  now = Date.now()
): Promise<{ nonce: string; expiresAt: string }> {
  const nonce = newNonce();
  const expiresAt = new Date(now + SIWS_TTL_MS);
  await store.insert(nonce, expiresAt);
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
