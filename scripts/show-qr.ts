// Shows the rotating claim QR of a session in the terminal (Phase 2, until the Phase 3 QR screen).
// Signs in with SIWS using the issuer keypair, then asks the real GET /api/sessions/:session/qr for
// the current code every 30 seconds and prints it as a QR code. It never reads QR_SECRET: only the
// server knows it.
//
//   npx tsx scripts/show-qr.ts --keypair ~/.config/solana/proofly-issuer.json --session <session address> --app-url http://localhost:3000
//
// Stop with Ctrl+C.

import { parseArgs } from "node:util";
import { isAddress } from "@solana/kit";
import QRCode from "qrcode";
import { fail, loadKeypair, siwsLogin } from "./lib";

type Qr = {
  url: string;
  refreshAt: string;
  expiresAt: string;
  issued: number;
  max: number;
  claimStart: number;
  claimEnd: number;
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const time = (unixS: number) => new Date(unixS * 1000).toLocaleString();

async function main() {
  const { values } = parseArgs({
    options: {
      keypair: { type: "string" },
      session: { type: "string" },
      "app-url": { type: "string" },
    },
  });
  if (!values.keypair) fail("--keypair <path> is required");
  if (!values.session || !isAddress(values.session))
    fail("--session <session address> is required");
  if (!values["app-url"]) fail("--app-url <url> is required");
  const appUrl = new URL(values["app-url"]).origin;
  const session = values.session;

  const authority = await loadKeypair(values.keypair);
  let cookie = await siwsLogin(appUrl, authority);

  for (;;) {
    let res = await fetch(`${appUrl}/api/sessions/${session}/qr`, {
      headers: { Cookie: cookie },
      cache: "no-store",
    });
    if (res.status === 401) {
      // The 8-hour cookie expired: sign in again once.
      cookie = await siwsLogin(appUrl, authority);
      res = await fetch(`${appUrl}/api/sessions/${session}/qr`, {
        headers: { Cookie: cookie },
        cache: "no-store",
      });
    }
    if (!res.ok)
      fail(
        `GET /api/sessions/${session}/qr: ${res.status} ${await res.text()}`
      );
    const qr = (await res.json()) as Qr;

    const art = await QRCode.toString(qr.url, {
      type: "terminal",
      small: true,
    });
    process.stdout.write("\x1Bc"); // clear the terminal
    console.log(art);
    console.log(qr.url);
    console.log(`\nClaims: ${qr.issued}/${qr.max}`);
    console.log(`Window: ${time(qr.claimStart)} → ${time(qr.claimEnd)}`);
    console.log(
      `Code valid until ${new Date(qr.expiresAt).toLocaleTimeString()}`
    );
    console.log("Ctrl+C to stop.");

    await sleep(Math.max(1000, Date.parse(qr.refreshAt) - Date.now() + 500));
  }
}

main().catch((err) => fail(err instanceof Error ? err.message : String(err)));
