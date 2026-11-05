// When the wallet's send() throws, the transaction may still land: an error after sending (a
// timeout or a dropped websocket while confirming) says nothing about the chain. Until the
// blockhash of that transaction expires, the create_event / create_session / write_review can
// still be included. So a queued description or review text is NOT dropped on a send error: it
// stays marked "unconfirmed" and is dropped only once its account does not exist AND the
// transaction can no longer land:
//   - past its lastValidBlockHeight, when the error carries it (kit's failed plan result keeps the
//     message with its blockhash lifetime);
//   - otherwise 3 minutes after the error (a blockhash lives about 150 blocks, 60–90 s).
// If the account appears, the entry is sent to the server as usual. Pure.

/** How long to wait when the transaction's lastValidBlockHeight is unknown. */
export const UNCONFIRMED_WAIT_MS = 3 * 60 * 1000;

export type Unconfirmed = {
  /** ms, when send() threw */
  since: number;
  /** decimal string of a bigint (localStorage is JSON), when known */
  lastValidBlockHeight?: string;
};

function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null;
}

/**
 * The lastValidBlockHeight of the transaction a send() error refers to, if the error carries it:
 * SolanaError FAILED_TO_EXECUTE_TRANSACTION_PLAN → context.transactionPlanResult → (nested plans)
 * → context.message.lifetimeConstraint.lastValidBlockHeight. Also follows `cause`. The highest
 * found, or null.
 */
export function lastValidBlockHeightOf(err: unknown): bigint | null {
  let best: bigint | null = null;
  const seen = new Set<unknown>();
  const visit = (v: unknown, depth: number) => {
    if (!isObj(v) || seen.has(v) || depth > 12) return;
    seen.add(v);
    const lc = isObj(v.message) ? v.message.lifetimeConstraint : undefined;
    if (isObj(lc) && typeof lc.lastValidBlockHeight === "bigint")
      if (best === null || lc.lastValidBlockHeight > best)
        best = lc.lastValidBlockHeight;
    if (isObj(v.context)) {
      visit(v.context, depth + 1);
      visit(v.context.transactionPlanResult, depth + 1);
    }
    if (Array.isArray(v.plans)) v.plans.forEach((p) => visit(p, depth + 1));
    visit(v.cause, depth + 1);
  };
  visit(err, 0);
  return best;
}

/**
 * The wallet refused to sign (the user pressed Cancel): nothing was signed, so nothing can land and
 * the queued entry can go at once. Wallet Standard / Phantom: code 4001 or "User rejected …".
 * Looks through `cause` and kit's failed plan result (its `error`).
 */
export function isWalletRejection(err: unknown): boolean {
  const seen = new Set<unknown>();
  const visit = (v: unknown, depth: number): boolean => {
    if (!isObj(v) || seen.has(v) || depth > 12) return false;
    seen.add(v);
    if (v.code === 4001) return true;
    if (typeof v.message === "string" && /user rejected/i.test(v.message))
      return true;
    const ctx = isObj(v.context) ? v.context : undefined;
    const plans = Array.isArray(v.plans) ? v.plans : [];
    return (
      visit(v.cause, depth + 1) ||
      visit(v.error, depth + 1) ||
      (ctx ? visit(ctx.transactionPlanResult, depth + 1) : false) ||
      plans.some((p) => visit(p, depth + 1))
    );
  };
  return visit(err, 0);
}

export function unconfirmedFrom(err: unknown, now: number): Unconfirmed {
  const h = lastValidBlockHeightOf(err);
  return h === null ? { since: now } : { since: now, lastValidBlockHeight: h.toString() };
}

/**
 * What to do with an unconfirmed entry now:
 *   - "send": the account exists, so the transaction landed; send the content as usual;
 *   - "drop": no account, and the transaction can no longer land;
 *   - "wait": anything else (account read failed, block height unknown, still in time).
 */
export function unconfirmedAction(a: {
  u: Unconfirmed;
  /** null: the read failed */
  exists: boolean | null;
  now: number;
  /** current block height (confirmed), null if unknown or the read failed */
  blockHeight: bigint | null;
}): "send" | "drop" | "wait" {
  if (a.exists === true) return "send";
  if (a.exists === null) return "wait";
  if (a.u.lastValidBlockHeight !== undefined) {
    let last: bigint;
    try {
      last = BigInt(a.u.lastValidBlockHeight);
    } catch {
      return a.now - a.u.since > UNCONFIRMED_WAIT_MS ? "drop" : "wait";
    }
    return a.blockHeight !== null && a.blockHeight > last ? "drop" : "wait";
  }
  return a.now - a.u.since > UNCONFIRMED_WAIT_MS ? "drop" : "wait";
}

/** A stored `unconfirmed` field, checked after JSON.parse. */
export function isUnconfirmed(v: unknown): v is Unconfirmed | undefined {
  return (
    v === undefined ||
    (isObj(v) &&
      typeof v.since === "number" &&
      (v.lastValidBlockHeight === undefined ||
        (typeof v.lastValidBlockHeight === "string" &&
          /^\d+$/.test(v.lastValidBlockHeight))))
  );
}
