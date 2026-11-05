// Participants of one session in the issuer dashboard (F25, F09). Credentials are read from the
// RPC; the reviews come from /api/index, to say which holder already wrote one before a revoke.
// Pure.

import type { Address } from "@solana/kit";
import { CredentialKind } from "../generated/reviews";
import type { ReviewDto } from "./server/index-data";

type Cred = {
  address: Address;
  holder: Address;
  scope: Address;
  kind: CredentialKind;
  issuedAt: bigint;
  revoked: boolean;
  revokedAt: bigint;
};

export type ParticipantRow = {
  credential: Address;
  holder: Address;
  issuedAt: number;
  revoked: boolean;
  /** unix seconds, only when revoked */
  revokedAt: number | null;
  /** The holder's review that uses this credential, if it exists on-chain. */
  review: { address: Address; rating: number; createdAt: number } | null;
};

/** Participation credentials of the session, oldest first, each with its review if any. */
export function participantRows(
  creds: Cred[],
  reviews: Pick<ReviewDto, "address" | "credential" | "author" | "rating" | "createdAt">[]
): ParticipantRow[] {
  const byCred = new Map(reviews.map((r) => [r.credential, r]));
  return creds
    .filter((c) => c.kind === CredentialKind.Participation)
    .sort((a, b) => Number(a.issuedAt - b.issuedAt))
    .map((c) => {
      const r = byCred.get(c.address);
      return {
        credential: c.address,
        holder: c.holder,
        issuedAt: Number(c.issuedAt),
        revoked: c.revoked,
        revokedAt: c.revoked ? Number(c.revokedAt) : null,
        review:
          r && r.author === c.holder
            ? { address: r.address, rating: r.rating, createdAt: r.createdAt }
            : null,
      };
    });
}
