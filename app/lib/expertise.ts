// Expertise badges next to a review (F27, decision Α4: display only). Data from /api/index (cached
// 10 s): the expertise credentials and topics are read once by the server, not one RPC read per
// review card. Pure.

import type { Address } from "@solana/kit";
import type { IndexData } from "./server/index-data";

export type ExpertiseBadge = {
  credential: Address;
  topic: string;
  level: number;
  issuer: Address;
  issuerName: string;
};

/**
 * The holder's expertise that is not revoked, with its topic and issuer. Highest level first, then
 * by topic name. A credential whose topic or issuer is missing from the index is left out.
 */
export function expertiseOf(
  index: Pick<IndexData, "issuers" | "topics" | "expertise"> | undefined,
  holder: string
): ExpertiseBadge[] {
  if (!index?.expertise?.length) return [];
  const topics = new Map((index.topics ?? []).map((t) => [t.address, t]));
  const issuers = new Map(index.issuers.map((i) => [i.address, i]));
  const out: ExpertiseBadge[] = [];
  for (const c of index.expertise) {
    if (c.holder !== holder || c.revoked) continue;
    const topic = topics.get(c.topic);
    const issuer = issuers.get(c.issuer);
    if (!topic || !issuer || topic.issuer !== c.issuer) continue;
    out.push({
      credential: c.address,
      topic: topic.name,
      level: c.level,
      issuer: c.issuer,
      issuerName: issuer.name,
    });
  }
  return out.sort(
    (a, b) => b.level - a.level || a.topic.localeCompare(b.topic)
  );
}

/** The topic name of an expertise credential, for the profile. */
export function topicName(
  index: Pick<IndexData, "topics"> | undefined,
  topic: string
): string | undefined {
  return index?.topics?.find((t) => t.address === topic)?.name;
}
