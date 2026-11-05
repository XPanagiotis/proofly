"use client";
// "Verify" on a review: every account is read straight from the RPC (not the /api/index cache),
// then app/lib/verify.ts recomputes the fingerprint (with the photo bytes downloaded and hashed
// here) and checks the chain step by step. Runs only while the panel is open.
// The tamper switch (F31) changes one letter of this panel's copy of the text before the hash: it
// re-runs only the check, not the RPC reads, and nothing leaves the browser.

import Link from "next/link";
import { useState } from "react";
import useSWR from "swr";
import type { Address } from "@solana/kit";
import { findCredentialPda, findReviewPda } from "../generated/reviews";
import { tryDecode } from "../lib/accounts";
import { fetchRawMany, readDecoded } from "../lib/chain";
import { useRpc } from "../lib/client/api";
import type { ReviewView } from "../lib/server/reviews";
import { tamperOneLetter } from "../lib/tamper";
import { type Step, type VerifyInput, verifyReview } from "../lib/verify";
import { fetchPhotoInputs } from "../lib/client/photo-fetch";
import { ExplorerLink, Icon } from "./ui";

function StepRow({ step }: { step: Step }) {
  return (
    <div className="step">
      <span className={`ic ${step.state}`} aria-hidden="true">
        <Icon name={step.state} />
      </span>
      <span className="step-title">
        <span className="sr-only">{step.state}: </span>
        {step.title}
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

export function VerifyPanel({ review }: { review: ReviewView }) {
  const rpc = useRpc();
  const [tamper, setTamper] = useState(false);
  const canTamper = review.status === "active" && review.text !== null;
  const tampered =
    tamper && canTamper ? tamperOneLetter(review.text!) : null;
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
    { revalidateOnFocus: false, keepPreviousData: true }
  );
  const data = steps.data;
  const error = input.error ?? steps.error;

  return (
    <div className="verify" aria-live="polite">
      <div className="verify-head">
        <span>Verify · read from RPC</span>
        {tampered && <span className="badge warn">Simulation</span>}
        {data && (
          <span
            className={data.some((s) => s.state === "bad") ? "fail" : "pass"}
          >
            {data.filter((s) => s.state === "ok").length}/{data.length}{" "}
            {data.some((s) => s.state === "bad") ? "fail" : "pass"}
          </span>
        )}
      </div>
      {error && (
        <p className="bad small">
          Could not read the accounts from Solana. Try again.
        </p>
      )}
      {!data && !error && (
        <p className="muted small">Reading the accounts from Solana…</p>
      )}
      {data?.map((s) => (
        <StepRow key={s.id} step={s} />
      ))}
      {data && (
        <ExplorerLink path={`/address/${review.address}`}>
          explorer.solana.com ↗
        </ExplorerLink>
      )}
      {data && canTamper && (
        <div className="tamper">
          <label>
            <input
              type="checkbox"
              role="switch"
              checked={tamper}
              onChange={(e) => setTamper(e.target.checked)}
            />
            <span>Simulate a server that changed one letter</span>
          </label>
          {tampered && (
            <p className="tamper-note">
              <span className="badge warn">Simulation</span> Only this
              panel&apos;s copy changed, in your browser, before the hash:{" "}
              {tampered.from ? (
                <>
                  letter {tampered.position}, &ldquo;{tampered.from}&rdquo; →
                  &ldquo;{tampered.to}&rdquo;
                </>
              ) : (
                <>a &ldquo;.&rdquo; added at the end</>
              )}
              . Nothing was sent to the server or to Solana. Turn it off to
              check the real text.
            </p>
          )}
        </div>
      )}
      {data && (
        <p className="muted small">
          This check runs in your browser, with accounts read from Solana
          devnet. The server can&apos;t say ✓: it can only hand over text that
          matches its fingerprint, or text that doesn&apos;t.
        </p>
      )}
    </div>
  );
}
