use anchor_lang::prelude::*;

use crate::constants::*;
use crate::state::Issuer;

#[derive(Accounts)]
pub struct SetClaimSigner<'info> {
    #[account(
        mut,
        seeds = [ISSUER_SEED, issuer.creator.as_ref()],
        bump = issuer.bump,
        has_one = authority,
    )]
    pub issuer: Account<'info, Issuer>,
    pub authority: Signer<'info>,
}

/// Some(key) authorizes a claim signer (Participation only, checked in issue_credential).
/// None revokes it immediately.
pub fn handle_set_claim_signer(
    ctx: Context<SetClaimSigner>,
    claim_signer: Option<Pubkey>,
) -> Result<()> {
    ctx.accounts.issuer.claim_signer = claim_signer;
    Ok(())
}
