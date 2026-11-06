"use client";
// "Verify" on a review: every account is read straight from the RPC (not the /api/index cache),
// then app/lib/verify.ts recomputes the fingerprint (with the photo bytes downloaded and hashed
// here) and checks the chain step by step. Runs only while the panel is open.
// The tamper switch (F31) changes one letter of this panel's copy of the text before the hash: it
// re-runs only the check, not the RPC reads, and nothing leaves the browser.
// The rows appear in order only after the results exist; "Run again" replays that display and reads
// nothing (app/lib/client/use-reveal.ts). No ✓ is ever shown before its real result.

import Link from "next/link";
import { useId, useMemo, useState } from "react";
import useSWR from "swr";
import type { Address } from "@solana/kit";
import { findCredentialPda, findReviewPda } from "../generated/reviews";
import { tryDecode } from "../lib/accounts";
import { fetchRawMany, readDecoded } from "../lib/chain";
import { useRpc } from "../lib/client/api";
import type { ReviewView } from "../lib/server/reviews";
import type { Tampered } from "../lib/tamper";
import { type Step, type VerifyInput, verifyReview } from "../lib/verify";
import {
  NEUTRAL_LABEL,
  PLACEHOLDER_ROWS,
  type VerifyRow,
  verifyRow,
  verifySummary,
} from "../lib/verify-view";
import { fetchPhotoInputs } from "../lib/client/photo-fetch";
import { useReveal } from "../lib/client/use-reveal";
import { ExplorerLink, Icon } from "./ui";

/** One row every ~250 ms, once the results are in. Each check first shows as pending. */
const REVEAL_MS = 250;

/** The full explanation of a check, with its links: under "How each check works". */
function StepRow({ step, label }: { step: Step; label: string }) {
  return (
    <div className="step">
      <span className={`ic ${step.state}`} aria-hidden="true">
        <Icon name={step.state} />
      </span>
      <span className="step-title">
        <span className="sr-only">{step.state}: </span>
        {label}
      </span>
      <span className="step-body">
        <span>{step.body}</span>
        {step.hashes && (
          <span className="hashes">
            <span>on-chain</span>
            <code>{step.hashes.onchain.slice(0, 32)}…</code>
            {step.hashes.recomputed !== undefined && (
              <>
                <span>recomputed</span>
                <code
                  className={
                    step.hashes.recomputed === step.hashes.onchain ? "" : "bad"
                  }
                >
                  {step.hashes.recomputed.slice(0, 32)}…
                </code>
              </>
            )}
          </span>
        )}
        {((step.links && step.links.length > 0) || step.page) && (
          <span className="row">
            {step.page && (
              <Link href={step.page.href} className="linkish">
                {step.page.label}
              </Link>
            )}
            {step.links?.map((l) => (
              <ExplorerLink key={l.path} path={l.path}>
                {l.label} ↗
              </ExplorerLink>
            ))}
          </span>
        )}
      </span>
    </div>
  );
}

type Phase = "idle" | "pending" | "done";

