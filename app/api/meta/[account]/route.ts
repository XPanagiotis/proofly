// /api/meta/:account: description and photos of an event or session.
//   POST {description, photos?: sha256[]} → the signed-in issuer authority; kept only if the
//        description and the photo list match metadata_hash. Photos are reserved; their bytes
//        follow with PUT /api/photos/:owner/:position.
//   GET → description, photos and status; 404 if there is no such account on-chain (orphan).
//                       No row + metadata_hash == metadataHash("") → active, description "".
import "server-only";
import { type NextRequest, NextResponse } from "next/server";
import { readAccount, readAnyAccount } from "@/app/lib/server/accounts";
import { getRpc, getSupabase } from "@/app/lib/server/clients";
import { metaStore, photoStorage, photoStore } from "@/app/lib/server/db";
import {
  HttpError,
  handle,
  readJson,
  stringField,
} from "@/app/lib/server/http";
import { photosView } from "@/app/lib/server/photos";
import { checkPhotoList } from "@/app/lib/photo-bytes";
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
    const body = await readJson(request);
    const description = stringField(body, "description");
    const photos = checkPhotoList((body as { photos?: unknown }).photos);
    if (typeof photos === "string") throw new HttpError(400, photos);
    const target = await loadTarget((await ctx.params).account);
    const db = getSupabase();
    return NextResponse.json(
      await postMeta(
        { target, wallet, description, photos },
        metaStore(db),
        photoStore(db)
      )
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
    const db = getSupabase();
    const onChainHash = toHex(new Uint8Array(acc.data.metadataHash));
    const [row, photoRows] = await Promise.all([
      metaStore(db).get(acc.address),
      photoStore(db).listByOwners([acc.address]),
    ]);
    const photos = photosView(
      photoRows,
      acc.address,
      onChainHash,
      photoStorage(db)
    );
    return NextResponse.json(
      await metaView(acc.address, acc.kind, row, onChainHash, photos),
      {
        headers: { "Cache-Control": "public, s-maxage=10" },
      }
    );
  });
}
