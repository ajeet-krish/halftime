use anchor_lang::prelude::*;

#[error_code]
pub enum ErrorCode {
    #[msg("Chain head account is already initialized")]
    AlreadyInitialized,
    #[msg("Only the chain head authority can append records")]
    UnauthorizedSigner,
}
