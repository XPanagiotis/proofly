// What the verify panel shows for the steps of app/lib/verify.ts: short labels, the address on the
// right of each row and the header. Pure, and only presentation: the checks stay in verify.ts, and
// every word here follows a step's real state. A row says "matches" only if the step is "ok".

import type { Step, StepId, StepState } from "./verify";
import { short } from "./view";

/** The rows of the usual check, for the panel before the RPC answers: names only, no result. */
export const PLACEHOLDER_ROWS: StepId[] = [
  "review",
  "content",
  "credential",
  "not-issuer",
  "issuer",
];

/** What a row says while its result is not on screen yet. */
export const NEUTRAL_LABEL: Record<StepId, string> = {
  review: "review",
  content: "fingerprint",
  photos: "photos",
  credential: "credential",
  "not-issuer": "author",
  issuer: "session → event → issuer",
};

function label(step: Step): string {
  const { id, state } = step;
  const ok = state === "ok";
  switch (id) {
    case "review":
      return ok ? "review exists on-chain" : "review not found on-chain";
    case "content":
      if (state === "na") return step.title.toLowerCase();
      return ok ? "fingerprint matches" : "fingerprint does not match";
    case "photos":
      if (state === "warn") return "photos partly checked";
      return ok ? "photos match" : "photos not confirmed";
    case "credential":
      if (state === "warn") return step.title.toLowerCase();
      return ok ? "credential valid · same session" : "credential not valid";
    case "not-issuer":
      return ok ? "author is not the issuer" : "author check failed";
    case "issuer":
      return ok ? "session → event → issuer" : "session → event → issuer broken";
  }
}

const addressOf = (path: string | undefined) =>
  path?.startsWith("/address/") ? path.slice("/address/".length) : undefined;

function right(
  step: Step,
  authority: string | undefined
): VerifyRow["right"] {
  const account = (a: string | undefined) =>
    a ? { text: short(a), path: `/address/${a}` } : undefined;
  switch (step.id) {
    case "review":
    case "credential":
      return account(addressOf(step.links?.[0]?.path));
    case "content":
      return step.state === "ok" && step.hashes
        ? { text: `sha-256 ${short(step.hashes.onchain)}` }
        : undefined;
    case "not-issuer":
      return step.state === "ok" ? account(authority) : undefined;
    case "issuer":
      return account(addressOf(step.links?.at(-1)?.path));
    default:
      return undefined;
  }
}

const shortHash = (h: string) => (/^[0-9a-f]+$/.test(h) ? short(h) : h);

export type VerifyRow = {
  id: StepId;
  state: StepState;
  label: string;
  /** Short address (a link to the Explorer when it has a path) or hash. */
  right?: { text: string; path?: string };
  /** Why, in words, for anything that is not a plain pass. */
  note?: string;
  /** Under the row when there is no pass to show: the hash on-chain and, if any, the recomputed one. */
  hashes?: { onchain: string; recomputed?: string };
};

/** `authority`: of the issuer read from the RPC, shown on the "not the issuer" row. */
export function verifyRow(step: Step, authority?: string): VerifyRow {
  const pass = step.state === "ok";
  return {
    id: step.id,
    state: step.state,
    label: label(step),
    right: right(step, authority),
    note: pass ? undefined : step.body,
    hashes:
      !pass && step.hashes
        ? {
            onchain: shortHash(step.hashes.onchain),
            recomputed:
              step.hashes.recomputed === undefined
                ? undefined
                : shortHash(step.hashes.recomputed),
          }
        : undefined,
  };
}

export type VerifySummary = { text: string; tone: "pass" | "fail" | "warn" };

/** "5/5 pass", "4/5 · 1 fail". Only a full pass gets the cyan tone. */
export function verifySummary(steps: readonly Step[]): VerifySummary {
  const count = (s: StepState) => steps.filter((x) => x.state === s).length;
  const score = `${count("ok")}/${steps.length}`;
  if (count("bad")) return { text: `${score} · ${count("bad")} fail`, tone: "fail" };
  if (count("warn"))
    return { text: `${score} · ${count("warn")} warning`, tone: "warn" };
  if (count("na")) return { text: `${score} · ${count("na")} n/a`, tone: "warn" };
  return { text: `${score} pass`, tone: "pass" };
}
