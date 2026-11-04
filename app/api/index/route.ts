// GET /api/index: events, sessions, reviews and issuers from the chain, cached 10 seconds.
import "server-only";
import { getRpc } from "@/app/lib/server/clients";
import { handle } from "@/app/lib/server/http";
import { getIndex } from "@/app/lib/server/index-data";

export async function GET() {
  return handle(async () =>
    Response.json(await getIndex(getRpc()), {
      headers: {
        "Cache-Control": "public, s-maxage=10, stale-while-revalidate=20",
      },
    })
  );
}
