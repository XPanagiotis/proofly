// /api/reviews (docs/spec.md, "Off-chain server").
//   POST {review, text, salt, photos?: sha256[]} → kept only if it matches the Review's current
//        on-chain content_hash (fresh RPC read, not the index cache); idempotent. Photos are
//        reserved; their bytes follow with PUT /api/photos/:owner/:position.
//   GET ?event=… or ?session=… → on-chain reviews (index, 10 s) with text where the hash still matches
import "server-only";
import { type NextRequest, NextResponse } from "next/server";
import { parseAddress, readAccount } from "@/app/lib/server/accounts";
import { getRpc, getSupabase } from "@/app/lib/server/clients";
import { photoStorage, photoStore, reviewStore } from "@/app/lib/server/db";
import { photosView } from "@/app/lib/server/photos";
import { checkPhotoList } from "@/app/lib/photo-bytes";
import {
  HttpError,
  handle,
  readJson,
  stringField,
} from "@/app/lib/server/http";
import { getIndex } from "@/app/lib/server/index-data";
import { postReview, reviewsView } from "@/app/lib/server/reviews";
import { toHex } from "@/app/lib/hash";

export async function POST(request: NextRequest) {
  return handle(async () => {
    const body = await readJson(request);
    const address = parseAddress(stringField(body, "review"));
    const text = stringField(body, "text");
    const salt = stringField(body, "salt");
    const photos = checkPhotoList((body as { photos?: unknown }).photos);
    if (typeof photos === "string") throw new HttpError(400, photos);
    const r = await readAccount(getRpc(), address, "review");
    const db = getSupabase();
    const result = await postReview(
      {
        target: {
          address,
          session: r.session,
          event: r.event,
          author: r.author,
          contentHash: toHex(new Uint8Array(r.contentHash)),
        },
        text,
        salt,
        photos,
      },
      reviewStore(db),
      photoStore(db)
    );
    return NextResponse.json(result);
  });
}

export async function GET(request: NextRequest) {
  return handle(async () => {
    const params = request.nextUrl.searchParams;
    const event = params.get("event");
    const session = params.get("session");
    if (!event === !session)
      throw new HttpError(400, "Give exactly one of ?event= or ?session=");
    const key = event ? "event" : "session";
    const target = parseAddress((event ?? session)!);
    const index = await getIndex(getRpc());
    const onchain = index.reviews.filter((r) => r[key] === target);
    const db = getSupabase();
    const ids = onchain.map((r) => r.address);
    const [rows, photoRows] = await Promise.all([
      reviewStore(db).list(ids),
      photoStore(db).listByOwners(ids),
    ]);
    const storage = photoStorage(db);
    const reviews = reviewsView(onchain, rows, (r) =>
      photosView(photoRows, r.address, r.contentHash, storage)
    );
    return NextResponse.json(
      { reviews, fetchedAt: index.fetchedAt },
      { headers: { "Cache-Control": "public, s-maxage=10" } }
    );
  });
}
