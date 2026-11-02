pub mod constants;
pub mod error;
pub mod instructions;
pub mod state;

use anchor_lang::prelude::*;

pub use constants::*;
pub use instructions::*;
pub use state::*;

#[cfg(test)]
mod tests;

declare_id!("H9EN3buevcZxGkbfTBwUxtM4u7JGRB1vassBSRA9MBNf");

#[program]
pub mod reviews {
    use super::*;

    pub fn init_issuer(ctx: Context<InitIssuer>, name: String) -> Result<()> {
        handle_init_issuer(ctx, name)
    }

    pub fn set_claim_signer(ctx: Context<SetClaimSigner>, claim_signer: Option<Pubkey>) -> Result<()> {
        handle_set_claim_signer(ctx, claim_signer)
    }

    pub fn create_event(
        ctx: Context<CreateEvent>,
        event_id: u64,
        kind: EventKind,
        name: String,
        metadata_hash: [u8; 32],
        recurring: bool,
    ) -> Result<()> {
        handle_create_event(ctx, event_id, kind, name, metadata_hash, recurring)
    }
}
