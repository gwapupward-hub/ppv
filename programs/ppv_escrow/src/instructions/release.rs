//! Payment after an unanswered review, when both parties agreed to it before
//! funding. Permissionless for the same reason expiry is: the seller's payment
//! must not depend on a service PPV runs, nor on the buyer who went silent. The
//! caller chooses nothing: the recipient is the seller, the amount is what the
//! obligation owes, and the evidence is the one that was delivered.

use anchor_lang::prelude::*;
use anchor_spl::token::{Mint, Token, TokenAccount};

use crate::constants::{
    AGREEMENT_SEED, MILESTONE_SEED, TERMS_SEED, VAULT_AUTHORITY_SEED, VAULT_TOKEN_SEED,
};
use crate::errors::EscrowError;
use crate::events::{MilestoneSettled, ObligationReleased, SettlementExecuted};
use crate::instructions::custody::{pay_out_of_vault, require_canonical_destination};
use crate::instructions::settlement_proof::load_core_commitment;
use crate::state::{AgreementTerms, EscrowAgreement, Milestone, Proof, WHOLE_AGREEMENT};

#[event_cpi]
#[derive(Accounts)]
pub struct ReleaseAgreement<'info> {
    pub caller: Signer<'info>,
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
    pub agreement: Box<Account<'info, EscrowAgreement>>,
    #[account(
        seeds = [TERMS_SEED, agreement.key().as_ref()],
        bump = terms.bump,
    )]
    pub terms: Box<Account<'info, AgreementTerms>>,
    pub evidence: Box<Account<'info, Proof>>,
    /// CHECK: validated in `load_core_commitment` and `require_supports_release`.
    pub core_proof: UncheckedAccount<'info>,
    pub mint: Box<Account<'info, Mint>>,
    #[account(
        mut,
        seeds = [VAULT_TOKEN_SEED, agreement.key().as_ref()],
        bump = agreement.vault_bump,
    )]
    pub vault: Box<Account<'info, TokenAccount>>,
    /// CHECK: PDA with no data; signs only this transfer.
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
    pub seller_token_account: Box<Account<'info, TokenAccount>>,
    pub token_program: Program<'info, Token>,
}

pub fn handle_release_agreement(ctx: Context<ReleaseAgreement>) -> Result<()> {
    let now = Clock::get()?.unix_timestamp;
    let agreement_key = ctx.accounts.agreement.key();
    ctx.accounts.agreement.require_releasable()?;
    let review_deadline = ctx
        .accounts
        .terms
        .require_releasable(ctx.accounts.agreement.completed_at, now)?;
    ctx.accounts.evidence.require_supports_release(
        &agreement_key,
        WHOLE_AGREEMENT,
        1,
        review_deadline,
        &load_core_commitment(&ctx.accounts.core_proof)?,
    )?;
    let caller = ctx.accounts.caller.key();
    require_canonical_destination(
        &caller,
        &ctx.accounts.agreement.counterparty,
        &ctx.accounts.mint.key(),
        &ctx.accounts.seller_token_account.key(),
    )?;

    let amount = ctx.accounts.agreement.remaining();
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

    let proof = ctx.accounts.evidence.key();
    let destination = ctx.accounts.seller_token_account.key();
    let agreement = &mut ctx.accounts.agreement;
    agreement.record_payout(amount)?;
    let previous_state = agreement.record_settled(now);
    agreement.settlement_proof = proof;

    emit_cpi!(ObligationReleased {
        agreement: agreement_key,
        milestone: None,
        proof,
        buyer: agreement.creator,
        seller: agreement.counterparty,
        amount,
        review_deadline,
        executed_by: caller,
        agreement_state: agreement.state,
        timestamp: now,
    });
    emit_cpi!(SettlementExecuted {
        agreement: agreement_key,
        buyer: agreement.creator,
        seller: agreement.counterparty,
        amount,
        mint: agreement.mint,
        destination,
        proof: Some(proof),
        previous_state,
        new_state: agreement.state,
        timestamp: now,
    });
    Ok(())
}

