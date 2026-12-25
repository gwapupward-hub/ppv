use anchor_lang::prelude::*;

use crate::state::{AgreementState, RedeliveryLimit, SettlementPolicy};

#[event]
pub struct TermsProposed {
    pub agreement: Pubkey,
    pub terms: Pubkey,
    pub version: u32,
    pub delivery_deadline: i64,
    pub grace_seconds: i64,
    pub review_seconds: i64,
    pub settlement_policy: SettlementPolicy,
    pub redelivery: RedeliveryLimit,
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
    pub settlement_policy: SettlementPolicy,
    pub redelivery: RedeliveryLimit,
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
/// beside it for the money itself. `deliveries` is zero if nothing was ever
/// delivered; otherwise the last delivery was rejected and not answered in time,
/// which says nothing about whose fault that was.
#[event]
pub struct ObligationExpired {
    pub agreement: Pubkey,
    pub milestone: Option<Pubkey>,
    pub deliveries: u32,
    pub buyer: Pubkey,
    pub seller: Pubkey,
    pub amount: u64,
    pub effective_deadline: i64,
    pub executed_by: Pubkey,
    pub agreement_state: AgreementState,
    pub timestamp: i64,
}

/// The evidence a delivery claim rests on. `review_deadline` is set when silence
/// past it releases the payment.
#[event]
pub struct DeliveryRecorded {
    pub agreement: Pubkey,
    pub milestone: Option<Pubkey>,
    pub proof: Pubkey,
    pub core_proof: Pubkey,
    pub seller: Pubkey,
    pub submission: u32,
    pub review_deadline: Option<i64>,
    pub timestamp: i64,
}

/// A delivered obligation paid because its review period ended unanswered.
/// `SettlementExecuted` is emitted beside it for the money itself.
#[event]
pub struct ObligationReleased {
    pub agreement: Pubkey,
    pub milestone: Option<Pubkey>,
    pub proof: Pubkey,
    pub buyer: Pubkey,
    pub seller: Pubkey,
    pub amount: u64,
    pub review_deadline: i64,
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
