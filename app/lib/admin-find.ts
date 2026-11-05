// /admin: "Paste a link or address" → which event to open, and which item to scroll to.
// Accepts a Proofly link (/e/<event>, /e/<event>/s/<session>, …/write, /issue/s/<session>/qr, with
// or without the origin) or a bare address of an event, a session or a review. Pure (tested).
import type { IndexData } from "./server/index-data";

export type FindResult = { event: string; target: string };

const ADDRESS = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

export function findInIndex(raw: string, index: IndexData): FindResult | null {
  let s = raw.trim();
  if (!s) return null;
  try {
    if (/^https?:\/\//i.test(s)) s = new URL(s).pathname;
  } catch {
    return null;
  }
  const parts = s.split(/[/?#]/).filter(Boolean);
  // the most specific address in the path wins: session after event
  const candidates = parts.filter((p) => ADDRESS.test(p)).reverse();
  for (const c of candidates) {
    const review = index.reviews.find((r) => r.address === c);
    if (review) return { event: review.event, target: review.address };
    const session = index.sessions.find((x) => x.address === c);
    if (session) return { event: session.event, target: session.address };
    const event = index.events.find((e) => e.address === c);
    if (event) return { event: event.address, target: event.address };
  }
  return null;
}
