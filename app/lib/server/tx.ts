// Sending transactions from the server (claims). No `server-only` (the RPC and signer are passed in).
//
// - One transaction at a time per instance (queue), because Helius' free devnet plan allows one
//   sendTransaction per second. Instances do not share the queue; 429s are retried with backoff.
// - Confirmation by polling getSignatureStatuses with a time limit, no WebSocket inside a Vercel
//   function. At the limit the signature is returned as "pending".
// - Transaction version 0 (CLAUDE.md: no transaction v1).

import {
  type Instruction,
  type KeyPairSigner,
  SOLANA_ERROR__INSTRUCTION_ERROR__CUSTOM,
  SOLANA_ERROR__RPC__TRANSPORT_HTTP_ERROR,
  type Signature,
  appendTransactionMessageInstructions,
  createTransactionMessage,
  getBase64EncodedWireTransaction,
  getSignatureFromTransaction,
  isSolanaError,
  pipe,
  setTransactionMessageFeePayerSigner,
  setTransactionMessageLifetimeUsingBlockhash,
  signTransactionMessageWithSigners,
} from "@solana/kit";
import {
  REVIEWS_ERROR__CLAIM_WINDOW_CLOSED,
  REVIEWS_ERROR__SESSION_FULL,
  REVIEWS_ERROR__SESSION_ISSUER_MISMATCH,
  REVIEWS_ERROR__UNAUTHORIZED_ISSUER,
} from "../../generated/reviews";
import { HttpError } from "./http";
import type { ServerRpc } from "./rpc";

export const CONFIRM_TIMEOUT_MS = 20_000;
const POLL_MS = 800;

/** Runs tasks one after another. A failed task does not block the next. */
export function createQueue() {
  let tail: Promise<unknown> = Promise.resolve();
  return function enqueue<T>(task: () => Promise<T>): Promise<T> {
    const run = tail.then(task, task);
    tail = run.catch(() => undefined);
    return run;
  };
}

function is429(e: unknown): boolean {
  return (
    isSolanaError(e, SOLANA_ERROR__RPC__TRANSPORT_HTTP_ERROR) &&
    e.context.statusCode === 429
  );
}

/** Retries `fn` on HTTP 429 with 0.5 s, 1 s, 2 s backoff. Other errors pass through. */
export async function retry429<T>(
  fn: () => Promise<T>,
  sleep = defaultSleep
): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await fn();
    } catch (e) {
      if (!is429(e) || attempt >= 3) throw e;
      await sleep(500 * 2 ** attempt);
    }
  }
}

const defaultSleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Custom program error codes a claim can hit, as the client should read them. */
const CLAIM_ERRORS: Record<number, string> = {
  0: "This wallet already has a credential for this session", // system program: already in use
  [REVIEWS_ERROR__UNAUTHORIZED_ISSUER]:
    "QR claims are turned off for this issuer",
  [REVIEWS_ERROR__SESSION_ISSUER_MISMATCH]:
    "Session does not belong to this issuer",
  [REVIEWS_ERROR__CLAIM_WINDOW_CLOSED]:
    "The claim window of this session is closed",
  [REVIEWS_ERROR__SESSION_FULL]: "This session is full",
};

/** Custom error code from a preflight SolanaError chain or a transaction status `err`, if any. */
export function customErrorCode(e: unknown): number | null {
  for (let cur: unknown = e, depth = 0; cur && depth < 5; depth++) {
    if (isSolanaError(cur, SOLANA_ERROR__INSTRUCTION_ERROR__CUSTOM))
      return cur.context.code;
    // status err shape: { InstructionError: [index, { Custom: code }] }
    const ie = (
      cur as { InstructionError?: [number, { Custom?: number | bigint }] }
    ).InstructionError;
    if (ie && ie[1] && ie[1].Custom !== undefined) return Number(ie[1].Custom);
    cur = (cur as { cause?: unknown }).cause;
  }
  return null;
}

/** A program rejection → 409 with a readable reason; anything else is rethrown. */
export function toClaimHttpError(e: unknown): never {
  const code = customErrorCode(e);
  if (code !== null && CLAIM_ERRORS[code] !== undefined)
    throw new HttpError(409, CLAIM_ERRORS[code]);
  throw e;
}

/** Signs, sends (with preflight) and polls until confirmed or the time limit. */
export async function sendAndPoll(
  rpc: ServerRpc,
  payer: KeyPairSigner,
  instructions: Instruction[],
  timeoutMs = CONFIRM_TIMEOUT_MS
): Promise<{ signature: Signature; status: "confirmed" | "pending" }> {
  const { value: blockhash } = await retry429(() =>
    rpc.getLatestBlockhash({ commitment: "confirmed" }).send()
  );
  const message = pipe(
    createTransactionMessage({ version: 0 }),
    (m) => setTransactionMessageFeePayerSigner(payer, m),
    (m) => setTransactionMessageLifetimeUsingBlockhash(blockhash, m),
    (m) => appendTransactionMessageInstructions(instructions, m)
  );
  const tx = await signTransactionMessageWithSigners(message);
  const signature = getSignatureFromTransaction(tx);
  try {
    await retry429(() =>
      rpc
        .sendTransaction(getBase64EncodedWireTransaction(tx), {
          encoding: "base64",
          preflightCommitment: "confirmed",
        })
        .send()
    );
  } catch (e) {
    toClaimHttpError(e);
  }

  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    await defaultSleep(POLL_MS);
    const { value } = await retry429(() =>
      rpc.getSignatureStatuses([signature]).send()
    );
    const s = value[0];
    if (s?.err) toClaimHttpError(s.err);
    if (
      s &&
      (s.confirmationStatus === "confirmed" ||
        s.confirmationStatus === "finalized")
    )
      return { signature, status: "confirmed" };
  }
  return { signature, status: "pending" };
}
