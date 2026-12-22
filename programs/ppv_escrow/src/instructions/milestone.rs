use anchor_lang::prelude::*;
use anchor_spl::token::{Mint, Token, TokenAccount};

use crate::constants::{
    AGREEMENT_SEED, MILESTONE_SEED, TERMS_SEED, VAULT_AUTHORITY_SEED, VAULT_TOKEN_SEED,
};
use crate::errors::EscrowError;
use crate::events::{
    DeliveryRecorded, MilestoneApprovalBound, MilestoneApproved, MilestoneCreated,
    MilestoneRejected, MilestoneSettled, MilestoneSubmitted, SettlementExecuted,
};
use crate::instructions::custody::pay_out_of_vault;
use crate::instructions::delivery::{bind_delivery_evidence, require_objection_open, Delivery};
use crate::instructions::settlement_proof::require_cited_proof;
use crate::state::{
    AgreementTerms, EscrowAgreement, Milestone, Proof, MAX_HORIZON_SECONDS,
    MILESTONE_SCHEMA_VERSION,
};

#[event_cpi]
#[derive(Accounts)]
pub struct CreateMilestone<'info> {
    #[account(mut)]
    pub creator: Signer<'info>,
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
    /// As with proofs, the index comes from the agreement's own counter, so the
    /// schedule is dense and ordered and no client can leave a gap.
    #[account(
        init,
        payer = creator,
        space = 8 + Milestone::INIT_SPACE,
        seeds = [
            MILESTONE_SEED,
            agreement.key().as_ref(),
            &agreement.milestone_count.to_le_bytes()
        ],
        bump
    )]
    pub milestone: Account<'info, Milestone>,
    pub system_program: Program<'info, System>,
    /// The seller accepts one date, so no tranche may fall due before it.
    #[account(seeds = [TERMS_SEED, agreement.key().as_ref()], bump = terms.bump)]
    pub terms: Account<'info, AgreementTerms>,
}

pub fn handle_create_milestone(
    ctx: Context<CreateMilestone>,
    amount: u64,
    terms_hash: [u8; 32],
    delivery_deadline: i64,
) -> Result<()> {
    let creator = ctx.accounts.creator.key();
    ctx.accounts
        .agreement
        .require_milestone_creatable(&creator)?;
    require!(amount > 0, EscrowError::InvalidMilestoneAmount);
    require!(
        terms_hash.iter().any(|byte| *byte != 0),
        EscrowError::InvalidTermsHash
    );

    let now = Clock::get()?.unix_timestamp;
    require!(
        delivery_deadline >= ctx.accounts.terms.delivery_deadline
            && delivery_deadline > now
            && delivery_deadline.saturating_sub(now) <= MAX_HORIZON_SECONDS,
        EscrowError::InvalidDeadline
    );
    let agreement_key = ctx.accounts.agreement.key();
    let milestone_index = ctx.accounts.agreement.record_milestone(amount)?;

    let milestone = &mut ctx.accounts.milestone;
    milestone.schema_version = MILESTONE_SCHEMA_VERSION;
    milestone.bump = ctx.bumps.milestone;
    milestone.agreement = agreement_key;
    milestone.milestone_index = milestone_index;
    milestone.amount = amount;
    milestone.terms_hash = terms_hash;
    milestone.state = crate::state::MilestoneState::Pending;
    milestone.proof = Pubkey::default();
    milestone.created_at = now;
    milestone.submitted_at = 0;
    milestone.approved_at = 0;
    milestone.settled_at = 0;
    milestone.submission_count = 0;
    milestone.delivery_deadline = delivery_deadline;
    milestone.reserved = [0; 20];

    let milestone_key = milestone.key();
    let agreement = &ctx.accounts.agreement;

    emit_cpi!(MilestoneCreated {
        agreement: agreement_key,
        milestone: milestone_key,
        creator: agreement.creator,
        counterparty: agreement.counterparty,
        milestone_index,
        amount,
        terms_hash,
        agreement_state: agreement.state,
        timestamp: now,
    });

    Ok(())
}

