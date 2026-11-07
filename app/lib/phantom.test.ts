// Run with: npm test
import assert from "node:assert/strict";
import { test } from "node:test";
import { SolanaMobileWalletAdapterWalletName } from "@solana-mobile/wallet-standard-mobile";
import { MWA_WALLET_NAME, claimWalletOptions, phantomBrowseLink } from "./phantom";

const page =
  "https://proofly-chi-two.vercel.app/c/93WkR5jeHVPRM9gzozvAfMkhyKekr77te74URKWpqCgq.Ab-_c9xYz012?x=1&y=2";
const ref = "https://proofly-chi-two.vercel.app";
const encodedPath =
  "phantom.com/ul/browse/" +
  "https%3A%2F%2Fproofly-chi-two.vercel.app%2Fc%2F93WkR5jeHVPRM9gzozvAfMkhyKekr77te74URKWpqCgq.Ab-_c9xYz012%3Fx%3D1%26y%3D2" +
  "?ref=https%3A%2F%2Fproofly-chi-two.vercel.app";

const IOS_UA =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1";
const ANDROID_UA =
  "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Mobile Safari/537.36";

test("Phantom browse link (iOS and others): https://phantom.com, url and ref URL-encoded", () => {
  for (const ua of [IOS_UA, "", "Mozilla/5.0 (Windows NT 10.0; Win64; x64)"]) {
    const link = phantomBrowseLink(page, ref, ua);
    assert.equal(link, "https://" + encodedPath);
    const u = new URL(link);
    assert.equal(u.host, "phantom.com");
    assert.equal(decodeURIComponent(u.pathname.slice("/ul/browse/".length)), page);
    assert.equal(u.searchParams.get("ref"), ref);
    assert.equal(u.searchParams.size, 1); // the page's own query stays inside the encoded url
  }
});

test("Phantom browse link (Android): intent:// with scheme=https and package=app.phantom", () => {
  const link = phantomBrowseLink(page, ref, ANDROID_UA);
  assert.equal(
    link,
    "intent://" + encodedPath + "#Intent;scheme=https;package=app.phantom;end"
  );
  // The https URL Android rebuilds from the intent is the same link iOS gets.
  const [body, fragment] = link.slice("intent://".length).split("#");
  assert.equal(fragment, "Intent;scheme=https;package=app.phantom;end");
  const u = new URL("https://" + body);
  assert.equal(decodeURIComponent(u.pathname.slice("/ul/browse/".length)), page);
  assert.equal(u.searchParams.get("ref"), ref);
  assert.equal(u.searchParams.size, 1);
});

const CHROME = "Mozilla/5.0 (Linux; Android 15) Chrome/140.0 Mobile Safari/537.36";
const SHELL = `${CHROME} Solana Mobile Web Shell`;

test("MWA_WALLET_NAME is the name the package registers", () => {
  assert.equal(MWA_WALLET_NAME, SolanaMobileWalletAdapterWalletName);
});

test("claimWalletOptions: an injected wallet connects, as before", () => {
  assert.deepEqual(claimWalletOptions(["Phantom"], CHROME), {
    connect: true,
    openInPhantom: false,
  });
  assert.deepEqual(claimWalletOptions(["Phantom", MWA_WALLET_NAME], CHROME), {
    connect: true,
    openInPhantom: false,
  });
});

test("claimWalletOptions: only MWA in Chrome keeps Open in Phantom", () => {
  assert.deepEqual(claimWalletOptions([MWA_WALLET_NAME], CHROME), {
    connect: true,
    openInPhantom: true,
  });
});

test("claimWalletOptions: only MWA in the shell has no Phantom link", () => {
  assert.deepEqual(claimWalletOptions([MWA_WALLET_NAME], SHELL), {
    connect: true,
    openInPhantom: false,
  });
});

test("claimWalletOptions: no wallet offers Open in Phantom, as before", () => {
  assert.deepEqual(claimWalletOptions([], CHROME), {
    connect: false,
    openInPhantom: true,
  });
});
