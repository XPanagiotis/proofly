"use client";
// Which "Write a review" buttons this wallet sees (flow Δ, step 1), and Withdraw for the author
// (flow Ζ). Only UI: the program checks credential, revocation, SelfReview and one review per
// session again on every transaction.

import { useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { useSWRConfig } from "swr";
import type { Address } from "@solana/kit";
import { getCloseReviewInstruction } from "../generated/reviews";
import { useWallet } from "../lib/wallet/context";
import { useSendTransaction } from "../lib/hooks/use-send-transaction";
import { addLocalEntry, useMyCredentials } from "../lib/client/api";
import { parseTransactionError } from "../lib/errors";
import { getExplorerUrl } from "../lib/explorer";
import type { ReviewView } from "../lib/server/reviews";
import {
  type IssuerDto,
  type MyCredential,
  type SessionDto,
  formatTime,
  reviewGate,
  sessionLabel,
} from "../lib/view";
import { Icon } from "./ui";
import { WalletButton } from "./wallet-button";

function WithdrawButton({ review }: { review: ReviewView }) {
  const { signer } = useWallet();
  const { send, isSending } = useSendTransaction();
  const { mutate } = useSWRConfig();
  const [confirming, setConfirming] = useState(false);

  async function withdraw() {
    if (!signer) return;
    try {
      const sig = await send({
        instructions: [
          getCloseReviewInstruction({
            review: review.address as Address,
            author: signer,
          }),
        ],
      });
      addLocalEntry({
        kind: "withdrawn",
        at: Date.now(),
        address: review.address,
        contentHash: review.contentHash,
      });
      void mutate((k) => typeof k === "string" && k.startsWith("/api/"));
      toast.success("Review withdrawn. The deposit is back in your wallet.", {
        description: (
          <a
            href={getExplorerUrl(`/tx/${sig}`)}
            target="_blank"
            rel="noopener noreferrer"
            className="underline"
          >
            View transaction
          </a>
        ),
      });
    } catch (e) {
      toast.error(parseTransactionError(e));
    } finally {
      setConfirming(false);
    }
  }

  if (!confirming)
    return (
      <button
        type="button"
        className="btn danger small"
        onClick={() => setConfirming(true)}
      >
        Withdraw
      </button>
    );
  return (
    <span className="row">
      <span className="small">Withdraw this review?</span>
      <button
        type="button"
        className="btn danger small"
        disabled={isSending}
        onClick={withdraw}
      >
        {isSending ? "Withdrawing…" : "Yes, withdraw"}
      </button>
      <button
        type="button"
        className="btn ghost small"
        disabled={isSending}
        onClick={() => setConfirming(false)}
      >
        Cancel
      </button>
    </span>
  );
}

export function ReviewGate({
  event,
  issuer,
  sessions,
  reviews,
  showLabels,
}: {
  event: Address;
  issuer: IssuerDto;
  sessions: SessionDto[];
  reviews: ReviewView[];
  showLabels: boolean;
}) {
  const { wallet } = useWallet();
  const me = wallet?.account.address;
  const creds = useMyCredentials(
    me,
    sessions.map((s) => s.address)
  );

  const mine = me ? reviews.filter((r) => r.author === me) : [];
  const credMap = new Map<string, MyCredential>(
    [...(creds.data ?? new Map()).entries()].map(([k, c]) => [
      k,
      { revoked: c.revoked, revokedAt: Number(c.revokedAt) },
    ])
  );
  const gate = reviewGate({
    wallet: me,
    issuer,
    sessions,
    creds: credMap,
    mine,
  });

  if (gate.kind === "connect")
    return (
      <div className="gate">
        <p>
          Only wallets with a participation credential from <b>{issuer.name}</b>{" "}
          for {showLabels ? "one of these sessions" : "this session"} can
          review.
        </p>
        <div>
          <WalletButton />
        </div>
      </div>
    );
  if (me && creds.isLoading)
    return (
      <div className="gate">
        <p className="muted small">Checking your credentials on Solana…</p>
      </div>
    );
  if (me && creds.error)
    return (
      <div className="gate">
        <p className="bad small">
          Could not read your credentials from Solana.
        </p>
        <div>
          <button
            type="button"
            className="btn small"
            onClick={() => void creds.mutate()}
          >
            Try again
          </button>
        </div>
      </div>
    );
  if (gate.kind === "issuer")
    return (
      <div className="gate locked">
        <p>
          <b>You issue this event.</b> Issuers can&apos;t review their own
          sessions. The program rejects it with SelfReview.
        </p>
      </div>
    );
  if (gate.kind === "no-credential")
    return (
      <div className="gate locked">
        <p>
          <b>You can&apos;t review this yet.</b> {issuer.name} gives a
          participation credential to people who attended a session. Your wallet
          doesn&apos;t have one, and the program rejects a review without it.
        </p>
      </div>
    );
  return (
    <div className="gate">
      {gate.rows.map((row) => (
        <div className="gate-row" key={row.session.address}>
          <span>
            <b>
              {showLabels
                ? sessionLabel(row.session, true) // labels only in a recurring event
                : "Your review"}
            </b>
          </span>
          {row.state === "write" && (
            <span className="row">
              <span className="badge good">
                <Icon name="ok" />
                Participant
              </span>
              <Link
                className="btn primary small"
                href={`/e/${event}/s/${row.session.address}/write`}
              >
                Write a review
              </Link>
            </span>
          )}
          {row.state === "revoked" && (
            <span className="badge warn">Credential revoked</span>
          )}
          {row.state === "reviewed" && (
            <span className="row">
              <span className="muted small">
                Reviewed {formatTime(row.review.createdAt)}
              </span>
              <WithdrawButton review={row.review as ReviewView} />
            </span>
          )}
        </div>
      ))}
    </div>
  );
}
