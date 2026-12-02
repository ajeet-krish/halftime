use anchor_lang::prelude::*;

use crate::{constants::CHAIN_HEAD_SEED, error::ErrorCode, state::ChainHead};

#[derive(Accounts)]
pub struct Initialize<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,
    #[account(
        init_if_needed,
        payer = authority,
        space = 8 + 32 + 8 + 32,
        seeds = [CHAIN_HEAD_SEED],
        bump
    )]
    pub chain_head: Account<'info, ChainHead>,
    pub system_program: Program<'info, System>,
}

pub fn handle_initialize(ctx: Context<Initialize>) -> Result<()> {
    require!(
        ctx.accounts.chain_head.authority == Pubkey::default(),
        ErrorCode::AlreadyInitialized,
    );

    ctx.accounts.chain_head.authority = ctx.accounts.authority.key();
    ctx.accounts.chain_head.count = 0;
    ctx.accounts.chain_head.last_hash = [0u8; 32];
    Ok(())
}
