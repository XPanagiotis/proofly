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
