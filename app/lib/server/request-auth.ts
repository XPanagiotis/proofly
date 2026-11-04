// Reads the signed-in wallet from the proofly_auth cookie of a request. No `server-only` (pure).
import type { Address } from "@solana/kit";
import { AUTH_COOKIE, verifyAuthCookie } from "./auth-cookie";
import { serverEnv } from "./env";
import { HttpError } from "./http";

type CookieRequest = {
  cookies: { get(name: string): { value: string } | undefined };
};

export function currentWallet(request: CookieRequest): Address | null {
  return verifyAuthCookie(
    serverEnv("AUTH_SECRET"),
    request.cookies.get(AUTH_COOKIE)?.value
  );
}

/** The signed-in wallet, or 401. */
export function requireWallet(request: CookieRequest): Address {
  const w = currentWallet(request);
  if (!w) throw new HttpError(401, "Sign in first");
  return w;
}
