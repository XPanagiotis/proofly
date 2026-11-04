// GET /api/sessions/:session/qr: the current QR code of a session, for the issuer's QR screen and
// scripts/show-qr.ts. Only the session's issuer authority, only while this server's claim signer is
// the issuer's claim_signer. Fresh RPC reads (owner + type checked).
import "server-only";
import { unwrapOption } from "@solana/kit";
import { type NextRequest, NextResponse } from "next/server";
import { parseAddress, readAccount } from "@/app/lib/server/accounts";
import { getClaimSigner, getRpc } from "@/app/lib/server/clients";
import { serverEnv } from "@/app/lib/server/env";
import { handle } from "@/app/lib/server/http";
import { qrForIssuer } from "@/app/lib/server/qr";
import { requireWallet } from "@/app/lib/server/request-auth";

type Ctx = { params: Promise<{ session: string }> };

export async function GET(request: NextRequest, ctx: Ctx) {
  return handle(async () => {
    const wallet = requireWallet(request);
    const rpc = getRpc();
    const sessionAddr = parseAddress((await ctx.params).session);
    const session = await readAccount(rpc, sessionAddr, "session");
    const issuer = await readAccount(rpc, session.issuer, "issuer");
    const qr = qrForIssuer({
      wallet,
      session: sessionAddr,
      authority: issuer.authority,
      issuerClaimSigner: unwrapOption(issuer.claimSigner),
      serverClaimSigner: (await getClaimSigner()).address,
      issuedCount: session.issuedCount,
      maxParticipants: session.maxParticipants,
      claimStart: Number(session.claimStart),
      claimEnd: Number(session.claimEnd),
      secret: serverEnv("QR_SECRET"),
      origin: request.nextUrl.origin,
      nowMs: Date.now(),
    });
    return NextResponse.json(qr, { headers: { "Cache-Control": "no-store" } });
  });
}
