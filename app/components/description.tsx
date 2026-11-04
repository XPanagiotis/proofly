"use client";
// Description of an event or session, with its fingerprint recomputed in this browser:
// metadataHash(description) from app/lib/hash.ts, against metadata_hash read straight from the RPC.

import useSWR from "swr";
import type { Address } from "@solana/kit";
import { metadataHash, toHex } from "../lib/hash";
import { readDecoded } from "../lib/chain";
import { type MetaView, useMeta, useRpc } from "../lib/client/api";
import { Icon } from "./ui";

type Check = "ok" | "bad" | "pending" | "error";

/** Recomputes metadataHash(text) and compares it with the account's on-chain metadata_hash. */
export function useMetadataCheck(
  account: Address,
  kind: "event" | "session",
  text: string | null | undefined
): Check {
  const rpc = useRpc();
  const { data, error } = useSWR(
    typeof text === "string" ? ["meta-check", account, kind, text] : null,
    async () => {
      const acc = await readDecoded(rpc, account, kind);
      if (!acc) return false;
      const local = toHex(await metadataHash(text!));
      return local === toHex(new Uint8Array(acc.metadataHash));
    }
  );
  if (error) return "error";
  if (data === undefined) return "pending";
  return data ? "ok" : "bad";
}

function FingerprintBadge({ check }: { check: Check }) {
  if (check === "ok")
    return (
      <span className="badge good">
        <Icon name="ok" />
        Description matches its fingerprint on Solana
      </span>
    );
  if (check === "bad")
    return (
      <span className="badge bad">
        <Icon name="bad" />
        Description does not match its fingerprint
      </span>
    );
  if (check === "error")
    return <span className="badge warn">Could not read the fingerprint</span>;
  return <span className="badge">Checking fingerprint…</span>;
}

function Body({
  meta,
  account,
  kind,
  removedWhat,
}: {
  meta: MetaView;
  account: Address;
  kind: "event" | "session";
  removedWhat: string;
}) {
  const check = useMetadataCheck(
    account,
    kind,
    meta.status === "active" ? meta.description : null
  );
  if (meta.status === "removed")
    return (
      <div className="removed">
        <b>Description removed by moderator.</b>
        {meta.removedReason ? ` Reason: ${meta.removedReason}.` : ""}{" "}
        {removedWhat}
      </div>
    );
  if (meta.status === "missing")
    return <p className="muted small">The description was not uploaded.</p>;
  return (
    <>
      {meta.description ? <p className="desc">{meta.description}</p> : null}
      <span className="row">
        <FingerprintBadge check={check} />
      </span>
    </>
  );
}

/**
 * Session description; an empty one falls back to the event's (docs/spec.md: "Αν είναι κενή,
 * η σελίδα δείχνει την περιγραφή του event"). For an event, pass only `event`.
 */
export function Description({
  event,
  session,
}: {
  event: Address;
  session?: Address;
}) {
  const ev = useMeta(event);
  const se = useMeta(session);
  if (session) {
    if (!se.data) return null;
    const empty = se.data.status === "active" && !se.data.description;
    if (!empty)
      return (
        <Body
          meta={se.data}
          account={session}
          kind="session"
          removedWhat="The session and its fingerprint stay on Solana."
        />
      );
    // empty on purpose: still show that "" matches, then the event's text
    return ev.data ? (
      <Body
        meta={ev.data}
        account={event}
        kind="event"
        removedWhat="The event, its sessions and the fingerprint stay on Solana."
      />
    ) : null;
  }
  if (!ev.data) return null;
  return (
    <Body
      meta={ev.data}
      account={event}
      kind="event"
      removedWhat="The event, its sessions and the fingerprint stay on Solana."
    />
  );
}