/// Submission moves a milestone and binds the seller's evidence to it.
#[event_cpi]
#[derive(Accounts)]
pub struct SubmitMilestone<'info> {
    pub signer: Signer<'info>,
    #[account(
        seeds = [
            AGREEMENT_SEED,
            agreement.creator.as_ref(),
            &agreement.agreement_id.to_le_bytes()
        ],
        bump = agreement.bump,
    )]
    pub agreement: Box<Account<'info, EscrowAgreement>>,
    #[account(
        mut,
        seeds = [
            MILESTONE_SEED,
            agreement.key().as_ref(),
            &milestone.milestone_index.to_le_bytes()
        ],
        bump = milestone.bump,
    )]
    pub milestone: Box<Account<'info, Milestone>>,
    #[account(seeds = [TERMS_SEED, agreement.key().as_ref()], bump = terms.bump)]
    pub terms: Option<Account<'info, AgreementTerms>>,
    /// The seller's evidence of this submission. Optional only for agreements
    /// that predate the requirement.
    #[account(mut)]
    pub evidence: Option<Box<Account<'info, Proof>>>,
    /// CHECK: validated in `bind_delivery_evidence`.
    pub core_proof: Option<UncheckedAccount<'info>>,
}

/// Rejection moves a milestone and nothing else.
#[event_cpi]
#[derive(Accounts)]
pub struct UpdateMilestone<'info> {
    pub signer: Signer<'info>,
    #[account(
        seeds = [
            AGREEMENT_SEED,
            agreement.creator.as_ref(),
            &agreement.agreement_id.to_le_bytes()
        ],
        bump = agreement.bump,
    )]
    pub agreement: Box<Account<'info, EscrowAgreement>>,
    #[account(
        mut,
        seeds = [
            MILESTONE_SEED,
            agreement.key().as_ref(),
            &milestone.milestone_index.to_le_bytes()
        ],
        bump = milestone.bump,
    )]
    pub milestone: Box<Account<'info, Milestone>>,
    #[account(seeds = [TERMS_SEED, agreement.key().as_ref()], bump = terms.bump)]
    pub terms: Option<Account<'info, AgreementTerms>>,
    /// The delivery's evidence, needed only to object after the review ended.
    pub evidence: Option<Box<Account<'info, Proof>>>,
    /// CHECK: validated in `require_objection_open`.
    pub core_proof: Option<UncheckedAccount<'info>>,
}

/// An approval also names the evidence it rests on, if any.
#[event_cpi]
#[derive(Accounts)]
pub struct ApproveMilestone<'info> {
    pub signer: Signer<'info>,
    #[account(
        seeds = [
            AGREEMENT_SEED,
            agreement.creator.as_ref(),
            &agreement.agreement_id.to_le_bytes()
        ],
        bump = agreement.bump,
    )]
    pub agreement: Box<Account<'info, EscrowAgreement>>,
    #[account(
        mut,
        seeds = [
            MILESTONE_SEED,
            agreement.key().as_ref(),
            &milestone.milestone_index.to_le_bytes()
        ],
        bump = milestone.bump,
    )]
    pub milestone: Box<Account<'info, Milestone>>,
    pub settlement_proof: Option<Box<Account<'info, Proof>>>,
    /// CHECK: validated in `require_cited_proof`.
    pub core_proof: Option<UncheckedAccount<'info>>,
}

pub fn handle_submit_milestone(ctx: Context<SubmitMilestone>) -> Result<()> {
    let signer = ctx.accounts.signer.key();
    let agreement_key = ctx.accounts.agreement.key();
    ctx.accounts.agreement.require_milestone_active()?;
    ctx.accounts
        .milestone
        .require_submittable(&ctx.accounts.agreement, &agreement_key, &signer)?;

    let now = Clock::get()?.unix_timestamp;
    let mut review_deadline = None;
    if ctx.accounts.agreement.requires_terms() {
        let terms = ctx
            .accounts
            .terms
            .as_ref()
            .ok_or(EscrowError::TermsRequired)?;
        require!(terms.is_accepted(), EscrowError::TermsNotAccepted);
        // Only the first submission is held to the deadline. Once delivered
        // on time, a tranche can be resubmitted after a rejection.
        if ctx.accounts.milestone.submission_count == 0 {
            terms.require_window_open(ctx.accounts.milestone.delivery_deadline, now)?;
        }
        if terms.releases_after_review() {
            review_deadline = Some(terms.review_deadline(now)?);
        }
    }
    let agreement = &ctx.accounts.agreement;
    let (creator, counterparty, agreement_state) =
        (agreement.creator, agreement.counterparty, agreement.state);

    let milestone = &mut ctx.accounts.milestone;
    let previous_state = milestone.record_submitted(now);
    let submission = milestone.submission_count;
    let milestone_key = milestone.key();
    let evidence = bind_delivery_evidence(
        &mut ctx.accounts.evidence,
        &ctx.accounts.core_proof,
        &ctx.accounts.agreement,
        &agreement_key,
        ctx.accounts.milestone.milestone_index,
        submission,
    )?
    .map(|proof| proof.core_proof);
    if let (Some(core_proof), Some(proof)) = (evidence, ctx.accounts.evidence.as_ref()) {
        emit_cpi!(DeliveryRecorded {
            agreement: agreement_key,
            milestone: Some(milestone_key),
            proof: proof.key(),
            core_proof,
            seller: signer,
            submission,
            review_deadline,
            timestamp: now,
        });
    }
    let milestone = &ctx.accounts.milestone;

    emit_cpi!(MilestoneSubmitted {
        agreement: agreement_key,
        milestone: milestone.key(),
        creator,
        counterparty,
        milestone_index: milestone.milestone_index,
        previous_state,
        new_state: milestone.state,
        agreement_state,
        timestamp: now,
    });

    Ok(())
}

