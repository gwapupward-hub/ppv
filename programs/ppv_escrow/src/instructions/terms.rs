use anchor_lang::prelude::*;

use crate::constants::{AGREEMENT_SEED, TERMS_SEED};
use crate::errors::EscrowError;
use crate::events::{ExtensionProposed, TermsAccepted, TermsProposed};
use crate::state::{
    AgreementState, AgreementTerms, EscrowAgreement, RedeliveryLimit, SettlementPolicy,
    TERMS_SCHEMA_VERSION,
};

/// The buyer states the deadlines, once. There is no instruction to replace
/// them: a buyer who wants different terms cancels and creates again.
#[event_cpi]
#[derive(Accounts)]
pub struct ProposeTerms<'info> {
    #[account(mut)]
    pub buyer: Signer<'info>,
    #[account(
        seeds = [
            AGREEMENT_SEED,
            agreement.creator.as_ref(),
            &agreement.agreement_id.to_le_bytes()
        ],
        bump = agreement.bump,
    )]
    pub agreement: Account<'info, EscrowAgreement>,
    #[account(
        init,
        payer = buyer,
        space = 8 + AgreementTerms::INIT_SPACE,
        seeds = [TERMS_SEED, agreement.key().as_ref()],
        bump
    )]
    pub terms: Account<'info, AgreementTerms>,
    pub system_program: Program<'info, System>,
}

pub fn handle_propose_terms(
    ctx: Context<ProposeTerms>,
    delivery_deadline: i64,
    grace_seconds: i64,
    review_seconds: i64,
    settlement_policy: SettlementPolicy,
    redelivery: RedeliveryLimit,
) -> Result<()> {
    let now = Clock::get()?.unix_timestamp;
    let agreement = &ctx.accounts.agreement;
    require_keys_eq!(
        ctx.accounts.buyer.key(),
        agreement.creator,
        EscrowError::NotTheBuyer
    );
    require!(agreement.requires_terms(), EscrowError::LegacyAgreement);
    require!(
        agreement.state == AgreementState::Open,
        EscrowError::BadState
    );
    AgreementTerms::require_valid(
        delivery_deadline,
        grace_seconds,
        review_seconds,
        settlement_policy,
        agreement.is_milestone_contract(),
        now,
    )?;
    redelivery.require_valid(agreement.is_milestone_contract())?;

    let agreement_key = agreement.key();
    let terms = &mut ctx.accounts.terms;
    terms.schema_version = TERMS_SCHEMA_VERSION;
    terms.bump = ctx.bumps.terms;
    terms.agreement = agreement_key;
    terms.version = 1;
    terms.accepted_version = 0;
    terms.delivery_deadline = delivery_deadline;
    terms.grace_seconds = grace_seconds;
    terms.review_seconds = review_seconds;
    terms.proposed_grace_seconds = 0;
    terms.accepted_at = 0;
    terms.settlement_policy = settlement_policy;
    terms.redelivery = redelivery;
    terms.reserved = [0; 22];

    emit_cpi!(TermsProposed {
        agreement: agreement_key,
        terms: terms.key(),
        version: 1,
        delivery_deadline,
        grace_seconds,
        review_seconds,
        settlement_policy,
        redelivery,
        timestamp: now,
    });
    Ok(())
}

#[event_cpi]
#[derive(Accounts)]
pub struct UpdateTerms<'info> {
    pub signer: Signer<'info>,
    #[account(
        seeds = [
            AGREEMENT_SEED,
            agreement.creator.as_ref(),
            &agreement.agreement_id.to_le_bytes()
        ],
        bump = agreement.bump,
    )]
    pub agreement: Account<'info, EscrowAgreement>,
    #[account(
        mut,
        seeds = [TERMS_SEED, agreement.key().as_ref()],
        bump = terms.bump,
    )]
    pub terms: Account<'info, AgreementTerms>,
}

