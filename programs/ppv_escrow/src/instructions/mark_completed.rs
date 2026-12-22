use anchor_lang::prelude::*;

use crate::constants::{AGREEMENT_SEED, TERMS_SEED};
use crate::errors::EscrowError;
use crate::events::{DeliveryRecorded, WorkCompleted};
use crate::instructions::delivery::bind_delivery_evidence;
use crate::state::{AgreementTerms, EscrowAgreement, Proof, WHOLE_AGREEMENT};

/// Completion moves no money. Keeping it separate from settlement is what
/// leaves room for approvals, proofs, dispute windows, and milestone
/// verification without rewriting the custody path.
#[event_cpi]
#[derive(Accounts)]
pub struct MarkCompleted<'info> {
    pub seller: Signer<'info>,
    #[account(
        mut,
        seeds = [
            AGREEMENT_SEED,
            agreement.creator.as_ref(),
            &agreement.agreement_id.to_le_bytes()
        ],
        bump = agreement.bump,
    )]
    pub agreement: Account<'info, EscrowAgreement>,
    #[account(seeds = [TERMS_SEED, agreement.key().as_ref()], bump = terms.bump)]
    pub terms: Option<Account<'info, AgreementTerms>>,
    /// The seller's evidence of the delivery. Optional only for agreements that
    /// predate the requirement.
    #[account(mut)]
    pub evidence: Option<Box<Account<'info, Proof>>>,
    /// CHECK: validated in `bind_delivery_evidence`.
    pub core_proof: Option<UncheckedAccount<'info>>,
}

pub fn handle_mark_completed(ctx: Context<MarkCompleted>) -> Result<()> {
    let seller = ctx.accounts.seller.key();
    ctx.accounts.agreement.require_completable(&seller)?;

    let now = Clock::get()?.unix_timestamp;
    let mut review_deadline = None;
    if ctx.accounts.agreement.requires_terms() {
        let terms = ctx
            .accounts
            .terms
            .as_ref()
            .ok_or(EscrowError::TermsRequired)?;
        require!(terms.is_accepted(), EscrowError::TermsNotAccepted);
        terms.require_window_open(terms.delivery_deadline, now)?;
        if terms.releases_after_review() {
            review_deadline = Some(terms.review_deadline(now)?);
        }
    }
    let agreement_key = ctx.accounts.agreement.key();
    let evidence = bind_delivery_evidence(
        &mut ctx.accounts.evidence,
        &ctx.accounts.core_proof,
        &ctx.accounts.agreement,
        &agreement_key,
        WHOLE_AGREEMENT,
        1,
    )?
    .map(|proof| proof.core_proof);
    let agreement = &mut ctx.accounts.agreement;
    let previous_state = agreement.record_completed(now);

    if let (Some(core_proof), Some(proof)) = (evidence, ctx.accounts.evidence.as_ref()) {
        emit_cpi!(DeliveryRecorded {
            agreement: agreement_key,
            milestone: None,
            proof: proof.key(),
            core_proof,
            seller,
            submission: 1,
            review_deadline,
            timestamp: now,
        });
    }
    emit_cpi!(WorkCompleted {
        agreement: agreement.key(),
        creator: agreement.creator,
        counterparty: agreement.counterparty,
        actor: seller,
        previous_state,
        new_state: agreement.state,
        timestamp: now,
    });

    Ok(())
}
