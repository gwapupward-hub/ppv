use anchor_lang::prelude::*;

/// Who may pause from now on. Naming someone else does not end or extend a
/// pause, nor the wait before the next one.
#[event]
pub struct PauseAuthoritySet {
    pub authority: Pubkey,
    pub set_by: Pubkey,
    pub timestamp: i64,
}

/// New agreements and deposits are refused through `paused_until`. Nothing else
/// changes, and nothing is emitted when it ends, because nothing happens then.
#[event]
pub struct IngressPaused {
    pub authority: Pubkey,
    pub paused_until: i64,
    pub timestamp: i64,
}