/// The seller's agreement to the deadlines, the amount and the written terms.
pub fn handle_accept_terms(
    ctx: Context<UpdateTerms>,
    delivery_deadline: i64,
    grace_seconds: i64,
    review_seconds: i64,
    settlement_policy: SettlementPolicy,
    redelivery: RedeliveryLimit,
    amount: u64,
    terms_hash: [u8; 32],
    milestone_count: u32,
) -> Result<()> {
    let now = Clock::get()?.unix_timestamp;
    let signer = ctx.accounts.signer.key();
    let agreement = &ctx.accounts.agreement;
    require!(
        agreement.has_counterparty(),
        EscrowError::CounterpartyNotAssigned
    );
    require_keys_eq!(signer, agreement.counterparty, EscrowError::NotTheSeller);
    // A bounty is funded before its winner exists, so it may be accepted after.
    require!(
        matches!(
            agreement.state,
            AgreementState::Open | AgreementState::Funded
        ),
        EscrowError::BadState
    );
    require!(
        amount == agreement.amount && terms_hash == agreement.terms_hash,
        EscrowError::TermsMismatch
    );
    // Tranches can only be added, so their number names the schedule the seller
    // read. Without it, an acceptance signed while the schedule was unfinished
    // could land on tranches added since.
    require!(
        milestone_count == agreement.milestone_count,
        EscrowError::TermsMismatch
    );
    // The seller accepts a whole schedule. No tranche can be added after it is
    // complete, so this freezes what was accepted.
    if agreement.is_milestone_contract() {
        require!(
            agreement.milestone_total == agreement.amount,
            EscrowError::MilestonesNotFullyScheduled
        );
    }
    ctx.accounts.terms.require_acceptable(
        delivery_deadline,
        grace_seconds,
        review_seconds,
        settlement_policy,
        redelivery,
        now,
    )?;

    let agreement_key = agreement.key();
    let terms = &mut ctx.accounts.terms;
    terms.record_accepted(now);

    emit_cpi!(TermsAccepted {
        agreement: agreement_key,
        terms: terms.key(),
        version: terms.version,
        delivery_deadline,
        grace_seconds: terms.grace_seconds,
        review_seconds,
        settlement_policy: terms.settlement_policy,
        redelivery: terms.redelivery,
        accepted_by: signer,
        timestamp: now,
    });
    Ok(())
}

pub fn handle_propose_extension(ctx: Context<UpdateTerms>, grace_seconds: i64) -> Result<()> {
    let now = Clock::get()?.unix_timestamp;
    let agreement = &ctx.accounts.agreement;
    require_keys_eq!(
        ctx.accounts.signer.key(),
        agreement.creator,
        EscrowError::NotTheBuyer
    );
    require!(
        agreement.state == AgreementState::Funded,
        EscrowError::BadState
    );
    ctx.accounts
        .terms
        .require_extension_proposable(grace_seconds, now)?;

    let agreement_key = agreement.key();
    let terms = &mut ctx.accounts.terms;
    terms.proposed_grace_seconds = grace_seconds;

    emit_cpi!(ExtensionProposed {
        agreement: agreement_key,
        terms: terms.key(),
        version: terms.version,
        proposed_grace_seconds: grace_seconds,
        timestamp: now,
    });
    Ok(())
}

pub fn handle_accept_extension(
    ctx: Context<UpdateTerms>,
    expected_version: u32,
    grace_seconds: i64,
) -> Result<()> {
    let now = Clock::get()?.unix_timestamp;
    let signer = ctx.accounts.signer.key();
    let agreement = &ctx.accounts.agreement;
    require_keys_eq!(signer, agreement.counterparty, EscrowError::NotTheSeller);
    require!(
        agreement.state == AgreementState::Funded,
        EscrowError::BadState
    );
    ctx.accounts
        .terms
        .require_extension_acceptable(expected_version, grace_seconds, now)?;

    let agreement_key = agreement.key();
    let terms = &mut ctx.accounts.terms;
    terms.record_extension(now)?;

    emit_cpi!(TermsAccepted {
        agreement: agreement_key,
        terms: terms.key(),
        version: terms.version,
        delivery_deadline: terms.delivery_deadline,
        grace_seconds: terms.grace_seconds,
        review_seconds: terms.review_seconds,
        settlement_policy: terms.settlement_policy,
        redelivery: terms.redelivery,
        accepted_by: signer,
        timestamp: now,
    });
    Ok(())
}
