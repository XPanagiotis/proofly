// Uploads the event and session descriptions of scripts/seed-data.json to the app (Phase 2, until the
// Phase 3 dashboard exists). Signs in with SIWS using the issuer keypair, then sends
// POST /api/meta/:account for every event and session, including the empty session description.
// The server keeps each description only if it matches the account's on-chain metadata_hash.
//
//   npx tsx scripts/upload-meta.ts --keypair ~/.config/solana/proofly-issuer.json --app-url https://proofly-chi-two.vercel.app
//
// Needs no RPC and no .env.local: PDAs are derived locally. Safe to re-run (idempotent).

import { parseArgs } from "node:util";
import {
  findEventPda,
  findIssuerPda,
  findSessionPda,
} from "../app/generated/reviews";
import seed from "./seed-data.json";
import { explorerAddress, fail, loadKeypair, siwsLogin } from "./lib";

async function main() {
  const { values } = parseArgs({
    options: { keypair: { type: "string" }, "app-url": { type: "string" } },
  });
  if (!values.keypair) fail("--keypair <path> is required");
  if (!values["app-url"]) fail("--app-url <url> is required");
  const appUrl = new URL(values["app-url"]).origin;

  const authority = await loadKeypair(values.keypair);
  console.log(`Authority: ${authority.address}`);
  console.log(`App: ${appUrl}\n`);
  const cookie = await siwsLogin(appUrl, authority);
  console.log("✓ signed in (SIWS)\n");

  const [issuer] = await findIssuerPda({ creator: authority.address });
  let failures = 0;

  async function upload(label: string, account: string, description: string) {
    const res = await fetch(`${appUrl}/api/meta/${account}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookie },
      body: JSON.stringify({ description }),
    });
    const body = await res.text();
    if (res.ok) {
      const { created, status } = JSON.parse(body) as {
        created: boolean;
        status: string;
      };
      console.log(
        `✓ ${label}: ${created ? "stored" : `already stored (${status})`}`
      );
    } else {
      failures++;
      console.log(`✗ ${label}: ${res.status} ${body}`);
    }
    console.log(`  ${explorerAddress(account)}`);
  }

  for (const ev of seed.events) {
    const [event] = await findEventPda({ issuer, eventId: ev.eventId });
    await upload(`event ${ev.eventId} "${ev.name}"`, event, ev.description);
    for (const s of ev.sessions) {
      const [session] = await findSessionPda({ event, sessionId: s.sessionId });
      const label = `  session ${ev.eventId}/${s.sessionId}${s.description ? "" : " (empty description)"}`;
      await upload(label, session, s.description);
    }
  }
  if (failures) fail(`${failures} upload(s) failed`);
  console.log("\nAll descriptions stored.");
}

main().catch((err) => fail(err instanceof Error ? err.message : String(err)));
