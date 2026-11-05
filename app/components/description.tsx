"use client";
// Description and photos of an event or session, with the fingerprint recomputed in this browser:
// SHA-256(SHA-256(description) ‖ photo hashes) from app/lib/hash.ts, with the photo bytes downloaded
// and hashed here, against metadata_hash read straight from the RPC. One account, at most 3
// photos, so this runs on load.

import useSWR from "swr";
import type { Address } from "@solana/kit";
import { contentHashFromDigests, toHex } from "../lib/hash";
import { fetchPhotoInputs } from "../lib/client/photo-fetch";
import {
  type PhotoState,
  photoDigests,
  photoNote,
  photoStates,
} from "../lib/photo-verify";
import type { PhotoView } from "../lib/server/photos";
import { Photos } from "./photos";
import { readDecoded } from "../lib/chain";
import { type MetaView, useMeta, useRpc } from "../lib/client/api";
import { Icon } from "./ui";

type Check = "ok" | "bad" | "pending" | "error";
type Result = { check: Check; states?: PhotoState[]; note?: string | null };

/**
 * Recomputes the fingerprint of the text and the photos and compares it with the account's
 * on-chain metadata_hash.
 */
export function useMetadataCheck(
  account: Address,
  kind: "event" | "session",
  text: string | null | undefined,
  photos: PhotoView[] = []
): Result {
  const rpc = useRpc();
  const { data, error } = useSWR(
    typeof text === "string"
      ? [
          "meta-check",
          account,
          kind,
          text,
          photos.map((p) => `${p.sha256}:${p.status}:${p.url}`).join(","),
        ]
      : null,
    async () => {
      const [acc, inputs] = await Promise.all([
        readDecoded(rpc, account, kind),
        fetchPhotoInputs(photos),
      ]);
      const states = photoStates(inputs);
      if (!acc) return { ok: false, states };
      const local = toHex(
        await contentHashFromDigests(
          new Uint8Array(0),
          text!,
          photoDigests(inputs)
        )
      );
      return { ok: local === toHex(new Uint8Array(acc.metadataHash)), states };
    },
    { revalidateOnFocus: false }
  );
  if (error) return { check: "error" };
  if (data === undefined) return { check: "pending" };
  return {
    check: data.ok ? "ok" : "bad",
    states: data.states,
    note: data.ok ? photoNote(data.states) : null,
  };
}

function FingerprintBadge({ check, photos }: { check: Check; photos: number }) {
  const what = photos
    ? `Description and ${photos} ${photos === 1 ? "photo" : "photos"}`
    : "Description";
  if (check === "ok")
    return (
      <span className="badge good">
        <Icon name="ok" />
        {what} {photos ? "match their" : "matches its"} fingerprint on Solana
      </span>
    );
  if (check === "bad")
    return (
      <span className="badge bad">
        <Icon name="bad" />
        {what} {photos ? "do not match their" : "does not match its"}{" "}
        fingerprint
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
  const photos = meta.photos ?? [];
  const { check, states, note } = useMetadataCheck(
    account,
    kind,
    meta.status === "active" ? meta.description : null,
    photos
  );
  // Removed text: its photos stay until a moderator removes them too (each has its own state).
  if (meta.status === "removed")
    return (
      <>
        <div className="removed">
          <b>Removed by moderator.</b>
          {meta.removedReason ? ` Reason: ${meta.removedReason}.` : ""} The
          description was deleted. {removedWhat}
        </div>
        <Photos
          photos={photos}
          variant="strip"
          label={kind === "event" ? "Event" : "Session"}
        />
      </>
    );
  if (meta.status === "missing")
    return <p className="muted small">The description was not uploaded.</p>;
  return (
    <>
      {meta.description ? <p className="desc">{meta.description}</p> : null}
      <Photos
        photos={photos}
        variant="strip"
        states={check === "bad" ? states : undefined}
        label={kind === "event" ? "Event" : "Session"}
      />
      <span className="row">
        <FingerprintBadge check={check} photos={photos.length} />
        {check === "ok" && note && (
          <span className="badge warn">
            <Icon name="warn" />
            {note}
          </span>
        )}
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
    // Empty means no text and no photos (metadataHash("")).
    const empty =
      se.data.status === "active" &&
      !se.data.description &&
      !(se.data.photos ?? []).length;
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
