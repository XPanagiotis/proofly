use anchor_lang::prelude::*;

use crate::constants::*;
use crate::error::ReviewsError;
use crate::state::{Credential, CredentialKind, Issuer, Review, Session};

// The chain of checks: author → credential (seeds bind it to session and author)
// → session → issuer (has_one). Every link is verified, so the issuer that
// SelfReview reads is necessarily the issuer of this session.
#[derive(Accounts)]
pub struct WriteReview<'info> {
    #[account(
        seeds = [ISSUER_SEED, issuer.creator.as_ref()],
        bump = issuer.bump,
    )]
    pub issuer: Account<'info, Issuer>,
    // THE BINDING: session.issuer == issuer.key(). Without it, the caller could
    // pass any other issuer and SelfReview would compare against the wrong
    // authority and claim signer.
    #[account(has_one = issuer @ ReviewsError::SessionIssuerMismatch)]
    pub session: Account<'info, Session>,
    // Participation credential of this author for this session.
    // Missing → AccountNotInitialized. Another session or another holder → ConstraintSeeds.
    // Seeds are checked before the raw constraint.
    #[account(
        seeds = [
            CREDENTIAL_SEED,
            session.key().as_ref(),
            author.key().as_ref(),
            &CredentialKind::Participation.seed(),
        ],
        bump = credential.bump,
        constraint = !credential.revoked @ ReviewsError::CredentialRevoked,
    )]
    pub credential: Account<'info, Credential>,
    // PDA ["review", session, author]: one review per (session, author).
    // A second review fails in the System Program with "already in use".
    #[account(
        init,
        payer = author,
        space = 8 + Review::INIT_SPACE,
        seeds = [REVIEW_SEED, session.key().as_ref(), author.key().as_ref()],
        bump,
    )]
    pub review: Account<'info, Review>,
    // No self-review: the author is neither the authority nor the current claim signer.
    #[account(
        mut,
        constraint = author.key() != issuer.authority
            && Some(author.key()) != issuer.claim_signer
            @ ReviewsError::SelfReview,
    )]
    pub author: Signer<'info>,
    pub system_program: Program<'info, System>,
}

pub fn handle_write_review(
    ctx: Context<WriteReview>,
    content_hash: [u8; 32],
    rating: u8,
) -> Result<()> {
    require!((1..=5).contains(&rating), ReviewsError::InvalidRating);

    let session = &ctx.accounts.session;
    let review = &mut ctx.accounts.review;
    review.author = ctx.accounts.author.key();
    review.session = session.key();
    review.event = session.event; // review.event == session.event by construction
    review.credential = ctx.accounts.credential.key();
    review.content_hash = content_hash;
    review.rating = rating;
    review.created_at = Clock::get()?.unix_timestamp;
    review.bump = ctx.bumps.review;
    Ok(())
}
