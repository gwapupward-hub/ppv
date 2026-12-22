use anchor_lang::prelude::*;

use crate::errors::EscrowError;
use crate::instructions::settlement_proof::load_core_commitment;
use crate::state::{EscrowAgreement, Proof};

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
