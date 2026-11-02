// Seeds devnet with demo data from scripts/seed-data.json:
//   one issuer; a recurring event with two sessions; a non-recurring event (create_event + create_session
//   in one transaction); claim windows from 1 minute ago to +72 hours; one participation credential
//   (plus 0.01 devnet SOL) for a test wallet.
//
//   npx tsx scripts/seed-demo.ts --keypair ~/.config/solana/proofly-issuer.json --holder <test wallet address>
//
// Safe to re-run: anything that already exists is skipped. Event and session descriptions stay in
// seed-data.json so Phase 2 can upload them and they will match the on-chain metadata_hash.

import { parseArgs } from "node:util";
import {
  type Address,
  type Instruction,
  address,
  isAddress,
} from "@solana/kit";
import {
  EventKind,
  fetchMaybeCredential,
  fetchMaybeEvent,
  fetchMaybeIssuer,
  fetchMaybeSession,
  findCredentialPda,
  findEventPda,
  findIssuerPda,
  findSessionPda,
  getCreateEventInstructionAsync,
  getCreateSessionInstructionAsync,
  getInitIssuerInstructionAsync,
  getIssueCredentialInstructionAsync,
} from "../app/generated/reviews";
import { metadataHash, toHex } from "../app/lib/hash";
import seed from "./seed-data.json";
import {
  TOP_UP_LAMPORTS,
  devnetRpcUrl,
  explorerAddress,
  explorerTx,
  fail,
  loadKeypair,
  makeClient,
  send,
  transferSol,
} from "./lib";

const WINDOW_BEFORE_SECONDS = 60n; // 1 minute ago, to absorb clock skew
const WINDOW_AFTER_SECONDS = 72n * 3600n; // +72 hours (program limit: 7 days)

async function main() {
  const { values } = parseArgs({
    options: { keypair: { type: "string" }, holder: { type: "string" } },
  });
  const url = devnetRpcUrl();
  if (!values.keypair) fail("--keypair <path> is required");
  if (!values.holder || !isAddress(values.holder))
    fail("--holder <address> is required");

  const authority = await loadKeypair(values.keypair);
  const holder = address(values.holder);
  if (holder === authority.address) {
    fail(
      "the test wallet must not be the issuer (its review would fail with SelfReview)"
    );
  }
  const client = makeClient(url, authority);
  console.log(`Authority: ${authority.address}`);

  const now = BigInt(Math.floor(Date.now() / 1000));
  const claimStart = now - WINDOW_BEFORE_SECONDS;
  const claimEnd = now + WINDOW_AFTER_SECONDS;
  const step = (label: string, sig: string) =>
    console.log(`${label}: ${explorerTx(sig)}`);

  // 1. Issuer
  const [issuer] = await findIssuerPda({ creator: authority.address });
  if ((await fetchMaybeIssuer(client.rpc, issuer)).exists) {
    console.log(`Issuer exists: ${issuer}`);
  } else {
    const ix = await getInitIssuerInstructionAsync({
      creator: authority,
      name: seed.issuer.name,
    });
    step(`Created issuer "${seed.issuer.name}"`, await send(client, [ix]));
  }

  // 2. Events and sessions
  const sessions = new Map<string, Address>();
  for (const ev of seed.events) {
    const kind = EventKind[ev.kind as keyof typeof EventKind];
    if (kind === undefined) fail(`unknown event kind "${ev.kind}"`);
    const [event] = await findEventPda({ issuer, eventId: ev.eventId });
    const pending: Instruction[] = [];
    const labels: string[] = [];

    if ((await fetchMaybeEvent(client.rpc, event)).exists) {
      console.log(`Event ${ev.eventId} exists: ${event}`);
    } else {
      const hash = await metadataHash(ev.description);
      pending.push(
        await getCreateEventInstructionAsync({
          issuer,
          authority,
          eventId: ev.eventId,
          kind,
          name: ev.name,
          metadataHash: hash,
          recurring: ev.recurring,
        })
      );
      labels.push(`event ${ev.eventId} (metadata_hash ${toHex(hash)})`);
      // Recurring: the event must exist before its sessions, so send it now.
      if (ev.recurring) {
        step(
          `Created ${labels.join(" + ")}`,
          await send(client, pending.splice(0))
        );
        labels.length = 0;
      }
    }

    for (const s of ev.sessions) {
      const [session] = await findSessionPda({ event, sessionId: s.sessionId });
      sessions.set(`${ev.eventId}/${s.sessionId}`, session);
      if ((await fetchMaybeSession(client.rpc, session)).exists) {
        console.log(`Session ${ev.eventId}/${s.sessionId} exists: ${session}`);
        continue;
      }
      const hash = await metadataHash(s.description);
      const ix = await getCreateSessionInstructionAsync({
        issuer,
        event,
        authority,
        sessionId: s.sessionId,
        startsAt: now + BigInt(s.startsInMinutes * 60),
        place: s.place,
        metadataHash: hash,
        claimStart,
        claimEnd,
        maxParticipants: s.maxParticipants,
      });
      if (ev.recurring) {
        step(
          `Created session ${ev.eventId}/${s.sessionId} (metadata_hash ${toHex(hash)})`,
          await send(client, [ix])
        );
      } else {
        // Non-recurring: create_event and create_session go in the same transaction.
        pending.push(ix);
        labels.push(
          `session ${ev.eventId}/${s.sessionId} (metadata_hash ${toHex(hash)})`
        );
      }
    }

    // Non-recurring: event + session 1 in one transaction.
    if (pending.length > 0)
      step(`Created ${labels.join(" + ")}`, await send(client, pending));
  }

  // 3. One participation credential for the test wallet
  const key = `${seed.credential.eventId}/${seed.credential.sessionId}`;
  const session =
    sessions.get(key) ??
    fail(`credential target session ${key} is not in seed-data.json`);
  const [credential] = await findCredentialPda({ session, holder });
  if ((await fetchMaybeCredential(client.rpc, credential)).exists) {
    console.log(`Credential exists: ${credential}`);
  } else {
    const ix = await getIssueCredentialInstructionAsync({
      issuer,
      session,
      signer: authority,
      holder,
    });
    step(
      `Issued participation for session ${key} to ${holder} (+0.01 SOL)`,
      await send(client, [ix, transferSol(authority, holder, TOP_UP_LAMPORTS)])
    );
  }

  console.log(`\nIssuer:     ${explorerAddress(issuer)}`);
  for (const [k, addr] of sessions)
    console.log(`Session ${k}: ${explorerAddress(addr)}`);
  console.log(`Credential: ${explorerAddress(credential)}`);
}

main().catch((err) => fail(err instanceof Error ? err.message : String(err)));
