"use client";

import { useState } from "react";
import useSWR from "swr";
import { CredentialKind } from "../generated/reviews";
import { fromHex, reviewHash, toHex } from "../lib/hash";
import type { CredentialAccount } from "../lib/chain";
import type { ReviewView } from "../lib/server/reviews";
import { formatTime } from "../lib/view";
import { AddrLink, ExplorerLink, Icon, Stars } from "./ui";
import { VerifyPanel } from "./verify-panel";

/** reviewHash(salt, text) recomputed here, against the content_hash of the list. */
function useHashMatch(r: ReviewView): boolean | undefined {
  const { data } = useSWR(
    r.status === "active" && r.text !== null && r.salt
      ? ["hash", r.address, r.contentHash, r.salt, r.text]
      : null,
    async () =>
      toHex(await reviewHash(fromHex(r.salt!), r.text!)) === r.contentHash
  );
  return data;
}

export function ReviewCard({
  review: r,
  sessionTag,
  issuerName,
  credential,
}: {
  review: ReviewView;
  sessionTag?: string;
  issuerName: string;
  credential: CredentialAccount | undefined;
}) {
  const [open, setOpen] = useState(false);
  const hashOk = useHashMatch(r);
  const credOk =
    !!credential &&
    credential.holder === r.author &&
    credential.scope === r.session &&
    credential.kind === CredentialKind.Participation;

  return (
    <article className="rev">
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
      {r.status === "removed" && (
        <div className="removed">
          <b>Text removed by moderator.</b>
          {r.removedReason ? ` Reason: ${r.removedReason}.` : ""} The rating
          still counts, and the on-chain record stays: author, credential,
          rating and time.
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
            Credential revoked after this review
          </span>
        )}
        {hashOk === true && (
          <span className="badge good">
            <Icon name="ok" />
            Hash
          </span>
        )}
        {hashOk === false && (
          <span className="badge bad">
            <Icon name="bad" />
            Text does not match its hash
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
