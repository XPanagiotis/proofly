// /api/admin/session: moderator sign-in for /admin (docs/spec.md, "Admin token"; app/lib/server/admin-auth.ts).
//   GET    → {signedIn, expiresAt} from the proofly_admin cookie, no-store
//   POST   {token} → constant-time check against ADMIN_TOKEN, sets the 1-hour proofly_admin cookie
//   DELETE → signs out
// The token travels only in this POST body: never in a URL, never logged.
import "server-only";
import { type NextRequest, NextResponse } from "next/server";
import {
  ADMIN_COOKIE,
  adminCookieOptions,
  adminTokenFrom,
  readAdminCookie,
  requireSameOrigin,
  signAdminCookie,
  tokenMatches,
} from "@/app/lib/server/admin-auth";
import {
  HttpError,
  handle,
  readJson,
  stringField,
} from "@/app/lib/server/http";

const NO_STORE = { "Cache-Control": "no-store" };
const secure = (r: NextRequest) => r.nextUrl.protocol === "https:";

export async function GET(request: NextRequest) {
  return handle(async () => {
    const token = adminTokenFrom(process.env.ADMIN_TOKEN);
    const c = readAdminCookie(token, request.cookies.get(ADMIN_COOKIE)?.value);
    return NextResponse.json(
      { signedIn: !!c, expiresAt: c?.expiresAt ?? null },
      { headers: NO_STORE }
    );
  });
}

export async function POST(request: NextRequest) {
  return handle(async () => {
    requireSameOrigin(request);
    const token = adminTokenFrom(process.env.ADMIN_TOKEN);
    const given = stringField(await readJson(request), "token");
    if (!tokenMatches(token, given)) throw new HttpError(401, "Wrong token");
    const cookie = signAdminCookie(token);
    const res = NextResponse.json(
      { signedIn: true, expiresAt: readAdminCookie(token, cookie)!.expiresAt },
      { headers: NO_STORE }
    );
    res.cookies.set(ADMIN_COOKIE, cookie, adminCookieOptions(secure(request)));
    return res;
  });
}

export async function DELETE(request: NextRequest) {
  const res = NextResponse.json(
    { signedIn: false, expiresAt: null },
    { headers: NO_STORE }
  );
  res.cookies.set(ADMIN_COOKIE, "", {
    ...adminCookieOptions(secure(request)),
    maxAge: 0,
  });
  return res;
}