function Row({
  phase,
  id,
  row,
}: {
  phase: Phase;
  id: VerifyRow["id"];
  row?: VerifyRow;
}) {
  const done = phase === "done" && row;
  return (
    <div className={`vrow ${phase}`}>
      <span className="vrow-ic" aria-hidden="true">
        {done ? (
          <span className={`ic ${row.state}`}>
            <Icon name={row.state} />
          </span>
        ) : (
          <span className="vrow-ring" />
        )}
      </span>
      <div className="vrow-body">
        <div className="vrow-line">
          <span className={done && row.state === "bad" ? "vrow-label bad" : "vrow-label"}>
            {done && <span className="sr-only">{row.state}: </span>}
            {done ? row.label : NEUTRAL_LABEL[id]}
          </span>
          {done &&
            row.right &&
            (row.right.path ? (
              <ExplorerLink path={row.right.path} className="vrow-addr link">
                {row.right.text}
              </ExplorerLink>
            ) : (
              <span className="vrow-addr">{row.right.text}</span>
            ))}
        </div>
        {done && row.note && <p className="vrow-note">{row.note}</p>}
        {done && row.hashes && (
          <div className={`vrow-hashes ${row.state}`}>
            <div>
              <span>on-chain</span>
              <span>{row.hashes.onchain}</span>
            </div>
            {row.hashes.recomputed !== undefined && (
              <div>
                <span>recomputed</span>
                <span>{row.hashes.recomputed}</span>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export function VerifyPanel({
  review,
  canTamper,
  tamper,
  tampered,
  onTamper,
}: {
  review: ReviewView;
  /** The card owns the switch: it also shows the changed letter inside the text. */
  canTamper: boolean;
  tamper: boolean;
  tampered: Tampered | null;
  onTamper: (on: boolean) => void;
}) {
  const rpc = useRpc();
  const labelId = useId();
  const [replays, setReplays] = useState(0);
  // 1. The accounts (RPC) and the photo bytes, once per open panel.
  const input = useSWR(
    ["verify", review.address, review.contentHash, review.status],
    async () => {
      const address = review.address as Address;
      // The photos are downloaded and hashed here, only now that the panel is open.
      const content = {
        ...review,
        photos: await fetchPhotoInputs(review.photos ?? []),
      };
      const r = await readDecoded(rpc, address, "review");
      if (!r)
        return {
          reviewAddress: address,
          expectedReviewPda: null,
          review: null,
          expectedCredentialPda: null,
          credential: null,
          session: null,
          event: null,
          issuer: null,
          content,
        } satisfies VerifyInput;
      const [[reviewPda], [credPda], [sRaw, cRaw, eRaw]] = await Promise.all([
        findReviewPda({ session: r.session, author: r.author }),
        findCredentialPda({ session: r.session, holder: r.author }),
        fetchRawMany(rpc, [r.session, r.credential, r.event]),
      ]);
      const session = tryDecode(sRaw, "session");
      const issuer = session
        ? await readDecoded(rpc, session.issuer, "issuer")
        : null;
      return {
        reviewAddress: address,
        expectedReviewPda: reviewPda,
        review: r,
        expectedCredentialPda: credPda,
        credential: tryDecode(cRaw, "credential"),
        session,
        event: tryDecode(eRaw, "event"),
        issuer,
        content,
      } satisfies VerifyInput;
    },
    { revalidateOnFocus: false }
  );
  // 2. The check, again whenever the switch flips: no new RPC read.
  const steps = useSWR(
    input.data
      ? ["verify-steps", review.address, review.contentHash, review.status, tampered?.text ?? null]
      : null,
    () =>
      verifyReview(
        tampered
          ? {
              ...input.data!,
              content: { ...input.data!.content, text: tampered.text },
            }
          : input.data!
      ),
    { revalidateOnFocus: false }
  );
  const data = steps.data;
  const error = input.error ?? steps.error;
  const authority = input.data?.issuer?.authority;

  // A new run for new results or for "Run again"; the results stay the same objects, nothing is read.
  const run = useMemo(() => (data ? { data, replays } : null), [data, replays]);
  // Before the answer: the rows this review will have, so the panel does not grow when it comes.
  const placeholders = (review.photos ?? []).length
    ? [...PLACEHOLDER_ROWS.slice(0, 2), "photos" as const, ...PLACEHOLDER_ROWS.slice(2)]
    : PLACEHOLDER_ROWS;
  const count = data?.length ?? placeholders.length;
  const shown = useReveal(run, count + 1, REVEAL_MS);
  const finished = !!data && shown > count;
  const summary = data && finished ? verifySummary(data) : null;
  const phase = (i: number): Phase =>
    !data || shown <= i ? "idle" : shown > i + 1 ? "done" : "pending";

  return (
    <section className="verify" aria-label="Verification">
      <div className="verify-head">
        <span>Verify · read from RPC</span>
        <span aria-live="polite">
          {summary ? (
            <span className={`verify-status ${summary.tone}`}>{summary.text}</span>
          ) : (
            !error && <span className="verify-checking">Checking…</span>
          )}
        </span>
      </div>
      {error ? (
        <p className="bad small">
          Could not read the accounts from Solana. Try again.
        </p>
      ) : data ? (
        data.map((s, i) => (
          <Row
            key={s.id}
            id={s.id}
            phase={phase(i)}
            row={verifyRow(s, authority)}
          />
        ))
      ) : (
        placeholders.map((id) => <Row key={id} id={id} phase="idle" />)
      )}
      {data && canTamper && (
        <div className="tamper">
          <span id={labelId} className="tamper-label">
            Simulate a server that changed one letter
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={tamper}
            aria-labelledby={labelId}
            className="tamper-switch"
            onClick={() => onTamper(!tamper)}
          >
            <span className="track">
              <span className="knob" />
            </span>
          </button>
        </div>
      )}
      {data && (
        <div className="verify-foot">
          <ExplorerLink path={`/address/${review.address}`} className="link">
            explorer.solana.com ↗
          </ExplorerLink>
          <button
            type="button"
            className="verify-again"
            disabled={!finished}
            onClick={() => setReplays((n) => n + 1)}
          >
            Run again
          </button>
        </div>
      )}
      {data && finished && (
        <details className="verify-more">
          <summary>How each check works</summary>
          <div className="verify-steps">
            {data.map((s) => (
              <StepRow key={s.id} step={s} label={verifyRow(s).label} />
            ))}
            <p className="muted small">
              This check runs in your browser, with accounts read from Solana
              devnet. The server can&apos;t say ✓: it can only hand over text
              that matches its fingerprint, or text that doesn&apos;t.
            </p>
          </div>
        </details>
      )}
    </section>
  );
}
