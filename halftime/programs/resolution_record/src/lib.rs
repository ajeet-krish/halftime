pub mod constants;
pub mod error;
pub mod instructions;
pub mod state;

use anchor_lang::prelude::*;

pub use constants::*;
pub use instructions::*;
pub use state::*;

declare_id!("3C8fSj3r2PsrNs7c62LkypaWrSc5qBJ4EkPVgoDGJoWF");

#[program]
pub mod resolution_record {
    use super::*;

    pub fn initialize(ctx: Context<Initialize>) -> Result<()> {
        crate::instructions::initialize::handle_initialize(ctx)
    }

    pub fn append_record(ctx: Context<AppendRecord>, record_hash: [u8; 32]) -> Result<()> {
        crate::instructions::append_record::handle_append_record(ctx, record_hash)
    }
}
