//! PPV escrow kernel — Phase 1.
//!
//! Four instructions and one lifecycle:
//!
//! ```text
//! Open --fund()--> Funded --mark_completed()--> Completed --settle()--> Settled
//! ```
//!
//! Every instruction answers both protocol questions before it does anything:
//! *who* may perform this action, and *is the action legal in the current
//! state*. Authorization alone is not sufficient, and neither is state.
//!
//! Custody lives in a per-agreement vault under a per-agreement authority.
//! There is no global vault authority, so compromising one agreement's
//! derivation reaches exactly one agreement's funds.

use anchor_lang::prelude::*;

pub mod constants;
pub mod errors;
pub mod events;
pub mod instructions;
pub mod state;

pub use constants::*;
pub use instructions::*;
pub use state::{
    AgreementState, AgreementType, DisputeOutcome, MilestoneState, ProofStatus, RedeliveryLimit,
    SettlementPolicy,
};

// PERMANENT PROTOCOL IDENTITY — frozen in Sprint 4.
//
// Every PPV account address derives from this program id, so replacing it does
// not migrate anything: it creates a second protocol universe in which every
// existing agreement, proof and PDA resolves to nothing.
//
// Do NOT run `anchor keys sync`. It rewrites this line from whatever keypair
// happens to be in target/deploy, which on any machine that has run a local
// build is a throwaway key.
declare_id!("7U1bCHQcr8Jg6J8G69JGaAWCRtsrZB1RYx4zo1sNEVF4");

#[program]
pub mod ppv_escrow {
    use super::*;

    /// Creates the agreement and its vault. Custody state starts empty and
    /// protocol state starts `Open`; neither is inferred from the other.
    pub fn initialize_agreement(
        ctx: Context<InitializeAgreement>,
        agreement_id: u64,
        counterparty: Pubkey,
        agreement_type: AgreementType,
        amount: u64,
        terms_hash: [u8; 32],
    ) -> Result<()> {
        require!(INGRESS_OPEN, errors::EscrowError::IngressClosed);
        instructions::initialize_agreement::handle_initialize_agreement(
            ctx,
            agreement_id,
            counterparty,
            agreement_type,
            amount,
            terms_hash,
        )
    }

    /// Buyer-only, `Open`-only. Moves exactly `agreement.amount` into the
    /// canonical vault, then records the transition.
    pub fn fund(ctx: Context<Fund>) -> Result<()> {
        require!(INGRESS_OPEN, errors::EscrowError::IngressClosed);
        instructions::fund::handle_fund(ctx)
    }

    /// Seller-only, `Funded`-only. Moves no money.
    pub fn mark_completed(ctx: Context<MarkCompleted>) -> Result<()> {
        instructions::mark_completed::handle_mark_completed(ctx)
    }

    /// Buyer-only. Authorizes the payout of a delivered agreement.
    pub fn approve_settlement(
        ctx: Context<ApproveSettlement>,
        amount: u64,
        recipient: Pubkey,
        terms_hash: [u8; 32],
    ) -> Result<()> {
        instructions::approve_settlement::handle_approve_settlement(
            ctx, amount, recipient, terms_hash,
        )
    }

    /// Party-triggered, `Completed`-only, seller-destined. `Settled` is
    /// terminal, which is what makes a second settlement impossible.
    pub fn settle(ctx: Context<Settle>) -> Result<()> {
        instructions::settle::handle_settle(ctx)
    }

    /// Names the wallet a bounty will pay. Sponsor-only, once, and only for a
    /// bounty — the one field of an agreement not fixed at creation, because a
    /// bounty escrows before it knows who wins. From selection onward the payee
    /// is as frozen as it is everywhere else.
    pub fn select_counterparty(
        ctx: Context<SelectCounterparty>,
        counterparty: Pubkey,
    ) -> Result<()> {
        instructions::select_counterparty::handle_select_counterparty(ctx, counterparty)
    }

    /// Adds a tranche to a milestone contract's schedule. Buyer-only and
    /// `Open`-only: the plan is fixed before the money arrives, so the buyer
    /// funds a schedule it has seen in full and the seller knows every tranche
    /// is covered.
    pub fn create_milestone(
        ctx: Context<CreateMilestone>,
        amount: u64,
        terms_hash: [u8; 32],
        delivery_deadline: i64,
    ) -> Result<()> {
        instructions::milestone::handle_create_milestone(ctx, amount, terms_hash, delivery_deadline)
    }

    /// Seller-only. Says a tranche of work is done; moves no money.
    pub fn submit_milestone(ctx: Context<SubmitMilestone>) -> Result<()> {
        instructions::milestone::handle_submit_milestone(ctx)
    }

    /// Buyer-only. Accepts a submitted tranche; moves no money.
    pub fn approve_milestone(
        ctx: Context<ApproveMilestone>,
        submission: u32,
        amount: u64,
        recipient: Pubkey,
        terms_hash: [u8; 32],
    ) -> Result<()> {
        instructions::milestone::handle_approve_milestone(
            ctx, submission, amount, recipient, terms_hash,
        )
    }

    /// Buyer-only. Sends a submitted tranche back to `Pending` so the seller
    /// can try again.
    pub fn reject_milestone(ctx: Context<UpdateMilestone>, submission: u32) -> Result<()> {
        instructions::milestone::handle_reject_milestone(ctx, submission)
    }

    /// Releases one approved tranche to the seller. The agreement itself
    /// settles when the last one is paid.
    pub fn settle_milestone(ctx: Context<SettleMilestone>) -> Result<()> {
        instructions::milestone::handle_settle_milestone(ctx)
    }

