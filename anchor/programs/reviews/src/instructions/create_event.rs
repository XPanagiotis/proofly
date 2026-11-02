use anchor_lang::prelude::*;

use crate::constants::*;
use crate::error::ReviewsError;
use crate::state::{Event, EventKind, Issuer};

#[derive(Accounts)]
#[instruction(event_id: u64)]
pub struct CreateEvent<'info> {
    #[account(
        seeds = [ISSUER_SEED, issuer.creator.as_ref()],
        bump = issuer.bump,
        has_one = authority,
    )]
    pub issuer: Account<'info, Issuer>,
    // PDA ["event", issuer, event_id]: one event per (issuer, event_id).
    #[account(
        init,
        payer = authority,
        space = 8 + Event::INIT_SPACE,
        seeds = [EVENT_SEED, issuer.key().as_ref(), &event_id.to_le_bytes()],
        bump,
    )]
    pub event: Account<'info, Event>,
    #[account(mut)]
    pub authority: Signer<'info>,
    pub system_program: Program<'info, System>,
}

pub fn handle_create_event(
    ctx: Context<CreateEvent>,
    event_id: u64,
    kind: EventKind,
    name: String,
    metadata_hash: [u8; 32],
    recurring: bool,
) -> Result<()> {
    require!(name.len() <= MAX_EVENT_NAME, ReviewsError::NameTooLong);

    let event = &mut ctx.accounts.event;
    event.issuer = ctx.accounts.issuer.key();
    event.event_id = event_id;
    event.kind = kind;
    event.recurring = recurring;
    event.name = name;
    event.metadata_hash = metadata_hash;
    event.bump = ctx.bumps.event;
    Ok(())
}
