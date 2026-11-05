// Verification of one review, in the reader's browser (docs/spec.md, flow Ε and "Αποτυπώματα και
// επαλήθευση"). Input: accounts read straight from the RPC (decoded only if owner = reviews program
// and the discriminator matches) and the text + salt from the server. The server cannot say ✓:
// it can only hand over content that matches or does not.
// Pure; PDAs are passed in so tests need no network.

import type { Address } from "@solana/kit";
import { CredentialKind } from "../generated/reviews";
import type { AccountData } from "./accounts";
import { contentHashFromDigests, fromHex, toHex } from "./hash";
import {
  type PhotoInput,
  photoDigests,
  photoNote,
  photoStates,
} from "./photo-verify";
import { formatTime } from "./view";

export type StepState = "ok" | "bad" | "warn" | "na";
export type StepId =
  "review" | "content" | "photos" | "credential" | "not-issuer" | "issuer";

export type Step = {
  id: StepId;
  state: StepState;
  title: string;
  body: string;
  /** recomputed is absent when there is nothing to compare (removed or missing content). */
  hashes?: { onchain: string; recomputed?: string };
  links?: { label: string; path: string }[];
  /** A page of this site, e.g. the issuer page. */
  page?: { label: string; href: string };
};

export type VerifyInput = {
  reviewAddress: Address;
  /** PDA ["review", review.session, review.author] */
  expectedReviewPda: Address | null;
  review: AccountData<"review"> | null;
  /** PDA ["credential", review.session, review.author, Participation] */
  expectedCredentialPda: Address | null;
  credential: AccountData<"credential"> | null;
  session: AccountData<"session"> | null;
  event: AccountData<"event"> | null;
  issuer: AccountData<"issuer"> | null;
  /** From the server. status "active" carries text + salt. */
  content: {
    status: "active" | "removed" | "missing";
    text: string | null;
    salt: string | null;
    removedReason?: string | null;
    /** The photos of the current content_hash, each hashed here if downloaded. */
    photos?: PhotoInput[];
  };
};

const addr = (path: string, label: string) => ({ label, path });

