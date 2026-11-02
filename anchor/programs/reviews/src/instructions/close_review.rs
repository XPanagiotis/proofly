use anchor_lang::prelude::*;

use crate::constants::*;
use crate::state::Review;

#[derive(Accounts)]
pub struct CloseReview<'info> {
    // Seeds use the signer as author, so someone else's review fails with
    // ConstraintSeeds (seeds are checked before has_one). The deposit returns
    // to the author, who may then write a new review for the same session (A5).
    #[account(
        mut,
        seeds = [REVIEW_SEED, review.session.as_ref(), author.key().as_ref()],
        bump = review.bump,
        has_one = author,
        close = author,
    )]
    pub review: Account<'info, Review>,
    #[account(mut)]
    pub author: Signer<'info>,
}

pub fn handle_close_review(_ctx: Context<CloseReview>) -> Result<()> {
    Ok(())
}
