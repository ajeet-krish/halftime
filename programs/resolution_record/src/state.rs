use anchor_lang::prelude::*;

#[account]
pub struct ChainHead {
    pub authority: Pubkey,
    pub count: u64,
    pub last_hash: [u8; 32],
}
