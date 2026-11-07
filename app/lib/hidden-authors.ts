// "Hide this author": the block the publisher policy asks for. A personal list, on this device only.
// Pure part, so that it can be tested. The React hook is in client/use-hidden-authors.ts.

export const HIDDEN_AUTHORS_KEY = "proofly-hidden-authors";

/** Whatever localStorage holds, as a list of strings. Anything else counts as an empty list. */
export function parseHiddenAuthors(raw: string | null): readonly string[] {
  if (!raw) return [];
  try {
    const list: unknown = JSON.parse(raw);
    return Array.isArray(list)
      ? list.filter((x): x is string => typeof x === "string")
      : [];
  } catch {
    return [];
  }
}

/** The list after one Hide or Unhide. */
export function toggleHiddenAuthor(
  list: readonly string[],
  author: string
): string[] {
  return list.includes(author)
    ? list.filter((a) => a !== author)
    : [...list, author];
}
