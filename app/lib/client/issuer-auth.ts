"use client";
// The issuer's sign-in from the browser: Sign In With Solana (SIWS) with `signMessage`, the same
// message format as the scripts (app/lib/siws.ts). GET /api/auth → nonce, the wallet signs the
// message, POST /api/auth checks it and sets the 8-hour proofly_auth cookie. Free: no transaction.

import { useCallback, useState } from "react";
import useSWR from "swr";
import { type Address, getBase58Decoder } from "@solana/kit";
import { buildSiwsMessage, newSiwsFields } from "../siws";
import { useWallet } from "../wallet/context";
import { canSignMessage, signMessage } from "../wallet/sign-message";
import { api } from "./api";

type AuthGet = { nonce: string; expiresAt: string; wallet: Address | null };

export function useIssuerAuth() {
  const { wallet } = useWallet();
  const address = wallet?.account.address;
  // Fetched once per wallet (each GET writes a nonce, and the IP limit counts them).
  const status = useSWR(
    address ? ["auth", address] : null,
    () => api<AuthGet>("/api/auth"),
    {
      revalidateOnFocus: false,
      revalidateIfStale: false,
      revalidateOnReconnect: false,
    }
  );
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
      const { nonce } = await api<AuthGet>("/api/auth");
      const message = buildSiwsMessage(
        newSiwsFields(window.location.origin, wallet.account.address, nonce)
      );
      const sig = await signMessage(wallet, new TextEncoder().encode(message));
      const res = await api<{ wallet: Address }>("/api/auth", {
        method: "POST",
        body: JSON.stringify({
          message,
          signature: getBase58Decoder().decode(sig),
        }),
      });
      await status.mutate(
        { nonce: "", expiresAt: "", wallet: res.wallet },
        { revalidate: false }
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSigning(false);
    }
  }, [wallet, status]);

  const signOut = useCallback(async () => {
    await api("/api/auth", { method: "DELETE" });
    await status.mutate(
      { nonce: "", expiresAt: "", wallet: null },
      { revalidate: false }
    );
  }, [status]);

  /** Call after a 401 from an issuer route: the cookie expired (8 hours). */
  const markSignedOut = useCallback(
    () =>
      status.mutate(
        { nonce: "", expiresAt: "", wallet: null },
        { revalidate: false }
      ),
    [status]
  );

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