#[event_cpi]
#[derive(Accounts)]
pub struct ReleaseMilestone<'info> {
    pub caller: Signer<'info>,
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
    pub agreement: Box<Account<'info, EscrowAgreement>>,
    #[account(
        seeds = [TERMS_SEED, agreement.key().as_ref()],
        bump = terms.bump,
    )]
    pub terms: Box<Account<'info, AgreementTerms>>,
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
    pub evidence: Box<Account<'info, Proof>>,
    /// CHECK: validated in `load_core_commitment` and `require_supports_release`.
    pub core_proof: UncheckedAccount<'info>,
    pub mint: Box<Account<'info, Mint>>,
    #[account(
        mut,
        seeds = [VAULT_TOKEN_SEED, agreement.key().as_ref()],
        bump = agreement.vault_bump,
    )]
    pub vault: Box<Account<'info, TokenAccount>>,
    /// CHECK: PDA with no data; signs only this transfer.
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
    pub seller_token_account: Box<Account<'info, TokenAccount>>,
    pub token_program: Program<'info, Token>,
}

pub fn handle_release_milestone(ctx: Context<ReleaseMilestone>) -> Result<()> {
    let now = Clock::get()?.unix_timestamp;
    let agreement_key = ctx.accounts.agreement.key();
    ctx.accounts.milestone.require_releasable(&agreement_key)?;
    let review_deadline = ctx
        .accounts
        .terms
        .require_releasable(ctx.accounts.milestone.submitted_at, now)?;
    ctx.accounts
        .agreement
        .require_tranche_undisputed(review_deadline)?;
    ctx.accounts.evidence.require_supports_release(
        &agreement_key,
        ctx.accounts.milestone.milestone_index,
        ctx.accounts.milestone.submission_count,
        review_deadline,
        &load_core_commitment(&ctx.accounts.core_proof)?,
    )?;
    let caller = ctx.accounts.caller.key();
    require_canonical_destination(
        &caller,
        &ctx.accounts.agreement.counterparty,
        &ctx.accounts.mint.key(),
        &ctx.accounts.seller_token_account.key(),
    )?;

    let amount = ctx.accounts.milestone.amount;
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

    let proof = ctx.accounts.evidence.key();
    let destination = ctx.accounts.seller_token_account.key();
    let previous_agreement_state = ctx.accounts.agreement.state;
    let milestone_key = ctx.accounts.milestone.key();
    let milestone = &mut ctx.accounts.milestone;
    let previous_state = milestone.record_settled(proof, now);
    let (milestone_index, new_state) = (milestone.milestone_index, milestone.state);
    let agreement = &mut ctx.accounts.agreement;
    if agreement.record_milestone_settled(amount, now)? {
        agreement.settlement_proof = proof;
    }

    emit_cpi!(ObligationReleased {
        agreement: agreement_key,
        milestone: Some(milestone_key),
        proof,
        buyer: agreement.creator,
        seller: agreement.counterparty,
        amount,
        review_deadline,
        executed_by: caller,
        agreement_state: agreement.state,
        timestamp: now,
    });
    emit_cpi!(MilestoneSettled {
        agreement: agreement_key,
        milestone: milestone_key,
        creator: agreement.creator,
        counterparty: agreement.counterparty,
        milestone_index,
        amount,
        destination,
        proof: Some(proof),
        previous_state,
        new_state,
        agreement_state: agreement.state,
        timestamp: now,
    });
    emit_cpi!(SettlementExecuted {
        agreement: agreement_key,
        buyer: agreement.creator,
        seller: agreement.counterparty,
        amount,
        mint: agreement.mint,
        destination,
        proof: Some(proof),
        previous_state: previous_agreement_state,
        new_state: agreement.state,
        timestamp: now,
    });
    Ok(())
}
