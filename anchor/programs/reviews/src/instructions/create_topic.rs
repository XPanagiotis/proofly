use anchor_lang::prelude::*;

use crate::constants::*;
use crate::error::ReviewsError;
use crate::state::{Issuer, Topic};

#[derive(Accounts)]
#[instruction(topic_id: u64)]
pub struct CreateTopic<'info> {
    #[account(
        seeds = [ISSUER_SEED, issuer.creator.as_ref()],
        bump = issuer.bump,
        has_one = authority,
    )]
    pub issuer: Account<'info, Issuer>,
    // PDA ["topic", issuer, topic_id]: one topic per (issuer, topic_id).
    #[account(
        init,
        payer = authority,
        space = 8 + Topic::INIT_SPACE,
        seeds = [TOPIC_SEED, issuer.key().as_ref(), &topic_id.to_le_bytes()],
        bump,
    )]
    pub topic: Account<'info, Topic>,
    #[account(mut)]
    pub authority: Signer<'info>,
    pub system_program: Program<'info, System>,
}

pub fn handle_create_topic(ctx: Context<CreateTopic>, topic_id: u64, name: String) -> Result<()> {
    require!(name.len() <= MAX_TOPIC_NAME, ReviewsError::NameTooLong);

    let topic = &mut ctx.accounts.topic;
    topic.issuer = ctx.accounts.issuer.key();
    topic.topic_id = topic_id;
    topic.name = name;
    topic.bump = ctx.bumps.topic;
    Ok(())
}
