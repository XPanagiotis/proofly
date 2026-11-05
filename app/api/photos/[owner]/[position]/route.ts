// PUT /api/photos/:owner/:position: the bytes of one photo (body = the raw JPEG or WebP, ≤ 2 MB).
// No sign-in: the bytes are kept only if their sha256 equals a reservation that POST /api/meta or
// POST /api/reviews wrote after checking the whole on-chain hash. Order: size while reading →
// type and metadata → sha256 against the database → only then one RPC read of the owner's current
// hash → Storage. Logic in app/lib/server/photos.ts.
import "server-only";
import { type NextRequest, NextResponse } from "next/server";
import { parseAddress, readAnyAccount } from "@/app/lib/server/accounts";
import { getRpc, getSupabase } from "@/app/lib/server/clients";
import { photoStorage, photoStore } from "@/app/lib/server/db";
import { handle, readBodyCapped } from "@/app/lib/server/http";
import { parsePosition, putPhoto } from "@/app/lib/server/photos";
import { MAX_PHOTO_BYTES } from "@/app/lib/photo-bytes";
import { toHex } from "@/app/lib/hash";

type Ctx = { params: Promise<{ owner: string; position: string }> };

export async function PUT(request: NextRequest, ctx: Ctx) {
  return handle(async () => {
    const params = await ctx.params;
    const owner = parseAddress(params.owner);
    const position = parsePosition(params.position);
    const bytes = await readBodyCapped(request, MAX_PHOTO_BYTES);
    const db = getSupabase();
    const result = await putPhoto(
      {
        owner,
        position,
        bytes,
        contentType: request.headers.get("content-type"),
        currentHash: async () => {
          const acc = await readAnyAccount(getRpc(), owner, [
            "event",
            "session",
            "review",
          ] as const);
          return toHex(
            new Uint8Array(
              acc.kind === "review"
                ? acc.data.contentHash
                : acc.data.metadataHash
            )
          );
        },
      },
      photoStore(db),
      photoStorage(db)
    );
    return NextResponse.json(result);
  });
}
