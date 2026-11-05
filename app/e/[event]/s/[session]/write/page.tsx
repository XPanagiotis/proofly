"use client";
// Flow Δ: rating + text → salt and fingerprint in this browser → the wallet signs
// write_review(content_hash, rating) → text + salt go to the server. Text and salt sit in the
// outbox (localStorage) from before the transaction until the server accepts them.

import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { toast } from "sonner";
import { useSWRConfig } from "swr";
import type { Address, Instruction, TransactionSigner } from "@solana/kit";
import {
  findCredentialPda,
  findReviewPda,
  getWriteReviewInstructionAsync,
} from "../../../../../generated/reviews";
import { newReviewSalt, reviewHash, toHex } from "../../../../../lib/hash";
import { MAX_REVIEW_CHARS, charCount } from "../../../../../lib/text";
import { useWallet } from "../../../../../lib/wallet/context";
import { useSendTransaction } from "../../../../../lib/hooks/use-send-transaction";
import {
  addLocalEntry,
  useIndex,
  useMyCredentials,
  useReviews,
} from "../../../../../lib/client/api";
import {
  queueReviewText,
  removeQueued,
  sendEntry,
} from "../../../../../lib/client/outbox";
import { parseTransactionError } from "../../../../../lib/errors";
import {
  type SessionDto,
  isIssuerKey,
  sessionLabel,
} from "../../../../../lib/view";
import type { OutboxEntry } from "../../../../../lib/outbox";
import { ReviewGate } from "../../../../../components/review-gate";
import {
  Back,
  ExplorerLink,
  Icon,
  LoadError,
  Loading,
} from "../../../../../components/ui";

type Done = {
  signature: string;
  stored: "yes" | "retrying" | "failed";
  error?: string;
  review: string;
};

export default function WritePage() {
  const params = useParams<{ event: string; session: string }>();
  const index = useIndex();
  const { wallet, signer } = useWallet();
  const me = wallet?.account.address;
  const { reviews } = useReviews({ session: params.session });
  const creds = useMyCredentials(me, [params.session as Address]);
  const { send, isSending } = useSendTransaction();
  const { mutate } = useSWRConfig();

  const [rating, setRating] = useState(0);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [done, setDone] = useState<Done | null>(null);

  if (index.error && !index.data) return <LoadError error={index.error} />;
  if (!index.data) return <Loading what="session" />;
  const session = index.data.sessions.find((s) => s.address === params.session);
  const event = index.data.events.find((e) => e.address === session?.event);
  const issuer = index.data.issuers.find((i) => i.address === event?.issuer);
  if (!session || !event || !issuer || event.address !== params.event)
    return (
      <>
        <Back href={`/e/${params.event}`} label="Event" />
        <p className="empty">No session of this event at this address.</p>
      </>
    );

  const back = event.recurring
    ? `/e/${event.address}/s/${session.address}`
    : `/e/${event.address}`;

  if (done)
    return (
      <div className="focus">
        <Back href={back} label={event.name} />
        <div className="success">
          <b>Your review is on Solana.</b>
          <span className="small">
            Fingerprint and rating are signed by your wallet.{" "}
            <ExplorerLink path={`/tx/${done.signature}`}>
              View transaction ↗
            </ExplorerLink>
          </span>
          {done.stored === "yes" && (
            <span className="small">
              The text is stored on the server. It may take a few seconds to
              appear in every list.
            </span>
          )}
          {done.stored === "retrying" && (
            <span className="small">
              The server didn&apos;t take the text yet ({done.error}). It stays
              in this browser and is sent again automatically.
            </span>
          )}
          {done.stored === "failed" && (
            <span className="small bad">
              The server refused the text: {done.error}
            </span>
          )}
          <Link className="btn primary" href={back}>
            See your review
          </Link>
        </div>
      </div>
    );

  const myReview = reviews?.find((r) => r.author === me);
  const cred = creds.data?.get(session.address as Address);
  const canWrite =
    !!me &&
    !!signer &&
    !isIssuerKey(issuer, me) &&
    !!cred &&
    !cred.revoked &&
    !myReview;
  if (me && (creds.isLoading || !reviews))
    return <Loading what="your credential" />;
  if (!canWrite)
    return (
      <div className="focus">
        <Back href={back} label={event.name} />
        <ReviewGate
          event={event.address}
          issuer={issuer}
          sessions={[session]}
          reviews={reviews ?? []}
          showLabels={false}
        />
      </div>
    );

  const count = charCount(text);
  const tooLong = count > MAX_REVIEW_CHARS;

  async function submit() {
    if (!signer || !me || !session || !event || !rating || tooLong) return;
    try {
      const signature = await publish({
        signer,
        me,
        session,
        event: event.address,
        rating,
        text,
        send,
        onStep: setBusy,
      });
      setBusy("Sending the text to the server…");
      const { result, error } = await sendEntry(signature.entry);
      void mutate((k) => typeof k === "string" && k.startsWith("/api/"));
      setDone({
        signature: signature.signature,
        review: signature.entry.review,
        stored:
          result === "done" ? "yes" : result === "keep" ? "retrying" : "failed",
        error,
      });
    } catch (e) {
      toast.error(parseTransactionError(e));
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="focus">
      <Back href={back} label={event.name} />
      <div className="scr-head">
        <h2>Review {event.name}</h2>
        <p className="sub">
          {sessionLabel(session, event.recurring)} ·{" "}
          <span className="badge good">
            <Icon name="ok" />
            Participant
          </span>{" "}
          credential from {issuer.name}
        </p>
      </div>
      <div className="field">
        <span className="flabel" id="rating-l">
          Rating
        </span>
        <div className="rating" role="radiogroup" aria-labelledby="rating-l">
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              type="button"
              key={n}
              className={`starbtn${rating >= n ? " on" : ""}`}
              role="radio"
              aria-checked={rating === n}
              aria-label={`${n} star${n > 1 ? "s" : ""}`}
              onClick={() => setRating(n)}
            >
              ★
            </button>
          ))}
        </div>
      </div>
      <div className="field">
        <label className="flabel" htmlFor="rtext">
          Your review
        </label>
        <textarea
          id="rtext"
          className="input"
          rows={6}
          placeholder="What was it like? Be specific."
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <span className={`counter${tooLong ? " bad" : ""}`}>
          {count} / {MAX_REVIEW_CHARS}
        </span>
      </div>
      <div className="where">
        <div>
          <span className="lbl">On Solana</span>
          <span>
            Fingerprint, rating, your wallet, your credential, the session, the
            time
          </span>
        </div>
        <div>
          <span className="lbl">On the server</span>
          <span>The text and a random salt. Can be removed.</span>
        </div>
      </div>
      <p className="muted small">
        Cost: a network fee of 0.000005 SOL and a deposit of about 0.00155 SOL,
        returned if you withdraw the review.
      </p>
      <button
        type="button"
        className="btn primary wide"
        disabled={!rating || tooLong || !!busy || isSending}
        onClick={submit}
      >
        {busy ?? "Sign and publish"}
      </button>
      {!rating && <p className="muted small">Pick a rating to continue.</p>}
    </div>
  );
}

