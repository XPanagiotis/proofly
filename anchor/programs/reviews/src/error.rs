use anchor_lang::prelude::*;

// The order is locked: each variant's code is 6000 + its index.
// Append new variants at the end only.
#[error_code]
pub enum ReviewsError {
    #[msg("Name or place is too long")]
    NameTooLong, // 6000
    #[msg("Event is not recurring: only session 1 is allowed")]
    NotRecurring, // 6001
    #[msg("Claim window must satisfy claim_start < claim_end <= claim_start + 7 days")]
    InvalidWindow, // 6002
    #[msg("max_participants must be between 1 and 1000")]
    InvalidCap, // 6003
    #[msg("Event does not belong to this issuer")]
    EventIssuerMismatch, // 6004
    #[msg("Signer is neither the issuer authority nor its claim signer")]
    UnauthorizedIssuer, // 6005
    #[msg("Session does not belong to this issuer")]
    SessionIssuerMismatch, // 6006
    #[msg("Claim window is closed")]
    ClaimWindowClosed, // 6007
    #[msg("Session is full")]
    SessionFull, // 6008
    #[msg("Credential is revoked")]
    CredentialRevoked, // 6009
    #[msg("Rating must be between 1 and 5")]
    InvalidRating, // 6010
    #[msg("Issuer authority or claim signer cannot review their own session")]
    SelfReview, // 6011
    #[msg("Expertise level must be between 1 and 3")]
    InvalidLevel, // 6012
}
