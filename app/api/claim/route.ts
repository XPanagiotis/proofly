// POST /api/claim {token, wallet}: QR claim (docs/spec.md, flow Β). The claim signer sends
// issue_credential (+ 0.01 devnet SOL top-up, once per wallet, if it has < 0.005 SOL) in one
// transaction, one at a time per instance. Fresh RPC reads ("confirmed"), never the index cache.
import "server-only";
import { type Address, unwrapOption } from "@solana/kit";
import { type NextRequest, NextResponse } from "next/server";
import {
  findCredentialPda,
  getIssueCredentialInstructionAsync,
} from "@/app/generated/reviews";
import { fetchRaw, readAccount } from "@/app/lib/server/accounts";
import { type ClaimSession, claim } from "@/app/lib/server/claim";
import { getClaimSigner, getRpc, getSupabase } from "@/app/lib/server/clients";
import { claimStore } from "@/app/lib/server/db";
import { serverEnv } from "@/app/lib/server/env";
import { handle, readJson, stringField } from "@/app/lib/server/http";
import { createQueue, sendAndPoll } from "@/app/lib/server/tx";
import { TOP_UP_LAMPORTS, transferSol } from "@/app/lib/solana/transfer";

export const maxDuration = 60;

const enqueue = createQueue();

function clientIp(request: NextRequest): string {
  return (
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "unknown"
  );
}

export async function POST(request: NextRequest) {
  return handle(async () => {
    const body = await readJson(request);
    const rpc = getRpc();
    const signer = await getClaimSigner();
    const result = await claim(
      {
        token: stringField(body, "token"),
        wallet: stringField(body, "wallet"),
        ip: clientIp(request),
      },
      {
        now: Date.now(),
        qrSecret: serverEnv("QR_SECRET"),
        serverSigner: signer.address,
        store: claimStore(getSupabase()),
        async loadSession(address): Promise<ClaimSession> {
          const s = await readAccount(rpc, address, "session");
          const issuer = await readAccount(rpc, s.issuer, "issuer");
          return {
            address,
            issuer: s.issuer,
            claimSigner: unwrapOption(issuer.claimSigner),
            claimStart: Number(s.claimStart),
            claimEnd: Number(s.claimEnd),
            maxParticipants: s.maxParticipants,
            issuedCount: s.issuedCount,
          };
        },
        async credentialExists(session, holder) {
          const [credential] = await findCredentialPda({ session, holder });
          return (await fetchRaw(rpc, credential)) !== null;
        },
        async balance(addr: Address) {
          const { value } = await rpc
            .getBalance(addr, { commitment: "confirmed" })
            .send();
          return value;
        },
        async send({ session, holder, topUp }) {
          const issue = await getIssueCredentialInstructionAsync({
            issuer: session.issuer,
            session: session.address,
            signer,
            holder,
          });
          const ixs = topUp
            ? [issue, transferSol(signer, holder, TOP_UP_LAMPORTS)]
            : [issue];
          return enqueue(() => sendAndPoll(rpc, signer, ixs));
        },
      }
    );
    return NextResponse.json(result);
  });
}
