// /api/auth: Sign In With Solana (docs/spec.md, "Off-chain server").
//   GET    → a new nonce (5 minutes, one use) and the wallet of the current cookie, if any.
//            Deletes expired nonces first; 429 if the IP already holds NONCES_PER_IP of them.
//   POST   {message, signature} → checks domain, signature and nonce, sets the 8-hour proofly_auth cookie
//   DELETE → signs out
import "server-only";
import { type NextRequest, NextResponse } from "next/server";
import { getSupabase } from "@/app/lib/server/clients";
import {
  AUTH_COOKIE,
  authCookieOptions,
  signAuthCookie,
} from "@/app/lib/server/auth-cookie";
import { issueNonce, signIn } from "@/app/lib/server/auth";
import { nonceStore } from "@/app/lib/server/db";
import { serverEnv } from "@/app/lib/server/env";
import {
  HttpError,
  clientIp,
  handle,
  readJson,
  stringField,
} from "@/app/lib/server/http";
import { currentWallet } from "@/app/lib/server/request-auth";

export async function GET(request: NextRequest) {
  return handle(async () => {
    const { nonce, expiresAt } = await issueNonce(
      nonceStore(getSupabase()),
      clientIp(request)
    );
    return NextResponse.json(
      { nonce, expiresAt, wallet: currentWallet(request) },
      { headers: { "Cache-Control": "no-store" } }
    );
  });
}

export async function POST(request: NextRequest) {
  return handle(async () => {
    const body = await readJson(request);
    const host = request.headers.get("host");
    if (!host) throw new HttpError(400, "Missing Host header");
    const wallet = await signIn(
      {
        message: stringField(body, "message"),
        signature: stringField(body, "signature"),
        host,
      },
      nonceStore(getSupabase())
    );
    const res = NextResponse.json({ wallet });
    res.cookies.set(
      AUTH_COOKIE,
      signAuthCookie(serverEnv("AUTH_SECRET"), wallet),
      authCookieOptions(request.nextUrl.protocol === "https:")
    );
    return res;
  });
}

export async function DELETE(request: NextRequest) {
  const res = NextResponse.json({ wallet: null });
  res.cookies.set(AUTH_COOKIE, "", {
    ...authCookieOptions(request.nextUrl.protocol === "https:"),
    maxAge: 0,
  });
  return res;
}