pub fn handle_approve_milestone(
    ctx: Context<ApproveMilestone>,
    submission: u32,
    amount: u64,
    recipient: Pubkey,
    terms_hash: [u8; 32],
) -> Result<()> {
    let signer = ctx.accounts.signer.key();
    let agreement_key = ctx.accounts.agreement.key();
    ctx.accounts.agreement.require_milestone_active()?;
    ctx.accounts
        .milestone
        .require_decidable(&ctx.accounts.agreement, &agreement_key, &signer)?;

    ctx.accounts.milestone.require_approval_of(
        &ctx.accounts.agreement,
        submission,
        amount,
        &recipient,
        &terms_hash,
    )?;
    let cited_proof = require_cited_proof(
        &ctx.accounts.settlement_proof.as_deref().cloned(),
        &ctx.accounts.core_proof,
        &agreement_key,
    )?;

    let now = Clock::get()?.unix_timestamp;
    let agreement = &ctx.accounts.agreement;
    let (creator, counterparty, agreement_state) =
        (agreement.creator, agreement.counterparty, agreement.state);

    let milestone = &mut ctx.accounts.milestone;
    let previous_state = milestone.record_approved(now);
    milestone.proof = cited_proof.unwrap_or_default();
    emit_cpi!(MilestoneApprovalBound {
        agreement: agreement_key,
        milestone: milestone.key(),
        submission,
        amount,
        recipient,
        proof: cited_proof,
        timestamp: now,
    });

    emit_cpi!(MilestoneApproved {
        agreement: agreement_key,
        milestone: milestone.key(),
        creator,
        counterparty,
        milestone_index: milestone.milestone_index,
        previous_state,
        new_state: milestone.state,
        agreement_state,
        timestamp: now,
    });

    Ok(())
}

pub fn handle_reject_milestone(ctx: Context<UpdateMilestone>, submission: u32) -> Result<()> {
    let signer = ctx.accounts.signer.key();
    let agreement_key = ctx.accounts.agreement.key();
    ctx.accounts.agreement.require_milestone_active()?;
    ctx.accounts
        .milestone
        .require_decidable(&ctx.accounts.agreement, &agreement_key, &signer)?;

    ctx.accounts.milestone.require_submission(submission)?;

    let now = Clock::get()?.unix_timestamp;
    if ctx.accounts.agreement.requires_terms() {
        // Once the tranche is due for release, rejecting it is too late.
        let terms = ctx
            .accounts
            .terms
            .as_ref()
            .ok_or(EscrowError::TermsRequired)?;
        let delivery = Delivery {
            agreement: &agreement_key,
            milestone: ctx.accounts.milestone.milestone_index,
            submission,
            delivered_at: ctx.accounts.milestone.submitted_at,
        };
        require_objection_open(
            terms,
            delivery,
            now,
            ctx.accounts.evidence.as_deref().map(|p| &**p),
            &ctx.accounts.core_proof,
        )?;
    }
    let agreement = &ctx.accounts.agreement;
    let (creator, counterparty, agreement_state) =
        (agreement.creator, agreement.counterparty, agreement.state);

    let milestone = &mut ctx.accounts.milestone;
    let previous_state = milestone.record_rejected(now);

    emit_cpi!(MilestoneRejected {
        agreement: agreement_key,
        milestone: milestone.key(),
        creator,
        counterparty,
        milestone_index: milestone.milestone_index,
        previous_state,
        new_state: milestone.state,
        agreement_state,
        timestamp: now,
    });

    Ok(())
}

