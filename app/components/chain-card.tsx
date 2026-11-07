"use client";
// The chain card of Explore: a recent review, checked in this browser (app/lib/explore-check.ts).
// Read once per review: one getMultipleAccounts, no retry and no refresh. The nodes light up in
// order only after the check has passed. Anything else leaves the card neutral, with no ✓.

import useSWR from "swr";
import { fetchRawMany } from "../lib/chain";
import { api, useRpc } from "../lib/client/api";
import { useReveal } from "../lib/client/use-reveal";
import { CHAIN_KINDS, checkRecentReview } from "../lib/explore-check";
import type { IndexData } from "../lib/server/index-data";
import type { ReviewView } from "../lib/server/reviews";
import { exploreReviews, newestFirst } from "../lib/view";
import { Icon, Stars } from "./ui";

const REVEAL_MS = 260;
const ONCE = {
  revalidateIfStale: false,
  revalidateOnFocus: false,
  revalidateOnReconnect: false,
  shouldRetryOnError: false,
};

export function ChainCard({
  index,
  indexFailed,
}: {
  index: IndexData | undefined;
  indexFailed: boolean;
}) {
  const rpc = useRpc();
  const newest = index && newestFirst(exploreReviews(index))[0]?.address;
  const check = useSWR(
    newest ? ["explore-check", newest] : null,
    () =>
      checkRecentReview(index!, {
        reviewsOfSession: async (session) =>
          (await api<{ reviews: ReviewView[] }>(`/api/reviews?session=${session}`))
            .reviews,
        accounts: (addresses) => fetchRawMany(rpc, addresses),
      }),
    ONCE
  );
  const passed = check.data ?? null;
  const shown = useReveal(passed, CHAIN_KINDS.length + 1, REVEAL_MS);
  const finished = !!passed && shown > CHAIN_KINDS.length;
  const noReviews = !!index && !newest;
  const neutral =
    indexFailed || noReviews || !!check.error || check.data === null;

  return (
    <section
      className={`chain-card${neutral ? " neutral" : ""}`}
      aria-label="One review, checked by your browser"
    >
      <div className="chain-head">
        <span>One review, checked by your browser</span>
        <span aria-live="polite">
          {finished ? (
            <span className="chain-status pass">{passed.summary}</span>
          ) : neutral ? (
            <span className="chain-status">Not checked</span>
          ) : (
            <span className="chain-status">Reading devnet…</span>
          )}
        </span>
      </div>
      <div className="chain-body">
        {CHAIN_KINDS.map((kind, i) => {
          const node = passed?.nodes[i];
          const lit = !!node && shown > i;
          return (
            <div key={kind} className={`chain-node${lit ? " lit" : ""}`}>
              <div className="chain-rail">
                <div className="chain-ring">{lit && <Icon name="ok" />}</div>
                {i < CHAIN_KINDS.length - 1 && (
                  <div className={`chain-line${shown > i + 1 && node ? " lit" : ""}`} />
                )}
              </div>
              <div className="chain-text">
                <div className="chain-meta">
                  <span>{kind}</span>
                  <span>{lit ? node.meta : ""}</span>
                </div>
                <div className="chain-title">
                  {lit ? (
                    <>
                      {node.rating !== undefined && <Stars value={node.rating} />}
                      {node.title}
                    </>
                  ) : (
                    <span aria-hidden="true">—</span>
                  )}
                </div>
              </div>
            </div>
          );
        })}
        <p className="chain-note">
          {finished
            ? "Five accounts read from devnet, fingerprint recomputed here. No trust in our server needed."
            : noReviews
              ? "No review to check yet."
              : neutral
                ? "The latest review did not pass every check just now. Open an event and press Verify on a review to see each step."
                : "Reading five accounts from devnet and recomputing the fingerprint here."}
        </p>
      </div>
    </section>
  );
}
