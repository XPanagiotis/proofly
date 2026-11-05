// The cyan chips of a review card ("✓ Participant", "✓ Hash"), decided from accounts the browser
// read itself from the RPC, never from the server's cache (brand: cyan only for what was checked).
// The server's list only says which reviews to look at. If the read fails, the chip is neutral.
// Pure.

import { CredentialKind } from "../generated/reviews";
import type { AccountData } from "./accounts";
import type { CredentialAccount } from "./chain";
import { toHex } from "./hash";

export type OnChain =
  | { status: "loading" }
  | { status: "error" }
  | {
      status: "ok";
      /** null: no Review account at this address (withdrawn, or the server is wrong) */
      review: AccountData<"review"> | null;
      credential: CredentialAccount | null;
    };

export type ChipState = "verified" | "warn" | "unchecked" | "bad" | null;

/**
 * Participant chip for the author shown on the card:
 *   verified — the on-chain Review has this author and this session, and points to a Participation
 *              credential of the same holder and session, not revoked;
 *   warn     — the same, but the credential is revoked (revoked after the review was written);
 *   unchecked — the RPC read failed: neutral chip, the server's word only;
 *   null     — loading, or the chain does not back it (no chip).
 */
export function participantChip(
  shown: { author: string; session: string; credential: string },
  chain: OnChain
): ChipState {
  if (chain.status === "loading") return null;
  if (chain.status === "error") return "unchecked";
  const { review: r, credential: c } = chain;
  if (!r || !c) return null;
  const ok =
    r.author === shown.author &&
    r.session === shown.session &&
    c.address === r.credential &&
    c.holder === r.author &&
    c.scope === r.session &&
    c.kind === CredentialKind.Participation;
  if (!ok) return null;
  return c.revoked ? "warn" : "verified";
}

/**
 * Hash chip, from the fingerprint recomputed here from text, salt and photos:
 *   verified  — equal to the content_hash of the on-chain Review;
 *   bad       — differs from it, or (without the chain) differs from the hash the server sent;
 *   unchecked — the read failed and it matches only the server's hash: neutral;
 *   null      — not computed yet, loading with a match so far, or no Review account.
 */
export function hashChip(
  recomputed: string | undefined,
  serverHash: string,
  chain: OnChain
): ChipState {
  if (recomputed === undefined) return null;
  if (chain.status === "ok") {
    if (!chain.review) return null;
    return recomputed === toHex(new Uint8Array(chain.review.contentHash))
      ? "verified"
      : "bad";
  }
  if (recomputed !== serverHash) return "bad";
  return chain.status === "error" ? "unchecked" : null;
}
