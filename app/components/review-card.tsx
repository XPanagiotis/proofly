"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import useSWR from "swr";
import { CredentialKind } from "../generated/reviews";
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
import type { CredentialAccount } from "../lib/chain";
import type { ExpertiseBadge } from "../lib/expertise";
import type { ReviewView } from "../lib/server/reviews";
import { formatTime } from "../lib/view";
import { AddrLink, ExplorerLink, Icon, Stars } from "./ui";
import { VerifyPanel } from "./verify-panel";

type HashMatch = { ok: boolean; states: PhotoState[]; note: string | null };

/**
 * SHA-256(salt ‖ SHA-256(text) ‖ photo hashes) recomputed here, against the content_hash of the
 * list. With photos, it runs only once the card is near the screen: the photo bytes are downloaded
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
      return {
        ok: toHex(hash) === r.contentHash,
        states,
        note: photoNote(states),
      };
    },
    { revalidateOnFocus: false }
  );
  return data;
}

export function ReviewCard({
  review: r,
  sessionTag,
  issuerName,
  credential,
  expertise = [],
}: {
  review: ReviewView;
  sessionTag?: string;
  issuerName: string;
  credential: CredentialAccount | undefined;
  /** The author's unrevoked expertise (F27), from /api/index. */
  expertise?: ExpertiseBadge[];
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLElement>(null);
  const visible = useInView(ref, (r.photos ?? []).length > 0);
  const match = useHashMatch(r, visible);
  const hashOk = match?.ok;
  const credOk =
    !!credential &&
    credential.holder === r.author &&
    credential.scope === r.session &&
    credential.kind === CredentialKind.Participation;

  return (
    <article className="rev" ref={ref}>
      <div className="rev-top">
        <span className="row">
          <Stars value={r.rating} />
          {sessionTag && <span className="sess-tag">{sessionTag}</span>}
        </span>
        <span className="rev-date">{formatTime(r.createdAt)}</span>
      </div>
      {r.status === "active" && r.text !== null && (
        <p className="rev-text">{r.text}</p>
      )}
      {r.status === "active" && (
        <Photos
          photos={r.photos ?? []}
          variant="thumbs"
          states={match?.ok ? undefined : match?.states}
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
        <AddrLink address={r.author} />
        {credOk && !credential.revoked && (
          <span className="badge good">
            <Icon name="ok" />
            Participant · {issuerName}
          </span>
        )}
        {credOk && credential.revoked && (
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
        {hashOk === true && (
          <span className="badge good">
            <Icon name="ok" />
            Hash
          </span>
        )}
        {hashOk === true && match?.note && (
          <span className="badge warn">
            <Icon name="warn" />
            {match.note}
          </span>
        )}
        {hashOk === false && (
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
          onClick={() => setOpen(!open)}
        >
          {open ? "Hide check" : "Verify"}
        </button>
        <ExplorerLink
          path={`/address/${r.address}`}
          className="btn ghost small"
        >
          Explorer ↗
        </ExplorerLink>
      </div>
      {open && <VerifyPanel review={r} />}
    </article>
  );
}
