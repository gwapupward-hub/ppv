use anchor_lang::prelude::*;

use crate::constants::AGREEMENT_SEED;
use crate::events::SettlementApproved;
use crate::instructions::settlement_proof::require_cited_proof;
use crate::state::{EscrowAgreement, Proof};

/// The buyer's authorization for the payout. Moves no money.
#[event_cpi]
#[derive(Accounts)]
pub struct ApproveSettlement<'info> {
    pub buyer: Signer<'info>,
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
    pub settlement_proof: Option<Account<'info, Proof>>,
    /// CHECK: validated in `require_cited_proof`.
    pub core_proof: Option<UncheckedAccount<'info>>,
}

pub fn handle_approve_settlement(
    ctx: Context<ApproveSettlement>,
    amount: u64,
    recipient: Pubkey,
    terms_hash: [u8; 32],
) -> Result<()> {
    let buyer = ctx.accounts.buyer.key();
    ctx.accounts
        .agreement
        .require_approvable(&buyer, amount, &recipient, &terms_hash)?;
    let agreement_key = ctx.accounts.agreement.key();
    let cited_proof = require_cited_proof(
        &ctx.accounts.settlement_proof,
        &ctx.accounts.core_proof,
        &agreement_key,
    )?;

    let now = Clock::get()?.unix_timestamp;
    let agreement = &mut ctx.accounts.agreement;
    agreement.record_approved(cited_proof.unwrap_or_default(), now);

    emit_cpi!(SettlementApproved {
        agreement: agreement_key,
        buyer,
        seller: agreement.counterparty,
        amount,
        terms_hash,
        proof: cited_proof,
        timestamp: now,
    });
    Ok(())
}
