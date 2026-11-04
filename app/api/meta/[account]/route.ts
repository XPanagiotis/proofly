// /api/meta/:account: description of an event or session (photos: Phase 3).
//   POST {description} → the signed-in issuer authority; kept only if it matches metadata_hash
//   GET               → description and status; 404 if there is no such account on-chain (orphan).
//                       No row + metadata_hash == metadataHash("") → active, description "".
import "server-only";
import { type NextRequest, NextResponse } from "next/server";
import { readAccount, readAnyAccount } from "@/app/lib/server/accounts";
import { getRpc, getSupabase } from "@/app/lib/server/clients";
import { metaStore } from "@/app/lib/server/db";
import { handle, readJson, stringField } from "@/app/lib/server/http";
import { type MetaTarget, metaView, postMeta } from "@/app/lib/server/meta";
import { requireWallet } from "@/app/lib/server/request-auth";
import { toHex } from "@/app/lib/hash";

type Ctx = { params: Promise<{ account: string }> };

async function loadTarget(account: string): Promise<MetaTarget> {
  const rpc = getRpc();
  const acc = await readAnyAccount(rpc, account, ["event", "session"] as const);
  const issuer = await readAccount(rpc, acc.data.issuer, "issuer");
  return {
    account: acc.address,
    kind: acc.kind,
    metadataHash: toHex(new Uint8Array(acc.data.metadataHash)),
    authority: issuer.authority,
  };
}

export async function POST(request: NextRequest, ctx: Ctx) {
  return handle(async () => {
    const wallet = requireWallet(request);
    const description = stringField(await readJson(request), "description");
    const target = await loadTarget((await ctx.params).account);
    return NextResponse.json(
      await postMeta({ target, wallet, description }, metaStore(getSupabase()))
    );
  });
}

export async function GET(_request: NextRequest, ctx: Ctx) {
  return handle(async () => {
    const { account } = await ctx.params;
    const acc = await readAnyAccount(getRpc(), account, [
      "event",
      "session",
    ] as const);
    const row = await metaStore(getSupabase()).get(acc.address);
    const onChainHash = toHex(new Uint8Array(acc.data.metadataHash));
    return NextResponse.json(
      await metaView(acc.address, acc.kind, row, onChainHash),
      {
        headers: { "Cache-Control": "public, s-maxage=10" },
      }
    );
  });
}
