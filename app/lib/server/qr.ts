// Logic of GET /api/sessions/:session/qr: only the session's issuer authority, and only while the
// server's claim signer is the issuer's active claim_signer. No `server-only` (pure, tested).

import type { Address } from "@solana/kit";
import { HttpError } from "./http";
import { currentQr } from "./qr-code";

export function qrForIssuer(input: {
  wallet: Address;
  session: Address;
  authority: Address;
  issuerClaimSigner: Address | null;
  serverClaimSigner: Address;
  issuedCount: number;
  maxParticipants: number;
  claimStart: number;
  claimEnd: number;
  secret: string;
  origin: string;
  nowMs: number;
}) {
  if (input.wallet !== input.authority)
    throw new HttpError(403, "Only the issuer's authority can show this QR");
  if (input.issuerClaimSigner !== input.serverClaimSigner)
    throw new HttpError(
      409,
      "QR claims are off: the issuer's claim signer is not this server's key (set_claim_signer)"
    );
  return {
    ...currentQr(input.secret, input.origin, input.session, input.nowMs),
    issued: input.issuedCount,
    max: input.maxParticipants,
    claimStart: input.claimStart,
    claimEnd: input.claimEnd,
  };
}
