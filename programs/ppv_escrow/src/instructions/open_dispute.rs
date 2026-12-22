use anchor_lang::prelude::*;

use crate::constants::{AGREEMENT_SEED, MILESTONE_SEED, TERMS_SEED};
use crate::errors::EscrowError;
use crate::events::DisputeOpened;
use crate::state::{AgreementState, AgreementTerms, EscrowAgreement, Milestone};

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
    /// The tranche in dispute. Required for a milestone contract that releases
    /// after review.
    #[account(
        seeds = [
            MILESTONE_SEED,
            agreement.key().as_ref(),
            &milestone.milestone_index.to_le_bytes()
        ],
        bump = milestone.bump,
    )]
    pub milestone: Option<Account<'info, Milestone>>,
}

/// Which disputes are valid when the parties agreed to release after review.
///
/// There must be a delivery to disagree about: before one, the buyer's way out
/// is expiry and the seller's is a refund, and a dispute would only hold money
/// for no stated reason. The buyer must object within the review it agreed to.
/// The seller may dispute at any time after delivering, because its own dispute
/// can only delay its own payment.
fn require_valid_dispute(
    agreement: &EscrowAgreement,
    agreement_key: &Pubkey,
    terms: &AgreementTerms,
    milestone: Option<&Milestone>,
    party: &Pubkey,
    now: i64,
) -> Result<()> {
    let awaiting_answer_since = if agreement.is_milestone_contract() {
        milestone
            .ok_or(EscrowError::NothingDelivered)?
            .require_contestable(agreement_key)?
    } else {
        require!(
            agreement.state == AgreementState::Completed,
            EscrowError::NothingDelivered
        );
        Some(agreement.completed_at)
    };
    match awaiting_answer_since {
        Some(delivered_at) if *party == agreement.creator => {
            terms.require_review_open(delivered_at, now)
        }
        _ => Ok(()),
    }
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
        if terms.releases_after_review() {
            require_valid_dispute(
                agreement,
                &agreement.key(),
                terms,
                ctx.accounts.milestone.as_deref(),
                &party,
                Clock::get()?.unix_timestamp,
            )?;
        } else if agreement.state == AgreementState::Funded && !agreement.is_milestone_contract() {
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
