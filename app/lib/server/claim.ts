// Logic of POST /api/claim (docs/spec.md, "Off-chain server" and flow Β). No `server-only`: every
// dependency is injected, so tests run without network. Route: app/api/claim/route.ts.
//
// The server enforces no rule of its own: window, cap and one-credential-per-wallet are checked
// again by the program. The prechecks here only avoid sending transactions that would fail.
// Order: QR code → wallet → session (fresh) → rate limits → record attempt → prechecks → send.

import { type Address, isAddress } from "@solana/kit";
import { HttpError } from "./http";
import { CLAIM_CODE_EXPIRED } from "../claim-token";
import { parseClaimToken, verifyCode } from "./qr-code";

export const RATE_WINDOW_MS = 10 * 60 * 1000;
/** Strict: one person, one wallet. A few retries are fine. */
export const WALLET_LIMIT = 5;
/** Loose: a whole room behind one Wi-Fi shares an IP, so at least max_participants. */
export const IP_SLACK = 20;
export const TOP_UP_BELOW_LAMPORTS = 5_000_000n; // 0.005 SOL
export const SIGNER_FLOOR_LAMPORTS = 500_000_000n; // 0.5 SOL

export type ClaimSession = {
  address: Address;
  issuer: Address;
  claimSigner: Address | null; // the issuer's on-chain claim_signer
  claimStart: number; // unix seconds
  claimEnd: number;
  maxParticipants: number;
  issuedCount: number;
};

export type ClaimStore = {
  countByWallet(wallet: Address, since: Date): Promise<number>;
  countByIpAndSession(
    ip: string,
    session: Address,
    since: Date
  ): Promise<number>;
  /** True if a row for this wallet has topped_up = true and a tx_signature. */
  hasToppedUp(wallet: Address): Promise<boolean>;
  insertAttempt(row: {
    session: Address;
    wallet: Address;
    ip: string;
  }): Promise<number>;
  /** Sets tx_signature (and topped_up, only when the transaction is confirmed). */
  recordTx(id: number, signature: string, toppedUp: boolean): Promise<void>;
};

export type ClaimDeps = {
  now: number; // ms
  qrSecret: string;
  serverSigner: Address;
  store: ClaimStore;
  loadSession(session: Address): Promise<ClaimSession>; // 404 if not a Session
  credentialExists(session: Address, holder: Address): Promise<boolean>;
  balance(addr: Address): Promise<bigint>;
  /** Sends issue_credential (+ top-up) through the queue; confirmed or still pending at the timeout. */
  send(input: {
    session: ClaimSession;
    holder: Address;
    topUp: boolean;
  }): Promise<{ signature: string; status: "confirmed" | "pending" }>;
};

export type ClaimResult = {
  signature: string;
  status: "confirmed" | "pending";
  session: Address;
  toppedUp: boolean;
};

export async function claim(
  input: { token: string; wallet: string; ip: string },
  d: ClaimDeps
): Promise<ClaimResult> {
  const parsed = parseClaimToken(input.token);
  if (!parsed) throw new HttpError(400, "Invalid QR link");
  if (!verifyCode(d.qrSecret, parsed.session, parsed.code, d.now))
    throw new HttpError(400, CLAIM_CODE_EXPIRED);
  if (!isAddress(input.wallet))
    throw new HttpError(400, "Invalid wallet address");
  const wallet = input.wallet;

  const session = await d.loadSession(parsed.session);

  const since = new Date(d.now - RATE_WINDOW_MS);
  if ((await d.store.countByWallet(wallet, since)) >= WALLET_LIMIT)
    throw new HttpError(
      429,
      "Too many claims from this wallet. Try again in a few minutes."
    );
  if (
    (await d.store.countByIpAndSession(input.ip, session.address, since)) >=
    session.maxParticipants + IP_SLACK
  )
    throw new HttpError(
      429,
      "Too many claims from this network. Try again in a few minutes."
    );

  const attempt = await d.store.insertAttempt({
    session: session.address,
    wallet,
    ip: input.ip,
  });

  const nowS = Math.floor(d.now / 1000);
  if (session.claimSigner !== d.serverSigner)
    throw new HttpError(409, "QR claims are turned off for this issuer");
  if (nowS < session.claimStart || nowS > session.claimEnd)
    throw new HttpError(409, "The claim window of this session is closed");
  if (session.issuedCount >= session.maxParticipants)
    throw new HttpError(409, "This session is full");
  if (await d.credentialExists(session.address, wallet))
    throw new HttpError(
      409,
      "This wallet already has a credential for this session"
    );
  if ((await d.balance(d.serverSigner)) < SIGNER_FLOOR_LAMPORTS) {
    console.error("claim signer balance below 0.5 SOL: claims stopped");
    throw new HttpError(
      503,
      "Claims are paused: the claim signer needs more devnet SOL"
    );
  }

  const topUp =
    (await d.balance(wallet)) < TOP_UP_BELOW_LAMPORTS &&
    !(await d.store.hasToppedUp(wallet));
  const { signature, status } = await d.send({
    session,
    holder: wallet,
    topUp,
  });
  const toppedUp = topUp && status === "confirmed";
  await d.store.recordTx(attempt, signature, toppedUp);
  return { signature, status, session: session.address, toppedUp };
}
