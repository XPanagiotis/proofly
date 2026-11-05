// GET /api/auth/me: who is signed in, from the proofly_auth cookie alone (docs/spec.md, API).
//   200 {wallet, expiresAt} for a valid, unexpired cookie, else 200 {wallet: null}.
// Called on every load of the issuer pages. No database, no nonce, no RPC: only the HMAC check, so
// it does not count against the nonce limit of GET /api/auth (the whole room shares one IP).
// No `server-only` import: it imports only pure modules, and its test imports this file.
import { type NextRequest, NextResponse } from "next/server";
import { AUTH_COOKIE, readAuthCookie } from "@/app/lib/server/auth-cookie";
import { serverEnv } from "@/app/lib/server/env";

export function GET(request: NextRequest) {
  const session = readAuthCookie(
    serverEnv("AUTH_SECRET"),
    request.cookies.get(AUTH_COOKIE)?.value
  );
  return NextResponse.json(session ?? { wallet: null }, {
    headers: { "Cache-Control": "no-store" },
  });
}
