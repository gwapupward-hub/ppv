use anchor_lang::prelude::*;

use crate::constants::{AGREEMENT_SEED, TERMS_SEED};
use crate::errors::EscrowError;
use crate::events::DisputeOpened;
use crate::state::{AgreementState, AgreementTerms, EscrowAgreement};

/// Halting the normal path.
///
/// Opening a dispute moves no money. What it does is take the agreement out of
/// `Completed`, and `settle` demands `Completed` — so Invariant 9 is not an
/// extra check anyone has to remember to write, it is the state machine.
#[event_cpi]
#[derive(Accounts)]
pub struct OpenDispute<'info> {
    pub party: Signer<'info>,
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
}

pub fn handle_open_dispute(ctx: Context<OpenDispute>, reason_hash: [u8; 32]) -> Result<()> {
    let party = ctx.accounts.party.key();
    ctx.accounts.agreement.require_disputable(&party)?;
    // A selected bounty winner who never accepted has no standing to block the
    // sponsor's way out.
    if ctx.accounts.agreement.requires_terms() {
        let terms = ctx
            .accounts
            .terms
            .as_ref()
            .ok_or(EscrowError::TermsRequired)?;
        require!(terms.is_accepted(), EscrowError::TermsNotAccepted);
        // A seller who missed the deadline must not be able to block the
        // buyer's expiry by disputing afterwards. Delivered work (`Completed`)
        // stays disputable, and tranches are handled by `expire_milestone`.
        let agreement = &ctx.accounts.agreement;
        if agreement.state == AgreementState::Funded && !agreement.is_milestone_contract() {
            terms.require_window_open(terms.delivery_deadline, Clock::get()?.unix_timestamp)?;
        }
    }
    require!(
        reason_hash.iter().any(|byte| *byte != 0),
        EscrowError::InvalidContentHash
    );

    let now = Clock::get()?.unix_timestamp;
    let agreement = &mut ctx.accounts.agreement;
    let previous_state = agreement.record_disputed(party, now);

    emit_cpi!(DisputeOpened {
        agreement: agreement.key(),
        creator: agreement.creator,
        counterparty: agreement.counterparty,
        opened_by: party,
        reason_hash,
        previous_state,
        new_state: agreement.state,
        timestamp: now,
    });

    Ok(())
}
