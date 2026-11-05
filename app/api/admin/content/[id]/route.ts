// DELETE /api/admin/content/:id (docs/spec.md flow ΣΤ): removes off-chain content, with a reason.
//   :id  = the address of the review, event or session
//   body = {what: "review" | "description" | "photo", sha256?: hex (photo), reason: 3–200 chars}
// Needs the proofly_admin cookie and a same-origin request. Nothing changes on-chain.
// Logic in app/lib/server/moderation.ts.
import "server-only";
import { type NextRequest, NextResponse } from "next/server";
import { adminTokenFrom, requireAdmin } from "@/app/lib/server/admin-auth";
import { parseAddress } from "@/app/lib/server/accounts";
import { getSupabase } from "@/app/lib/server/clients";
import { moderationStore, photoStorage } from "@/app/lib/server/db";
import { handle, readJson, stringField } from "@/app/lib/server/http";
import { type RemoveWhat, removeContent } from "@/app/lib/server/moderation";

type Ctx = { params: Promise<{ id: string }> };

export async function DELETE(request: NextRequest, ctx: Ctx) {
  return handle(async () => {
    requireAdmin(adminTokenFrom(process.env.ADMIN_TOKEN), request);
    const id = parseAddress((await ctx.params).id);
    const body = await readJson(request);
    const sha256 =
      body && typeof body === "object"
        ? (body as { sha256?: unknown }).sha256
        : undefined;
    const db = getSupabase();
    const out = await removeContent(
      {
        id,
        what: stringField(body, "what") as RemoveWhat,
        sha256: typeof sha256 === "string" ? sha256 : undefined,
        reason: stringField(body, "reason"),
      },
      moderationStore(db),
      photoStorage(db)
    );
    return NextResponse.json(out, { headers: { "Cache-Control": "no-store" } });
  });
}