    /// Abandons an agreement nobody funded. Creator-only, `Open`-only, and it
    /// takes no token accounts because there is nothing to move.
    pub fn cancel(ctx: Context<Cancel>) -> Result<()> {
        instructions::cancel::handle_cancel(ctx)
    }

    /// Halts the normal settlement path. Either party, over money already
    /// escrowed. Moves nothing; `settle` becomes impossible because it demands
    /// `Completed` and this is not it.
    pub fn open_dispute(ctx: Context<OpenDispute>, reason_hash: [u8; 32]) -> Result<()> {
        instructions::open_dispute::handle_open_dispute(ctx, reason_hash)
    }

    /// Ends a dispute by concession: the signer surrenders its own claim and
    /// the money goes to the other party. No arbiter is consulted because none
    /// is trusted.
    pub fn resolve_dispute(ctx: Context<ResolveDispute>) -> Result<()> {
        instructions::resolve_dispute::handle_resolve_dispute(ctx)
    }

    /// Ends a dispute by agreement: both parties sign one exact division.
    pub fn split_dispute(
        ctx: Context<SplitDispute>,
        buyer_amount: u64,
        seller_amount: u64,
    ) -> Result<()> {
        instructions::split_dispute::handle_split_dispute(ctx, buyer_amount, seller_amount)
    }

    /// Returns escrowed money to the buyer on the seller's own signature.
    pub fn refund(ctx: Context<Refund>) -> Result<()> {
        instructions::refund::handle_refund(ctx)
    }

    /// Records that the other party accepted a piece of evidence. Moves no
    /// money: an approval is a decision about a fact, and settlement remains a
    /// separate instruction with its own gate.
    pub fn approve_proof(ctx: Context<DecideProof>) -> Result<()> {
        instructions::decide_proof::handle_approve_proof(ctx)
    }

    /// Records that the other party refused a piece of evidence. Moves no
    /// money and does not end the agreement — the submitter may anchor more.
    pub fn reject_proof(ctx: Context<DecideProof>) -> Result<()> {
        instructions::decide_proof::handle_reject_proof(ctx)
    }

    /// Anchors a hash of evidence to this agreement. Either party may submit
    /// while the agreement is live. It moves no money and changes no state:
    /// a proof is a fact, and what follows from it is decided separately.
    pub fn submit_proof(
        ctx: Context<SubmitProof>,
        content_hash: [u8; 32],
        metadata_hash: [u8; 32],
    ) -> Result<()> {
        instructions::submit_proof::handle_submit_proof(ctx, content_hash, metadata_hash)
    }

    /// Buyer-only, once, before funding.
    pub fn propose_terms(
        ctx: Context<ProposeTerms>,
        delivery_deadline: i64,
        grace_seconds: i64,
        review_seconds: i64,
        settlement_policy: SettlementPolicy,
        redelivery: RedeliveryLimit,
    ) -> Result<()> {
        instructions::terms::handle_propose_terms(
            ctx,
            delivery_deadline,
            grace_seconds,
            review_seconds,
            settlement_policy,
            redelivery,
        )
    }

    /// Seller-only. Binds the deadlines, the amount and the written terms.
    pub fn accept_terms(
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
        instructions::terms::handle_accept_terms(
            ctx,
            delivery_deadline,
            grace_seconds,
            review_seconds,
            settlement_policy,
            redelivery,
            amount,
            terms_hash,
            milestone_count,
        )
    }

    /// Buyer-only. Proposes a longer grace period.
    pub fn propose_extension(ctx: Context<UpdateTerms>, grace_seconds: i64) -> Result<()> {
        instructions::terms::handle_propose_extension(ctx, grace_seconds)
    }

    /// Seller-only. Accepts the pending grace period.
    pub fn accept_extension(
        ctx: Context<UpdateTerms>,
        expected_version: u32,
        grace_seconds: i64,
    ) -> Result<()> {
        instructions::terms::handle_accept_extension(ctx, expected_version, grace_seconds)
    }

    /// Permissionless. Returns an undelivered agreement to the buyer.
    pub fn expire_agreement(ctx: Context<ExpireAgreement>) -> Result<()> {
        instructions::expire::handle_expire_agreement(ctx)
    }

    /// Permissionless. Returns a tranche to the buyer that the seller never
    /// delivered, or whose rejection it did not answer in time.
    pub fn expire_milestone(ctx: Context<ExpireMilestone>) -> Result<()> {
        instructions::expire::handle_expire_milestone(ctx)
    }
    /// Permissionless. Pays the seller for a delivery the buyer left unanswered
    /// past the review period, if both parties agreed to that before funding.
    pub fn release_agreement(ctx: Context<ReleaseAgreement>) -> Result<()> {
        instructions::release::handle_release_agreement(ctx)
    }

    /// Permissionless. The same, for one tranche.
    pub fn release_milestone(ctx: Context<ReleaseMilestone>) -> Result<()> {
        instructions::release::handle_release_milestone(ctx)
    }

    /// Upgrade authority only, once. Names who may pause.
    pub fn create_pause(ctx: Context<CreatePause>, authority: Pubkey) -> Result<()> {
        instructions::pause::handle_create_pause(ctx, authority)
    }

    /// Upgrade authority only. Replaces who may pause; changes no pause.
    pub fn set_pause_authority(ctx: Context<SetPauseAuthority>, authority: Pubkey) -> Result<()> {
        instructions::pause::handle_set_pause_authority(ctx, authority)
    }

    /// Pause authority only. Refuses new agreements and deposits for at most 72
    /// hours. Every way out of an existing agreement stays open.
    pub fn pause_ingress(ctx: Context<PauseIngress>, seconds: i64) -> Result<()> {
        instructions::pause::handle_pause_ingress(ctx, seconds)
    }
}
