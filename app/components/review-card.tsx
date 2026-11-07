"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import useSWR from "swr";
import { contentHashFromDigests, fromHex, toHex } from "../lib/hash";
import { fetchPhotoInputs } from "../lib/client/photo-fetch";
import { useInView } from "../lib/client/use-in-view";
import {
  type PhotoState,
  photoDigests,
  photoNote,
  photoStates,
} from "../lib/photo-verify";
import { Photos } from "./photos";
import { type OnChain, hashChip, participantChip } from "../lib/card-checks";
import type { ExpertiseBadge } from "../lib/expertise";
import type { ReviewView } from "../lib/server/reviews";
import { tamperOneLetter } from "../lib/tamper";
import { reportReviewHref } from "../lib/site";
import { formatTime } from "../lib/view";
import { AddrLink, ExplorerLink, Icon, Stars } from "./ui";
import { VerifyPanel } from "./verify-panel";

type HashMatch = {
  /** hex of SHA-256(salt ‖ SHA-256(text) ‖ photo hashes), recomputed here */
  recomputed: string;
  states: PhotoState[];
  note: string | null;
};

/**
 * SHA-256(salt ‖ SHA-256(text) ‖ photo hashes) recomputed here; compared with the on-chain
 * content_hash by hashChip (app/lib/card-checks.ts). With photos, it runs only once the card is near the screen: the photo bytes are downloaded
 * and hashed then, not for every card at load.
 */
function useHashMatch(r: ReviewView, visible: boolean): HashMatch | undefined {
  const photos = r.photos ?? [];
  const ready = r.status === "active" && r.text !== null && !!r.salt;
  const { data } = useSWR(
    ready && (photos.length === 0 || visible)
      ? [
          "hash",
          r.address,
          r.contentHash,
          r.salt,
          r.text,
          photos.map((p) => `${p.sha256}:${p.status}:${p.url}`).join(","),
        ]
      : null,
    async () => {
      const inputs = await fetchPhotoInputs(photos);
      const hash = await contentHashFromDigests(
        fromHex(r.salt!),
        r.text!,
        photoDigests(inputs)
      );
      const states = photoStates(inputs);
      return { recomputed: toHex(hash), states, note: photoNote(states) };
    },
    { revalidateOnFocus: false }
  );
  return data;
}

export function ReviewCard({
  review: r,
  sessionTag,
  issuerName,
  chain,
  expertise = [],
  authorHidden,
  onToggleHide,
}: {
  review: ReviewView;
  sessionTag?: string;
  issuerName: string;
  /** This review's account and its credential, read from the RPC. */
  chain: OnChain;
  /** The author's unrevoked expertise (F27), from /api/index. */
  expertise?: ExpertiseBadge[];
  /** Hidden on this device, and shown because the reader asked to see hidden authors. */
  authorHidden: boolean;
  onToggleHide: () => void;
}) {
  const [open, setOpen] = useState(false);
  // F31: a simulation in this browser only. It changes what this card shows and what the panel
  // hashes, never the review. Closing the panel ends it.
  const [tamper, setTamper] = useState(false);
  const canTamper = r.status === "active" && r.text !== null;
  const tampered = open && tamper && canTamper ? tamperOneLetter(r.text!) : null;
  const ref = useRef<HTMLElement>(null);
  const visible = useInView(ref, (r.photos ?? []).length > 0);
  const match = useHashMatch(r, visible);
  const hash = hashChip(match?.recomputed, r.contentHash, chain);
  const participant = participantChip(r, chain);
  const hashOk = hash === "verified" || hash === "unchecked";

  return (
    <article className="rev" ref={ref}>
      <div className="rev-top">
        <AddrLink address={r.author} />
        <span className="rev-date">{formatTime(r.createdAt)}</span>
      </div>
      <span className="row">
        <Stars value={r.rating} />
        {sessionTag && <span className="sess-tag">{sessionTag}</span>}
      </span>
      {r.status === "active" && r.text !== null && (
        <p className="rev-text">
          {tampered ? (
            <>
              {r.text.slice(0, tampered.at)}
              <mark className="tamper-mark">{tampered.to}</mark>
              {r.text.slice(tampered.at + tampered.from.length)}
            </>
          ) : (
            r.text
          )}
        </p>
      )}
      {tampered && (
        <div className="tamper-note" role="status">
          SIMULATION ·{" "}
          {tampered.from
            ? `letter ${tampered.position} changed`
            : `a “.” added at the end`}{" "}
          in your browser only. Nothing was sent anywhere.
        </div>
      )}
      {r.status === "active" && (
        <Photos
          photos={r.photos ?? []}
          variant="thumbs"
          states={hash === "bad" ? match?.states : undefined}
          label="Review"
        />
      )}
      {r.status === "removed" && (
        <div className="removed">
          <b>Removed by moderator.</b>
          {r.removedReason ? ` Reason: ${r.removedReason}.` : ""} The text, its
          salt and its photos were deleted. The on-chain record stays: author,
          credential, rating and fingerprint. The rating still counts.
        </div>
      )}
      {r.status === "missing" && (
        <p className="muted small">Text not stored on the server yet.</p>
      )}
      <div className="rev-meta">
        {participant === "verified" && (
          <span className="badge good">
            <Icon name="ok" />
            Participant · {issuerName}
          </span>
        )}
        {participant === "unchecked" && (
          <span
            className="badge"
            title="Solana could not be read just now, so this is the server's word only. Open Verify."
          >
            Participant · {issuerName} · not checked
          </span>
        )}
        {participant === "warn" && (
          <span className="badge warn">
            <Icon name="warn" />
            Revoked after this review was written
          </span>
        )}
        {expertise.map((x) => (
          <span key={x.credential} className="badge exp">
            Expertise · {x.topic} · L{x.level} ·{" "}
            <Link href={`/i/${x.issuer}`} className="linkish">
              {x.issuerName}
            </Link>
          </span>
        ))}
        {hash === "verified" && (
          <span className="badge good">
            <Icon name="ok" />
            Hash
          </span>
        )}
        {hash === "unchecked" && (
          <span
            className="badge"
            title="Matches the hash the server sent; Solana could not be read just now. Open Verify."
          >
            Hash · not checked
          </span>
        )}
        {hashOk && match?.note && (
          <span className="badge warn">
            <Icon name="warn" />
            {match.note}
          </span>
        )}
        {hash === "bad" && (
          <span className="badge bad">
            <Icon name="bad" />
            {(r.photos ?? []).length
              ? "Text or photos do not match the hash"
              : "Text does not match its hash"}
          </span>
        )}
      </div>
      <div className="rev-actions">
        <button
          type="button"
          className="btn small"
          aria-expanded={open}
          onClick={() => {
            setOpen(!open);
            setTamper(false);
          }}
        >
          {open ? "Hide check" : "Verify"}
        </button>
        <ExplorerLink
          path={`/address/${r.address}`}
          className="btn ghost small"
        >
          Explorer ↗
        </ExplorerLink>
        <a href={reportReviewHref(r.address)} className="btn ghost small">
          Report
        </a>
        <button
          type="button"
          className="btn ghost small"
          onClick={onToggleHide}
        >
          {authorHidden ? "Unhide this author" : "Hide this author"}
        </button>
      </div>
      {open && (
        <VerifyPanel
          review={r}
          canTamper={canTamper}
          tamper={tamper}
          tampered={tampered}
          onTamper={setTamper}
        />
      )}
    </article>
  );
}
