// "Open in Phantom" (docs/spec.md, flow Β step 3): Phantom's browse deeplink opens a page inside
// the wallet's in-app browser. https://docs.phantom.com/phantom-deeplinks/other-methods/browse
// Both `url` and `ref` are required and URL-encoded. It is a link the user taps, never a redirect.
// Domain is phantom.com on every platform (current Phantom docs and the Phantom Connect SDK example).
// On Android an intent:// link targets the app package (app.phantom) directly, so Chrome hands it
// to Phantom instead of loading the universal link as a web page.

const ANDROID_PACKAGE = "app.phantom";

export function isAndroid(userAgent: string): boolean {
  return /Android/i.test(userAgent);
}

export function phantomBrowseLink(pageUrl: string, ref: string, userAgent = ""): string {
  const path = `phantom.com/ul/browse/${encodeURIComponent(pageUrl)}?ref=${encodeURIComponent(ref)}`;
  if (isAndroid(userAgent)) {
    return `intent://${path}#Intent;scheme=https;package=${ANDROID_PACKAGE};end`;
  }
  return `https://${path}`;
}

/** The name @solana-mobile/wallet-standard-mobile registers its wallet under. */
export const MWA_WALLET_NAME = "Mobile Wallet Adapter";

/** The dApp Store's WebView shell adds this to the user agent. */
export function isWebShell(userAgent: string): boolean {
  return userAgent.includes("Solana Mobile Web Shell");
}

/**
 * What /c/[token] offers a wallet that is not connected yet.
 * - A wallet injected in this browser (Phantom's own browser, an extension): connect, as before.
 * - Only MWA (Chrome on Android): connect, and still "Open in Phantom", because MWA being on the
 *   list says nothing about which wallets the phone has.
 * - Only MWA in the shell: connect. There the Phantom link does nothing if Phantom is not installed.
 * - No wallet at all (iOS Safari, desktop without an extension): "Open in Phantom", as before.
 */
export function claimWalletOptions(
  walletNames: readonly string[],
  userAgent: string
): { connect: boolean; openInPhantom: boolean } {
  if (walletNames.some((n) => n !== MWA_WALLET_NAME))
    return { connect: true, openInPhantom: false };
  if (walletNames.length)
    return { connect: true, openInPhantom: !isWebShell(userAgent) };
  return { connect: false, openInPhantom: true };
}
