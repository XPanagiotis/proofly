// "Open in Phantom" (docs/spec.md, flow Β step 3): Phantom's browse deeplink opens a page inside
// the wallet's in-app browser. https://docs.phantom.com/phantom-deeplinks/other-methods/browse
// Both `url` and `ref` are required and URL-encoded. It is a link the user taps, never a redirect.

export function phantomBrowseLink(pageUrl: string, ref: string): string {
  return `https://phantom.app/ul/browse/${encodeURIComponent(pageUrl)}?ref=${encodeURIComponent(ref)}`;
}
