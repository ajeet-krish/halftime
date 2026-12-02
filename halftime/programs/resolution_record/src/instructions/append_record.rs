use anchor_lang::prelude::*;

use crate::{constants::CHAIN_HEAD_SEED, error::ErrorCode, state::ChainHead};

#[derive(Accounts)]
pub struct AppendRecord<'info> {
    #[account(mut, seeds = [CHAIN_HEAD_SEED], bump)]
    pub chain_head: Account<'info, ChainHead>,
    pub authority: Signer<'info>,
}

pub fn handle_append_record(ctx: Context<AppendRecord>, record_hash: [u8; 32]) -> Result<()> {
    require_keys_eq!(
        ctx.accounts.chain_head.authority,
        ctx.accounts.authority.key(),
        ErrorCode::UnauthorizedSigner,
    );

    ctx.accounts.chain_head.count += 1;
    ctx.accounts.chain_head.last_hash = record_hash;
    Ok(())
}
