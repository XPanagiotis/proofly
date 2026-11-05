// GET /api/index: issuers, events, sessions, reviews, topics and expertise credentials from the
// chain (app/lib/server/index-data.ts), cached 10 seconds, plus `covers` (event → URL of photo 1,
// only while it belongs to the event's current metadata_hash).
import "server-only";
import { getRpc, getSupabase } from "@/app/lib/server/clients";
import { photoStorage, photoStore } from "@/app/lib/server/db";
import { handle } from "@/app/lib/server/http";
import { getIndex } from "@/app/lib/server/index-data";
import { coversView } from "@/app/lib/server/photos";

export async function GET() {
  return handle(async () => {
    const index = await getIndex(getRpc());
    const db = getSupabase();
    const rows = await photoStore(db).listByOwners(
      index.events.map((e) => e.address)
    );
    const covers = coversView(rows, index.events, photoStorage(db));
    return Response.json(
      { ...index, covers },
      {
        headers: {
          "Cache-Control": "public, s-maxage=10, stale-while-revalidate=20",
        },
      }
    );
  });
}
