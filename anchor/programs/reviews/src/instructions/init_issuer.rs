use anchor_lang::prelude::*;

use crate::constants::*;
use crate::error::ReviewsError;
use crate::state::Issuer;

#[derive(Accounts)]
pub struct InitIssuer<'info> {
    // PDA ["issuer", creator]: one issuer per creator. A second call fails in the
    // System Program with "already in use".
    #[account(
        init,
        payer = creator,
        space = 8 + Issuer::INIT_SPACE,
        seeds = [ISSUER_SEED, creator.key().as_ref()],
        bump,
    )]
    pub issuer: Account<'info, Issuer>,
    #[account(mut)]
    pub creator: Signer<'info>,
    pub system_program: Program<'info, System>,
}

pub fn handle_init_issuer(ctx: Context<InitIssuer>, name: String) -> Result<()> {
    // String::len() counts UTF-8 bytes, not characters.
    require!(name.len() <= MAX_ISSUER_NAME, ReviewsError::NameTooLong);

    let issuer = &mut ctx.accounts.issuer;
    issuer.creator = ctx.accounts.creator.key();
    issuer.authority = ctx.accounts.creator.key();
    issuer.claim_signer = None;
    issuer.name = name;
    issuer.bump = ctx.bumps.issuer;
    Ok(())
}