#[event_cpi]
#[derive(Accounts)]
pub struct SettleMilestone<'info> {
    pub signer: Signer<'info>,
    #[account(
        mut,
        seeds = [
            AGREEMENT_SEED,
            agreement.creator.as_ref(),
            &agreement.agreement_id.to_le_bytes()
        ],
        bump = agreement.bump,
        has_one = mint @ EscrowError::MintMismatch,
        has_one = vault @ EscrowError::CustodyMismatch,
    )]
    pub agreement: Account<'info, EscrowAgreement>,
    #[account(
        mut,
        seeds = [
            MILESTONE_SEED,
            agreement.key().as_ref(),
            &milestone.milestone_index.to_le_bytes()
        ],
        bump = milestone.bump,
    )]
    pub milestone: Account<'info, Milestone>,
    pub mint: Account<'info, Mint>,
    #[account(
        mut,
        seeds = [VAULT_TOKEN_SEED, agreement.key().as_ref()],
        bump = agreement.vault_bump,
    )]
    pub vault: Account<'info, TokenAccount>,
    /// CHECK: PDA with no data; the seeds and the stored bump are the whole
    /// authorization, and it signs only this transfer.
    #[account(
        seeds = [VAULT_AUTHORITY_SEED, agreement.key().as_ref()],
        bump = agreement.vault_authority_bump,
    )]
    pub vault_authority: UncheckedAccount<'info>,
    #[account(
        mut,
        constraint = seller_token_account.mint == agreement.mint @ EscrowError::MintMismatch,
        constraint = seller_token_account.owner == agreement.counterparty
            @ EscrowError::DestinationNotOwnedBySeller,
    )]
    pub seller_token_account: Account<'info, TokenAccount>,
    pub settlement_proof: Option<Account<'info, Proof>>,
    /// CHECK: as in `Settle` — the cited evidence's `ppv_core::ProofRecord`,
    /// fully validated in `require_cited_proof` before its status decides
    /// whether this tranche may be released.
    pub core_proof: Option<UncheckedAccount<'info>>,
    pub token_program: Program<'info, Token>,
}

pub fn handle_settle_milestone(ctx: Context<SettleMilestone>) -> Result<()> {
    let signer = ctx.accounts.signer.key();
    let agreement_key = ctx.accounts.agreement.key();
    ctx.accounts.agreement.require_milestone_payable()?;
    ctx.accounts
        .milestone
        .require_settleable(&ctx.accounts.agreement, &agreement_key, &signer)?;

    // The same citation rule single-payment settlement runs, from the same
    // function: a tranche is money leaving the vault, and a revoked commitment
    // is no more of a justification for the third tranche than for the only
    // payment of a plain escrow.
    let cited_proof = require_cited_proof(
        &ctx.accounts.settlement_proof,
        &ctx.accounts.core_proof,
        &agreement_key,
    )?;

    ctx.accounts
        .milestone
        .require_cited_as_approved(cited_proof)?;

    let amount = ctx.accounts.milestone.amount;
    // A tranche can never exceed what the vault still owes, whatever the
    // milestone account says.
    require!(
        amount <= ctx.accounts.agreement.remaining(),
        EscrowError::CustodyMismatch
    );

    pay_out_of_vault(
        &ctx.accounts.token_program,
        &mut ctx.accounts.vault,
        &ctx.accounts.vault_authority,
        &ctx.accounts.mint,
        &mut ctx.accounts.seller_token_account,
        &agreement_key,
        ctx.accounts.agreement.vault_authority_bump,
        amount,
    )?;

    let now = Clock::get()?.unix_timestamp;
    let destination = ctx.accounts.seller_token_account.key();
    let previous_agreement_state = ctx.accounts.agreement.state;

    let milestone = &mut ctx.accounts.milestone;
    let previous_state = milestone.record_settled(cited_proof.unwrap_or_default(), now);
    let milestone_index = milestone.milestone_index;
    let milestone_key = milestone.key();
    let new_milestone_state = milestone.state;

    let agreement = &mut ctx.accounts.agreement;
    let finished = agreement.record_milestone_settled(amount, now)?;
    if finished {
        agreement.settlement_proof = cited_proof.unwrap_or_default();
    }

    emit_cpi!(MilestoneSettled {
        agreement: agreement_key,
        milestone: milestone_key,
        creator: agreement.creator,
        counterparty: agreement.counterparty,
        milestone_index,
        amount,
        destination,
        proof: cited_proof,
        previous_state,
        new_state: new_milestone_state,
        agreement_state: agreement.state,
        timestamp: now,
    });

    // The payment itself is reported by the same event a single-payment
    // agreement emits. Its previous and new agreement states are equal while
    // tranches remain, which is exactly what says "money moved but the
    // agreement did not".
    emit_cpi!(SettlementExecuted {
        agreement: agreement_key,
        buyer: agreement.creator,
        seller: agreement.counterparty,
        amount,
        mint: agreement.mint,
        destination,
        proof: cited_proof,
        previous_state: previous_agreement_state,
        new_state: agreement.state,
        timestamp: now,
    });

    Ok(())
}
