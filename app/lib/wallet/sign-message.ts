// signMessage for the issuer's Sign In With Solana (SIWS). An addition to the template's wallet
// layer: no existing function or type changes. It finds the Wallet Standard wallet behind a
// WalletSession (connector id = wallet name) and the account with the session's address, then calls
// the `solana:signMessage` feature. Free: a message, never a transaction.
import { getWallets } from "@wallet-standard/app";
import {
  SolanaSignMessage,
  type SolanaSignMessageFeature,
} from "@solana/wallet-standard-features";
import type { WalletSession } from "./types";

/** True if the session's wallet offers `solana:signMessage`. */
export function canSignMessage(session: WalletSession): boolean {
  return findWallet(session) !== undefined;
}

/**
 * Signs `message` with the session's account. Returns the 64-byte Ed25519 signature. Throws if the
 * wallet lacks the feature, or if it signed different bytes than asked (the server would reject it).
 */
export async function signMessage(
  session: WalletSession,
  message: Uint8Array
): Promise<Uint8Array> {
  const found = findWallet(session);
  if (!found)
    throw new Error(`${session.connector.name} cannot sign messages`);
  const feature = found.wallet.features[
    SolanaSignMessage
  ] as SolanaSignMessageFeature[typeof SolanaSignMessage];
  const [out] = await feature.signMessage({ account: found.account, message });
  if (!out) throw new Error("The wallet returned no signature");
  if (!sameBytes(out.signedMessage, message))
    throw new Error("The wallet changed the message before signing it");
  if (out.signatureType && out.signatureType !== "ed25519")
    throw new Error("The wallet returned a non-Ed25519 signature");
  return new Uint8Array(out.signature);
}

function findWallet(session: WalletSession) {
  const wallet = getWallets()
    .get()
    .find((w) => w.name === session.connector.id);
  if (!wallet || !(SolanaSignMessage in wallet.features)) return undefined;
  const account = wallet.accounts.find(
    (a) => a.address === session.account.address
  );
  return account ? { wallet, account } : undefined;
}

function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}
