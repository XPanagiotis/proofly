// GET /api/claim-signer → {address, low} (docs/spec.md, API). The public key of this server's claim
// signer, so the issuer's browser can send set_claim_signer(address) for "Turn on QR claims"; and
// whether its balance is below the 0.5 SOL floor at which /api/claim stops (503). Only `.address`
// of the key pair is read: the secret key never leaves app/lib/server/clients.ts.
import "server-only";
import { NextResponse } from "next/server";
import { SIGNER_FLOOR_LAMPORTS } from "@/app/lib/server/claim";
import { getClaimSigner, getRpc } from "@/app/lib/server/clients";
import { handle } from "@/app/lib/server/http";

export async function GET() {
  return handle(async () => {
    const { address } = await getClaimSigner();
    const { value } = await getRpc()
      .getBalance(address, { commitment: "confirmed" })
      .send();
    return NextResponse.json(
      { address, low: value < SIGNER_FLOOR_LAMPORTS },
      { headers: { "Cache-Control": "no-store" } }
    );
  });
}
