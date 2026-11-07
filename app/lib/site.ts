// Contact details of Proofly, in one place. Pure module: the footer, /terms, /privacy and the
// Report button all read from here.

/** Named as data controller on /privacy. */
export const DATA_CONTROLLER = "Xenos Panagiotis";

/** Support and report inbox. The dApp Store portal asks for the same address. */
export const SUPPORT_EMAIL = "xenospanagiotis3@gmail.com";

export const SUPPORT_HREF = `mailto:${SUPPORT_EMAIL}`;

/** Date shown on /terms and /privacy. Change it when their text changes. */
export const LEGAL_UPDATED = "7 November 2026";

/** A prefilled email that reports one review, by its on-chain address. No route, nothing stored. */
export function reportReviewHref(review: string): string {
  const subject = `Report review ${review}`;
  const body = `Review address: ${review}\n\nWhy this review breaks the content rules:\n`;
  return `${SUPPORT_HREF}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
