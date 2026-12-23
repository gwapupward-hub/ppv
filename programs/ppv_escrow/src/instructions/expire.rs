//! Permissionless expiry. Anyone may execute it, because a legitimate exit must
//! not depend on a service PPV runs. The caller chooses nothing that matters:
//! the recipient is the buyer and the amount is what the obligation owes.

use anchor_lang::prelude::*;
use anchor_spl::token::{Mint, Token, TokenAccount};

use crate::constants::{
    AGREEMENT_SEED, MILESTONE_SEED, TERMS_SEED, VAULT_AUTHORITY_SEED, VAULT_TOKEN_SEED,
};
use crate::errors::EscrowError;
use crate::events::{ObligationExpired, RefundExecuted};
use crate::instructions::custody::{pay_out_of_vault, require_canonical_destination};
use crate::state::{AgreementTerms, EscrowAgreement, Milestone};

#[event_cpi]
#[derive(Accounts)]
pub struct ExpireAgreement<'info> {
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
        constraint = buyer_token_account.mint == agreement.mint @ EscrowError::MintMismatch,
        constraint = buyer_token_account.owner == agreement.creator
            @ EscrowError::DestinationNotOwnedByBuyer,
    )]
    pub buyer_token_account: Box<Account<'info, TokenAccount>>,
    pub token_program: Program<'info, Token>,
}

pub fn handle_expire_agreement(ctx: Context<ExpireAgreement>) -> Result<()> {
    let now = Clock::get()?.unix_timestamp;
    let deadline = ctx.accounts.terms.delivery_deadline;
    ctx.accounts.agreement.require_expirable()?;
    ctx.accounts.terms.require_expired(deadline, now)?;
    let effective_deadline = ctx.accounts.terms.effective_deadline(deadline)?;

    let amount = ctx.accounts.agreement.remaining();
    let agreement_key = ctx.accounts.agreement.key();
    require_canonical_destination(
        &ctx.accounts.caller.key(),
        &ctx.accounts.agreement.creator,
        &ctx.accounts.mint.key(),
        &ctx.accounts.buyer_token_account.key(),
    )?;
    pay_out_of_vault(
        &ctx.accounts.token_program,
        &mut ctx.accounts.vault,
        &ctx.accounts.vault_authority,
        &ctx.accounts.mint,
        &mut ctx.accounts.buyer_token_account,
        &agreement_key,
        ctx.accounts.agreement.vault_authority_bump,
        amount,
    )?;

    let caller = ctx.accounts.caller.key();
    let destination = ctx.accounts.buyer_token_account.key();
    let agreement = &mut ctx.accounts.agreement;
    agreement.record_payout(amount)?;
    let previous_state = agreement.record_refunded(now);

    emit_cpi!(ObligationExpired {
        agreement: agreement_key,
        milestone: None,
        deliveries: 0,
        buyer: agreement.creator,
        seller: agreement.counterparty,
        amount,
        effective_deadline,
        executed_by: caller,
        agreement_state: agreement.state,
        timestamp: now,
    });
    emit_cpi!(RefundExecuted {
        agreement: agreement_key,
        buyer: agreement.creator,
        seller: agreement.counterparty,
        // Not a voluntary refund. The executor is in `ObligationExpired`.
        refunded_by: Pubkey::default(),
        amount,
        mint: agreement.mint,
        destination,
        previous_state,
        new_state: agreement.state,
        timestamp: now,
    });
    Ok(())
}

#[event_cpi]
#[derive(Accounts)]
pub struct ExpireMilestone<'info> {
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
        constraint = buyer_token_account.mint == agreement.mint @ EscrowError::MintMismatch,
        constraint = buyer_token_account.owner == agreement.creator
            @ EscrowError::DestinationNotOwnedByBuyer,
    )]
    pub buyer_token_account: Box<Account<'info, TokenAccount>>,
    pub token_program: Program<'info, Token>,
}

pub fn handle_expire_milestone(ctx: Context<ExpireMilestone>) -> Result<()> {
    let now = Clock::get()?.unix_timestamp;
    let agreement_key = ctx.accounts.agreement.key();
    ctx.accounts.milestone.require_expirable(&agreement_key)?;
    let effective_deadline = ctx
        .accounts
        .milestone
        .seller_deadline(&ctx.accounts.terms)?;
    require!(now > effective_deadline, EscrowError::DeadlineNotReached);
    ctx.accounts
        .agreement
        .require_tranche_undisputed(effective_deadline)?;

    let amount = ctx.accounts.milestone.amount;
    require!(
        amount <= ctx.accounts.agreement.remaining(),
        EscrowError::CustodyMismatch
    );
    require_canonical_destination(
        &ctx.accounts.caller.key(),
        &ctx.accounts.agreement.creator,
        &ctx.accounts.mint.key(),
        &ctx.accounts.buyer_token_account.key(),
    )?;
    pay_out_of_vault(
        &ctx.accounts.token_program,
        &mut ctx.accounts.vault,
        &ctx.accounts.vault_authority,
        &ctx.accounts.mint,
        &mut ctx.accounts.buyer_token_account,
        &agreement_key,
        ctx.accounts.agreement.vault_authority_bump,
        amount,
    )?;

    let caller = ctx.accounts.caller.key();
    let destination = ctx.accounts.buyer_token_account.key();
    let previous_state = ctx.accounts.agreement.state;
    let deliveries = ctx.accounts.milestone.submission_count;
    ctx.accounts.milestone.record_expired();
    let milestone_key = ctx.accounts.milestone.key();
    let agreement = &mut ctx.accounts.agreement;
    agreement.record_milestone_expired(amount, now)?;

    emit_cpi!(ObligationExpired {
        agreement: agreement_key,
        milestone: Some(milestone_key),
        deliveries,
        buyer: agreement.creator,
        seller: agreement.counterparty,
        amount,
        effective_deadline,
        executed_by: caller,
        agreement_state: agreement.state,
        timestamp: now,
    });
    emit_cpi!(RefundExecuted {
        agreement: agreement_key,
        buyer: agreement.creator,
        seller: agreement.counterparty,
        // Not a voluntary refund. The executor is in `ObligationExpired`.
        refunded_by: Pubkey::default(),
        amount,
        mint: agreement.mint,
        destination,
        previous_state,
        new_state: agreement.state,
        timestamp: now,
    });
    Ok(())
}
