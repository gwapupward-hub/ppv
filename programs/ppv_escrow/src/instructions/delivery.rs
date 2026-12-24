use anchor_lang::prelude::*;

use crate::errors::EscrowError;
use crate::instructions::settlement_proof::load_core_commitment;
use crate::state::{AgreementTerms, EscrowAgreement, Proof};

/// Binds the seller's evidence to one delivery. Both delivery instructions call
/// this, so a whole agreement and a tranche are held to the same rule.
///
/// Returns the evidence, or `None` for an agreement that predates the rule and
/// presents none.
pub fn bind_delivery_evidence<'a, 'info>(
    evidence: &'a mut Option<Box<Account<'info, Proof>>>,
    core_proof: &Option<UncheckedAccount<'info>>,
    agreement: &EscrowAgreement,
    agreement_key: &Pubkey,
    milestone: u32,
    submission: u32,
) -> Result<Option<&'a Proof>> {
    match (evidence, core_proof) {
        (Some(proof), Some(core)) => {
            proof.require_deliverable(agreement, agreement_key, &load_core_commitment(core)?)?;
            proof.record_delivery(milestone, submission);
            Ok(Some(proof))
        }
        (None, None) if !agreement.requires_terms() => Ok(None),
        (Some(_), None) => err!(EscrowError::CoreProofRequired),
        _ => err!(EscrowError::EvidenceRequired),
    }
}

/// One delivery the buyer is answering.
#[derive(Clone, Copy)]
pub struct Delivery<'a> {
    pub agreement: &'a Pubkey,
    pub milestone: u32,
    pub submission: u32,
    pub delivered_at: i64,
}

/// The buyer may object until its review ends. After that it may still object
/// to a delivery whose evidence was refused in time or withdrawn: that delivery
/// can never be released, so the objection outruns no payment, and without it
/// the buyer would have no way to answer at all.
pub fn require_objection_open(
    terms: &AgreementTerms,
    delivery: Delivery,
    now: i64,
    evidence: Option<&Proof>,
    core_proof: &Option<UncheckedAccount>,
) -> Result<()> {
    let within_review = terms.require_review_open(delivery.delivered_at, now);
    match (within_review, evidence, core_proof) {
        (Ok(()), _, _) => Ok(()),
        (Err(_), Some(proof), Some(core)) => proof.require_release_impossible(
            delivery.agreement,
            delivery.milestone,
            delivery.submission,
            terms.review_deadline(delivery.delivered_at)?,
            &load_core_commitment(core)?,
        ),
        (Err(ended), _, _) => Err(ended),
    }
}

/// A rejection after the review is late, and a late one starts no clock on the
/// seller. It is not late when the buyer shows that the seller withdrew the
/// evidence of this delivery, whenever that happened: the seller must not be able
/// to end the buyer's way to a refund by taking back its own evidence.
pub fn is_rejection_late(
    terms: &AgreementTerms,
    delivery: Delivery,
    now: i64,
    evidence: Option<&Proof>,
    core_proof: &Option<UncheckedAccount>,
) -> Result<bool> {
    if now <= terms.review_deadline(delivery.delivered_at)? {
        return Ok(false);
    }
    match (evidence, core_proof) {
        (Some(proof), Some(core)) => Ok(!proof.is_withdrawn(
            delivery.agreement,
            delivery.milestone,
            delivery.submission,
            &load_core_commitment(core)?,
        )?),
        (Some(_), None) => err!(EscrowError::CoreProofRequired),
        (None, Some(_)) => err!(EscrowError::EvidenceRequired),
        (None, None) => Ok(true),
    }
}
