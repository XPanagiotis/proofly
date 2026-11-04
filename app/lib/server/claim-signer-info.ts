// Logic of GET /api/claim-signer: the claim signer's public key and whether its balance is below
// the 0.5 SOL floor. Cached 10 seconds per instance, like /api/index, so a dashboard full of
// issuers costs at most one getBalance per instance every 10 s. Pure (balance injected), tested.

import type { Address } from "@solana/kit";
import { SIGNER_FLOOR_LAMPORTS } from "./claim";

export const CLAIM_SIGNER_TTL_MS = 10_000;

export type ClaimSignerInfo = { address: Address; low: boolean };

let cache: { at: number; data: Promise<ClaimSignerInfo> } | undefined;

/** At most 10 seconds old. Concurrent callers share one fetch; a failed fetch is not cached. */
export function getClaimSignerInfo(
  address: Address,
  balance: (a: Address) => Promise<bigint>,
  now = Date.now()
): Promise<ClaimSignerInfo> {
  if (cache && cache.at + CLAIM_SIGNER_TTL_MS > now) return cache.data;
  const entry = {
    at: now,
    data: balance(address).then((lamports) => ({
      address,
      low: lamports < SIGNER_FLOOR_LAMPORTS,
    })),
  };
  cache = entry;
  entry.data.catch(() => {
    if (cache === entry) cache = undefined;
  });
  return entry.data;
}

/** For tests. */
export function resetClaimSignerCache() {
  cache = undefined;
}
