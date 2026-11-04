// Text limits shared by the browser forms and the server (docs/spec.md, "Αποτυπώματα και επαλήθευση").
// Characters are counted as Unicode code points after NFC, the same form that gets hashed.

export const MAX_REVIEW_CHARS = 1000;
export const MAX_DESCRIPTION_CHARS = 2000;

export function charCount(text: string): number {
  return [...text.normalize("NFC")].length;
}
