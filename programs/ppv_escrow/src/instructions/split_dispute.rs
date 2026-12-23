use anchor_lang::prelude::*;
use anchor_spl::token::{Mint, Token, TokenAccount};

use crate::constants::{AGREEMENT_SEED, VAULT_AUTHORITY_SEED, VAULT_TOKEN_SEED};
use crate::errors::EscrowError;
use crate::events::{DisputeSplit, RefundExecuted, SettlementExecuted};
use crate::instructions::custody::pay_out_of_vault;
use crate::state::EscrowAgreement;

/// Resolution by agreement. Both parties sign the same transaction, which names
/// both amounts. Nobody else is consulted, and neither can do it alone.
#[event_cpi]
#[derive(Accounts)]
pub struct SplitDispute<'info> {
    pub buyer: Signer<'info>,
    pub seller: Signer<'info>,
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
    pub mint: Box<Account<'info, Mint>>,
    #[account(
        mut,
        seeds = [VAULT_TOKEN_SEED, agreement.key().as_ref()],
        bump = agreement.vault_bump,
    )]
    pub vault: Box<Account<'info, TokenAccount>>,
    /// CHECK: PDA with no data; signs only these transfers.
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
    #[account(
        mut,
        constraint = seller_token_account.mint == agreement.mint @ EscrowError::MintMismatch,
        constraint = seller_token_account.owner == agreement.counterparty
            @ EscrowError::DestinationNotOwnedBySeller,
    )]
    pub seller_token_account: Box<Account<'info, TokenAccount>>,
    pub token_program: Program<'info, Token>,
}

pub fn handle_split_dispute(
    ctx: Context<SplitDispute>,
    buyer_amount: u64,
    seller_amount: u64,
) -> Result<()> {
    let accounts = &mut *ctx.accounts;
    let (buyer, seller) = (accounts.buyer.key(), accounts.seller.key());
    accounts
        .agreement
        .require_splittable(&buyer, &seller, buyer_amount, seller_amount)?;

    let agreement_key = accounts.agreement.key();
    for (destination, amount) in [
        (&mut accounts.buyer_token_account, buyer_amount),
        (&mut accounts.seller_token_account, seller_amount),
    ] {
        pay_out_of_vault(
            &accounts.token_program,
            &mut accounts.vault,
            &accounts.vault_authority,
            &accounts.mint,
            destination,
            &agreement_key,
            accounts.agreement.vault_authority_bump,
            amount,
        )?;
    }

    let now = Clock::get()?.unix_timestamp;
    let disputed = accounts.agreement.state;
    accounts
        .agreement
        .record_split(buyer_amount, seller_amount, now)?;
    let agreement = &ctx.accounts.agreement;

    emit_cpi!(DisputeSplit {
        agreement: agreement_key,
        buyer,
        seller,
        buyer_amount,
        seller_amount,
        opened_by: agreement.dispute_opened_by,
        resulting_state: agreement.state,
        timestamp: now,
    });
    // Equal states: money moved, the agreement did not. As with a tranche.
    emit_cpi!(RefundExecuted {
        agreement: agreement_key,
        buyer,
        seller,
        refunded_by: seller,
        amount: buyer_amount,
        mint: agreement.mint,
        destination: ctx.accounts.buyer_token_account.key(),
        previous_state: disputed,
        new_state: disputed,
        timestamp: now,
    });
    emit_cpi!(SettlementExecuted {
        agreement: agreement_key,
        buyer,
        seller,
        amount: seller_amount,
        mint: agreement.mint,
        destination: ctx.accounts.seller_token_account.key(),
        proof: None,
        previous_state: disputed,
        new_state: agreement.state,
        timestamp: now,
    });
    Ok(())
}
