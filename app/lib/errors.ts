import {
  isSolanaError,
  SOLANA_ERROR__INSTRUCTION_ERROR__CUSTOM,
} from "@solana/kit";
import {
  getReviewsErrorMessage,
  REVIEWS_ERROR__NAME_TOO_LONG,
  REVIEWS_ERROR__NOT_RECURRING,
  REVIEWS_ERROR__INVALID_WINDOW,
  REVIEWS_ERROR__INVALID_CAP,
  REVIEWS_ERROR__EVENT_ISSUER_MISMATCH,
  REVIEWS_ERROR__UNAUTHORIZED_ISSUER,
  REVIEWS_ERROR__SESSION_ISSUER_MISMATCH,
  REVIEWS_ERROR__CLAIM_WINDOW_CLOSED,
  REVIEWS_ERROR__SESSION_FULL,
  REVIEWS_ERROR__CREDENTIAL_REVOKED,
  REVIEWS_ERROR__INVALID_RATING,
  REVIEWS_ERROR__SELF_REVIEW,
  REVIEWS_ERROR__INVALID_LEVEL,
  type ReviewsError,
} from "../generated/reviews";

const REVIEWS_ERROR_CODES: Record<number, ReviewsError> = {
  [REVIEWS_ERROR__NAME_TOO_LONG]: REVIEWS_ERROR__NAME_TOO_LONG,
  [REVIEWS_ERROR__NOT_RECURRING]: REVIEWS_ERROR__NOT_RECURRING,
  [REVIEWS_ERROR__INVALID_WINDOW]: REVIEWS_ERROR__INVALID_WINDOW,
  [REVIEWS_ERROR__INVALID_CAP]: REVIEWS_ERROR__INVALID_CAP,
  [REVIEWS_ERROR__EVENT_ISSUER_MISMATCH]: REVIEWS_ERROR__EVENT_ISSUER_MISMATCH,
  [REVIEWS_ERROR__UNAUTHORIZED_ISSUER]: REVIEWS_ERROR__UNAUTHORIZED_ISSUER,
  [REVIEWS_ERROR__SESSION_ISSUER_MISMATCH]:
    REVIEWS_ERROR__SESSION_ISSUER_MISMATCH,
  [REVIEWS_ERROR__CLAIM_WINDOW_CLOSED]: REVIEWS_ERROR__CLAIM_WINDOW_CLOSED,
  [REVIEWS_ERROR__SESSION_FULL]: REVIEWS_ERROR__SESSION_FULL,
  [REVIEWS_ERROR__CREDENTIAL_REVOKED]: REVIEWS_ERROR__CREDENTIAL_REVOKED,
  [REVIEWS_ERROR__INVALID_RATING]: REVIEWS_ERROR__INVALID_RATING,
  [REVIEWS_ERROR__SELF_REVIEW]: REVIEWS_ERROR__SELF_REVIEW,
  [REVIEWS_ERROR__INVALID_LEVEL]: REVIEWS_ERROR__INVALID_LEVEL,
};

export function parseTransactionError(err: unknown): string {
  // Wallet rejection (comes from wallet-standard, not a SolanaError)
  if (err instanceof Error && err.message.includes("User rejected")) {
    return "Transaction was rejected by the wallet.";
  }

  // Anchor custom program errors — use the Codama-generated error messages
  if (
    isSolanaError(err, SOLANA_ERROR__INSTRUCTION_ERROR__CUSTOM) &&
    typeof err.context?.code === "number"
  ) {
    const reviewsError = REVIEWS_ERROR_CODES[err.context.code];
    if (reviewsError !== undefined) {
      return getReviewsErrorMessage(reviewsError);
    }
  }

  // For all other errors, kit's SolanaError already has readable messages.
  // Walk the cause chain to find the deepest message.
  const message = getDeepestMessage(err);
  return message.length > 200 ? `${message.slice(0, 200)}...` : message;
}

function getDeepestMessage(err: unknown): string {
  let deepest = err instanceof Error ? err.message : String(err);
  let current: unknown = err;

  while (current instanceof Error && current.cause) {
    current = current.cause;
    if (current instanceof Error) {
      deepest = current.message;
    }
  }

  return deepest;
}
