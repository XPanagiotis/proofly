"use client";
// The issuer's sign-in from the browser: Sign In With Solana (SIWS) with `signMessage`, the same
// message format as the scripts (app/lib/siws.ts). GET /api/auth → nonce, the wallet signs the
// message, POST /api/auth checks it and sets the 8-hour proofly_auth cookie. Free: no transaction.
// On page load only GET /api/auth/me (no nonce, no database): GET /api/auth, which writes a nonce
// and counts against the per-IP limit, runs only on the "Sign in" click.

import { useCallback, useEffect, useState } from "react";
import useSWR from "swr";
import { type Address, getBase58Decoder } from "@solana/kit";
import { buildSiwsMessage, newSiwsFields } from "../siws";
import { signInErrorText } from "../wallet-errors";
import { useWallet } from "../wallet/context";
import { canSignMessage, signMessage } from "../wallet/sign-message";
import { api } from "./api";
import { SIGNED_OUT_EVENT } from "./meta-outbox";

type Nonce = { nonce: string; expiresAt: string };
type Me = { wallet: Address | null; expiresAt?: string };
const SIGNED_OUT: Me = { wallet: null };

export function useIssuerAuth() {
  const { wallet } = useWallet();
  const address = wallet?.account.address;
  // Once per page load and wallet: reads the cookie only.
  const status = useSWR(
    address ? ["auth-me", address] : null,
    () => api<Me>("/api/auth/me"),
    {
      revalidateOnFocus: false,
      revalidateIfStale: false,
      revalidateOnReconnect: false,
    }
  );
  const { mutate } = status;
  const [signing, setSigning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const signedInAs = status.data?.wallet ?? null;
  const signedIn = !!address && signedInAs === address;

  const signIn = useCallback(async () => {
    if (!wallet) return;
    setSigning(true);
    setError(null);
    try {
      if (!canSignMessage(wallet))
        throw new Error(`${wallet.connector.name} cannot sign messages`);
      const { nonce } = await api<Nonce>("/api/auth");
      const message = buildSiwsMessage(
        newSiwsFields(window.location.origin, wallet.account.address, nonce)
      );
      const sig = await signMessage(wallet, new TextEncoder().encode(message));
      await api<{ wallet: Address }>("/api/auth", {
        method: "POST",
        body: JSON.stringify({
          message,
          signature: getBase58Decoder().decode(sig),
        }),
      });
      await mutate(); // read the new cookie back from /api/auth/me (wallet and expiry)
    } catch (e) {
      setError(signInErrorText(e)); // Devnet instructions for a chain ID mismatch
    } finally {
      setSigning(false);
    }
  }, [wallet, mutate]);

  const signOut = useCallback(async () => {
    await api("/api/auth", { method: "DELETE" });
    await mutate(SIGNED_OUT, { revalidate: false });
  }, [mutate]);

  /** Call after a 401 from an issuer route: the cookie expired (8 hours). */
  const markSignedOut = useCallback(
    () => mutate(SIGNED_OUT, { revalidate: false }),
    [mutate]
  );

  // A 401 from POST /api/meta (outbox runner or a form): the queued description stays in the outbox.
  useEffect(() => {
    const on = () => void markSignedOut();
    window.addEventListener(SIGNED_OUT_EVENT, on);
    return () => window.removeEventListener(SIGNED_OUT_EVENT, on);
  }, [markSignedOut]);

  return {
    address,
    signedIn,
    /** A cookie for another wallet than the connected one. */
    otherWallet: signedInAs && signedInAs !== address ? signedInAs : null,
    loading: !!address && status.isLoading,
    signing,
    error,
    signIn,
    signOut,
    markSignedOut,
  };
}
