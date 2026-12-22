use anchor_lang::prelude::*;

use crate::state::AgreementState;

#[event]
pub struct TermsProposed {
    pub agreement: Pubkey,
    pub terms: Pubkey,
    pub version: u32,
    pub delivery_deadline: i64,
    pub grace_seconds: i64,
    pub review_seconds: i64,
    pub timestamp: i64,
}

#[event]
pub struct TermsAccepted {
    pub agreement: Pubkey,
    pub terms: Pubkey,
    pub version: u32,
    pub delivery_deadline: i64,
    pub grace_seconds: i64,
    pub review_seconds: i64,
    pub accepted_by: Pubkey,
    pub timestamp: i64,
}

#[event]
pub struct ExtensionProposed {
    pub agreement: Pubkey,
    pub terms: Pubkey,
    pub version: u32,
    pub proposed_grace_seconds: i64,
    pub timestamp: i64,
}

/// An unmet obligation returned to the buyer. `RefundExecuted` is emitted
/// beside it for the money itself.
#[event]
pub struct ObligationExpired {
    pub agreement: Pubkey,
    pub milestone: Option<Pubkey>,
    pub buyer: Pubkey,
    pub seller: Pubkey,
    pub amount: u64,
    pub effective_deadline: i64,
    pub executed_by: Pubkey,
    pub agreement_state: AgreementState,
    pub timestamp: i64,
}

/// What a tranche approval was bound to.
#[event]
pub struct MilestoneApprovalBound {
    pub agreement: Pubkey,
    pub milestone: Pubkey,
    pub submission: u32,
    pub amount: u64,
    pub recipient: Pubkey,
    pub proof: Option<Pubkey>,
    pub timestamp: i64,
}
