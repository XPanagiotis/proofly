// GET /api/claim-signer → {address, low} (docs/spec.md, API). The public key of this server's claim
// signer, so the issuer's browser can send set_claim_signer(address) for "Turn on QR claims"; and
// whether its balance is below the 0.5 SOL floor at which /api/claim stops (503). Cached 10 s per
// instance. Only `.address` of the key pair is read: the secret key never leaves
// app/lib/server/clients.ts.
import "server-only";
import { NextResponse } from "next/server";
import { getClaimSignerInfo } from "@/app/lib/server/claim-signer-info";
import { getClaimSigner, getRpc } from "@/app/lib/server/clients";
import { handle } from "@/app/lib/server/http";

export async function GET() {
  return handle(async () => {
    const { address } = await getClaimSigner();
    const rpc = getRpc();
    const info = await getClaimSignerInfo(address, async (a) => {
      const { value } = await rpc
        .getBalance(a, { commitment: "confirmed" })
        .send();
      return value;
    });
    return NextResponse.json(info, {
      headers: { "Cache-Control": "no-store" },
    });
  });
}