/** Fingerprint, write_review, and the local copy shown until /api/index catches up. */
async function publish(a: {
  signer: TransactionSigner;
  me: Address;
  session: SessionDto;
  event: string;
  rating: number;
  text: string;
  send: (x: { instructions: readonly Instruction[] }) => Promise<string>;
  onStep: (s: string) => void;
}): Promise<{ signature: string; entry: OutboxEntry }> {
  const salt = newReviewSalt();
  const saltHex = toHex(salt);
  const [[reviewPda], [credPda]] = await Promise.all([
    findReviewPda({ session: a.session.address, author: a.me }),
    findCredentialPda({ session: a.session.address, holder: a.me }),
  ]);
  const entry = {
    review: reviewPda,
    text: a.text,
    salt: saltHex,
    at: Date.now(),
  };
  a.onStep("Computing the fingerprint…");
  const hash = await reviewHash(salt, a.text);
  const ix = await getWriteReviewInstructionAsync({
    issuer: a.session.issuer,
    session: a.session.address,
    author: a.signer,
    contentHash: hash,
    rating: a.rating,
  });
  queueReviewText(entry); // before signing: the text must survive a closed tab
  let signature: string;
  try {
    a.onStep("Approve the transaction in your wallet…");
    signature = await a.send({ instructions: [ix] });
  } catch (e) {
    removeQueued(reviewPda);
    throw e;
  }
  addLocalEntry({
    kind: "written",
    at: Date.now(),
    review: {
      address: reviewPda,
      author: a.me,
      session: a.session.address,
      event: a.event as Address,
      credential: credPda,
      contentHash: toHex(hash),
      rating: a.rating,
      createdAt: Math.floor(Date.now() / 1000),
      status: "active",
      text: a.text,
      salt: saltHex,
      removedReason: null,
      photos: [],
    },
  });
  return { signature, entry };
}