export async function verifyReview(v: VerifyInput): Promise<Step[]> {
  const { review: r } = v;
  if (!r || v.expectedReviewPda !== v.reviewAddress) {
    return [
      {
        id: "review",
        state: "bad",
        title: "Review account exists",
        body: !r
          ? "No review account of the reviews program at this address. It may have been withdrawn."
          : 'The address is not the PDA ["review", session, author].',
        links: [addr(`/address/${v.reviewAddress}`, "Review")],
      },
    ];
  }
  const steps: Step[] = [
    {
      id: "review",
      state: "ok",
      title: "Review account exists",
      body: `At the PDA ["review", session, author], owned by the reviews program. Rating ${r.rating} / 5${v.content.status === "removed" ? ", which still counts in the averages" : ""}.`,
      links: [addr(`/address/${v.reviewAddress}`, "Review")],
    },
  ];

  // 2. content fingerprint
  const onchain = toHex(new Uint8Array(r.contentHash));
  const c = v.content;
  const photos = c.photos ?? [];
  if (c.status === "active" && c.text !== null && c.salt) {
    let recomputed = "";
    try {
      const salt = fromHex(c.salt);
      if (salt.length !== 16) throw new Error("salt");
      recomputed = toHex(
        await contentHashFromDigests(salt, c.text, photoDigests(photos))
      );
    } catch {
      recomputed = "(invalid salt)";
    }
    const ok = recomputed === onchain;
    const formula = photos.length
      ? `SHA-256(salt ‖ SHA-256(text) ‖ ${photos.length} photo ${photos.length === 1 ? "hash" : "hashes"})`
      : "SHA-256(salt ‖ SHA-256(text))";
    steps.push({
      id: "content",
      state: ok ? "ok" : "bad",
      title: "Content matches its fingerprint",
      body: ok
        ? `${formula}, recomputed here, equals the content_hash on Solana.`
        : photos.length
          ? "The text or the photos shown are not the ones that were signed."
          : "The text shown is not the text that was signed.",
      hashes: { onchain, recomputed },
    });
    if (photos.length) {
      const states = photoStates(photos);
      const checked = states.filter((s) => s === "ok").length;
      const note = photoNote(states);
      steps.push({
        id: "photos",
        state: !ok || states.includes("bad") ? "bad" : note ? "warn" : "ok",
        title: "Photos",
        body: !ok
          ? "At least one photo or the text does not match the fingerprint."
          : `${checked} of ${photos.length} downloaded and hashed in this browser.${note ? ` ${note}: its declared hash stood in, so the text still checks out.` : ""}`,
      });
    }
  } else {
    steps.push(
      c.status === "removed"
        ? {
            id: "content",
            state: "na",
            title: "Removed by moderator",
            body: `${c.removedReason ? `Reason: ${c.removedReason}. ` : ""}The text and salt were deleted together, so there is nothing to compare. The fingerprint stays on Solana, and so do the author, the credential and the rating.`,
            hashes: { onchain },
          }
        : {
            id: "content",
            state: "na",
            title: "Content fingerprint",
            body: "The server has no text for this review, so there is nothing to compare. Everything else still checks out.",
            hashes: { onchain },
          }
    );
  }

  // 3. credential: the author's participation credential for this session
  const cred = v.credential;
  const credLinks = [addr(`/address/${r.credential}`, "Credential")];
  const credOk =
    !!cred &&
    r.credential === v.expectedCredentialPda &&
    cred.holder === r.author &&
    cred.scope === r.session &&
    cred.kind === CredentialKind.Participation &&
    !!v.session &&
    cred.issuer === v.session.issuer;
  if (!credOk) {
    steps.push({
      id: "credential",
      state: "bad",
      title: "Author attended this session",
      body: !cred
        ? "No participation credential at the address the review points to."
        : "The credential is not the author's participation credential for this session.",
      links: credLinks,
    });
  } else if (cred.revoked) {
    // write_review rejects a revoked credential, so any revocation came after the review.
    steps.push({
      id: "credential",
      state: "warn",
      title: "Revoked after this review was written",
      body: `The review was written with a valid participation credential. The issuer revoked it on ${formatTime(Number(cred.revokedAt))}.`,
      links: credLinks,
    });
  } else {
    steps.push({
      id: "credential",
      state: "ok",
      title: "Author attended this session",
      body: "Participation credential: holder = author, same session, not revoked.",
      links: credLinks,
    });
  }

  // 4. not the issuer
  const iss = v.issuer;
  const self =
    !!iss &&
    (r.author === iss.authority ||
      (iss.claimSigner.__option === "Some" &&
        r.author === iss.claimSigner.value));
  steps.push({
    id: "not-issuer",
    state: !iss ? "bad" : self ? "bad" : "ok",
    title: "Author is not the issuer",
    body: !iss
      ? "Issuer account not found."
      : self
        ? "The author is the issuer's authority or claim signer."
        : "author ≠ authority and ≠ claim signer.",
  });

  // 5. the chain review → session → event → issuer holds together
  const s = v.session;
  const e = v.event;
  const chainOk =
    !!s && !!e && !!iss && r.event === s.event && e.issuer === s.issuer;
  steps.push({
    id: "issuer",
    state: chainOk ? "ok" : "bad",
    title: "Issuer",
    body: chainOk
      ? `${iss!.name} · authority ${iss!.authority}`
      : "The review, session, event and issuer accounts do not belong together.",
    page:
      chainOk && s
        ? { label: `${iss!.name} on Proofly`, href: `/i/${s.issuer}` }
        : undefined,
    links: s
      ? [
          addr(`/address/${r.session}`, "Session"),
          addr(`/address/${r.event}`, "Event"),
          addr(`/address/${s.issuer}`, "Issuer"),
        ]
      : [],
  });
  return steps;
}
