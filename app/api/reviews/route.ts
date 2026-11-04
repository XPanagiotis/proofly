// /api/reviews (docs/spec.md, "Off-chain server").
//   POST {review, text, salt} → kept only if it matches the Review's current on-chain content_hash
//                                (fresh RPC read, not the index cache); idempotent
//   GET ?event=… or ?session=… → on-chain reviews (index, 10 s) with text where the hash still matches
import "server-only";
import { type NextRequest, NextResponse } from "next/server";
import { parseAddress, readAccount } from "@/app/lib/server/accounts";
import { getRpc, getSupabase } from "@/app/lib/server/clients";
import { reviewStore } from "@/app/lib/server/db";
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
    const r = await readAccount(getRpc(), address, "review");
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
      },
      reviewStore(getSupabase())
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
    const rows = await reviewStore(getSupabase()).list(
      onchain.map((r) => r.address)
    );
    return NextResponse.json(
      { reviews: reviewsView(onchain, rows), fetchedAt: index.fetchedAt },
      { headers: { "Cache-Control": "public, s-maxage=10" } }
    );
  });
}
