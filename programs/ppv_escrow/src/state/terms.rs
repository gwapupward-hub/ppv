//! MAEP: the deadlines both parties accepted.
//!
//! Every rule takes `now` as an argument, so the exact boundaries are unit
//! tested without a validator. The boundary is one rule: an obligation may be
//! delivered while `now <= effective deadline`, and may expire only once
//! `now > effective deadline`.

use anchor_lang::prelude::*;

use crate::errors::EscrowError;
use crate::state::enums::SettlementPolicy;

pub const TERMS_SCHEMA_VERSION: u8 = 1;

/// No deadline or review period may reach further than this from the moment it
/// is agreed. Without a bound, "never" could be written as a very large number.
pub const MAX_HORIZON_SECONDS: i64 = 365 * 24 * 60 * 60;

/// The shortest review that may end in a release, or that a tranche may have:
/// there, only a rejection within the review leads back to a refund. A buyer
/// cannot agree, by oversight or by a client's default, to a review it has no
/// time to perform. It limits silence; an approval may come at any moment.
pub const MIN_RELEASE_REVIEW_SECONDS: i64 = 72 * 60 * 60;

/// The shortest time a seller has to answer a rejection. Without a floor, a
/// buyer could reject and take the tranche back before the seller noticed.
pub const MIN_REDELIVERY_SECONDS: i64 = 72 * 60 * 60;

/// Bounds how long one tranche can go back and forth.
pub const MAX_REDELIVERIES: u8 = 10;

/// What happens after the buyer rejects a tranche. The seller has `seconds` to
/// deliver again or dispute, and may deliver again at most `count` times. If it
/// does neither in time, the tranche goes back to the buyer.
#[derive(
    AnchorSerialize, AnchorDeserialize, Clone, Copy, Debug, Default, PartialEq, Eq, InitSpace,
)]
pub struct RedeliveryLimit {
    pub seconds: i64,
    pub count: u8,
}

impl RedeliveryLimit {
    /// Only tranches can be rejected, so for any other agreement a limit would
    /// be a promise nothing keeps.
    pub fn require_valid(&self, is_milestone_contract: bool) -> Result<()> {
        let valid = if is_milestone_contract {
            (MIN_REDELIVERY_SECONDS..=MAX_HORIZON_SECONDS).contains(&self.seconds)
                && self.count <= MAX_REDELIVERIES
        } else {
            *self == Self::default()
        };
        require!(valid, EscrowError::InvalidRedeliveryLimit);
        Ok(())
    }

    /// The last second at which the seller may answer a rejection.
    pub fn ends_at(&self, rejected_at: i64) -> Result<i64> {
        Ok(rejected_at
            .checked_add(self.seconds)
            .ok_or(EscrowError::Overflow)?)
    }

    pub fn require_answerable(&self, rejected_at: i64, now: i64) -> Result<()> {
        require!(
            now <= self.ends_at(rejected_at)?,
            EscrowError::RedeliveryWindowClosed
        );
        Ok(())
    }

    /// `delivered` is how often the tranche was delivered so far, at least once.
    pub fn require_count_left(&self, delivered: u32) -> Result<()> {
        require!(
            delivered <= u32::from(self.count),
            EscrowError::RedeliveriesUsedUp
        );
        Ok(())
    }
}

/// A separate account rather than new fields on the agreement: existing
/// agreement accounts keep their size and need no migration.
#[account]
#[derive(InitSpace)]
pub struct AgreementTerms {
    pub schema_version: u8,
    pub bump: u8,
    pub agreement: Pubkey,
    /// Bumped by every change both parties agreed to.
    pub version: u32,
    /// The version the seller accepted. Zero means not yet accepted.
    pub accepted_version: u32,
    pub delivery_deadline: i64,
    pub grace_seconds: i64,
    /// Runs from each delivery. What its end means is `settlement_policy`.
    pub review_seconds: i64,
    /// A buyer-proposed longer grace awaiting the seller, or zero.
    pub proposed_grace_seconds: i64,
    pub accepted_at: i64,
    pub settlement_policy: SettlementPolicy,
    pub redelivery: RedeliveryLimit,
    pub reserved: [u8; 22],
}

impl AgreementTerms {
    pub fn is_accepted(&self) -> bool {
        self.accepted_version != 0 && self.accepted_version == self.version
    }

    /// `base` is the agreement's or the tranche's delivery deadline.
    pub fn effective_deadline(&self, base: i64) -> Result<i64> {
        Ok(base
            .checked_add(self.grace_seconds)
            .ok_or(EscrowError::Overflow)?)
    }

    pub fn require_window_open(&self, base: i64, now: i64) -> Result<()> {
        require!(
            now <= self.effective_deadline(base)?,
            EscrowError::DeadlinePassed
        );
        Ok(())
    }

    pub fn require_expired(&self, base: i64, now: i64) -> Result<()> {
        require!(
            now > self.effective_deadline(base)?,
            EscrowError::DeadlineNotReached
        );
        Ok(())
    }

    pub fn releases_after_review(&self) -> bool {
        self.settlement_policy == SettlementPolicy::ReleaseAfterReview
    }

    /// The last second at which the buyer may still object to a delivery.
    pub fn review_deadline(&self, delivered_at: i64) -> Result<i64> {
        Ok(delivered_at
            .checked_add(self.review_seconds)
            .ok_or(EscrowError::Overflow)?)
    }

    /// The buyer objects while `now <= review deadline`; a release needs
    /// `now > review deadline`. An objection cannot follow the moment the
    /// payment became due, so it cannot be used to outrun the payment.
    pub fn require_review_open(&self, delivered_at: i64, now: i64) -> Result<()> {
        require!(
            !self.releases_after_review() || now <= self.review_deadline(delivered_at)?,
            EscrowError::ReviewEnded
        );
        Ok(())
    }

    /// Returns the review deadline that has passed.
    pub fn require_releasable(&self, delivered_at: i64, now: i64) -> Result<i64> {
        require!(self.is_accepted(), EscrowError::TermsNotAccepted);
        require!(
            self.releases_after_review(),
            EscrowError::ReleaseNotAuthorized
        );
        let review_deadline = self.review_deadline(delivered_at)?;
        require!(now > review_deadline, EscrowError::ReviewNotEnded);
        Ok(review_deadline)
    }

    pub fn require_valid(
        deadline: i64,
        grace: i64,
        review: i64,
        policy: SettlementPolicy,
        is_milestone_contract: bool,
        now: i64,
    ) -> Result<()> {
        require!(deadline > now && grace >= 0, EscrowError::InvalidDeadline);
        require!(
            (0..=MAX_HORIZON_SECONDS).contains(&review),
            EscrowError::InvalidDeadline
        );
        require!(
            review >= MIN_RELEASE_REVIEW_SECONDS
                || (policy == SettlementPolicy::Manual && !is_milestone_contract),
            EscrowError::ReviewTooShort
        );
        let end = deadline
            .checked_add(grace)
            .ok_or(EscrowError::InvalidDeadline)?;
        require!(
            end.saturating_sub(now) <= MAX_HORIZON_SECONDS,
            EscrowError::InvalidDeadline
        );
        Ok(())
    }

    /// The seller signs the values it saw, so acceptance cannot be applied to
    /// different ones.
    pub fn require_acceptable(
        &self,
        deadline: i64,
        grace: i64,
        review: i64,
        policy: SettlementPolicy,
        redelivery: RedeliveryLimit,
        now: i64,
    ) -> Result<()> {
        require!(!self.is_accepted(), EscrowError::TermsAlreadyAccepted);
        require!(
            deadline == self.delivery_deadline
                && grace == self.grace_seconds
                && review == self.review_seconds
                && policy == self.settlement_policy
                && redelivery == self.redelivery,
            EscrowError::TermsMismatch
        );
        self.require_window_open(self.delivery_deadline, now)
    }

    pub fn record_accepted(&mut self, now: i64) {
        self.accepted_version = self.version;
        self.accepted_at = now;
    }

    /// Grace only ever grows, and only while the current window is open, so an
    /// expired obligation is never brought back.
    pub fn require_extension_proposable(&self, grace: i64, now: i64) -> Result<()> {
        require!(self.is_accepted(), EscrowError::TermsNotAccepted);
        self.require_window_open(self.delivery_deadline, now)?;
        require!(grace > self.grace_seconds, EscrowError::InvalidDeadline);
        let end = self
            .delivery_deadline
            .checked_add(grace)
            .ok_or(EscrowError::InvalidDeadline)?;
        require!(
            end.saturating_sub(now) <= MAX_HORIZON_SECONDS,
            EscrowError::InvalidDeadline
        );
        Ok(())
    }

    pub fn require_extension_acceptable(
        &self,
        expected_version: u32,
        grace: i64,
        now: i64,
    ) -> Result<()> {
        require!(expected_version == self.version, EscrowError::TermsMismatch);
        require!(
            self.proposed_grace_seconds != 0 && grace == self.proposed_grace_seconds,
            EscrowError::TermsMismatch
        );
        self.require_window_open(self.delivery_deadline, now)
    }

    pub fn record_extension(&mut self, now: i64) -> Result<()> {
        self.grace_seconds = self.proposed_grace_seconds;
        self.proposed_grace_seconds = 0;
        self.version = self.version.checked_add(1).ok_or(EscrowError::Overflow)?;
        self.record_accepted(now);
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const NOW: i64 = 1_000;
    const LIMIT: RedeliveryLimit = RedeliveryLimit {
        seconds: MIN_REDELIVERY_SECONDS,
        count: 2,
    };

    fn terms() -> AgreementTerms {
        AgreementTerms {
            schema_version: TERMS_SCHEMA_VERSION,
            bump: 255,
            agreement: Pubkey::new_unique(),
            version: 1,
            accepted_version: 1,
            delivery_deadline: NOW + 100,
            grace_seconds: 10,
            review_seconds: 50,
            proposed_grace_seconds: 0,
            accepted_at: NOW,
            settlement_policy: SettlementPolicy::Manual,
            redelivery: LIMIT,
            reserved: [0; 22],
        }
    }

    #[test]
    fn delivery_and_expiry_never_overlap_at_the_boundary() {
        let t = terms();
        for (now, open) in [(NOW + 109, true), (NOW + 110, true), (NOW + 111, false)] {
            assert_eq!(t.require_window_open(NOW + 100, now).is_ok(), open);
            assert_eq!(t.require_expired(NOW + 100, now).is_ok(), !open);
        }
    }

    #[test]
    fn deadlines_are_bounded() {
        let ok = |d, g, r| {
            AgreementTerms::require_valid(d, g, r, SettlementPolicy::Manual, false, NOW).is_ok()
        };
        assert!(ok(NOW + 1, 0, 0));
        assert!(ok(NOW + MAX_HORIZON_SECONDS, 0, MAX_HORIZON_SECONDS));
        assert!(!ok(NOW, 0, 0));
        assert!(!ok(NOW + 1, -1, 0));
        assert!(!ok(NOW + 1, 0, -1));
        assert!(!ok(NOW + 1, 0, MAX_HORIZON_SECONDS + 1));
        assert!(!ok(NOW + MAX_HORIZON_SECONDS, 1, 0));
        assert!(!ok(NOW + 1, i64::MAX, 0));
    }

    #[test]
    fn acceptance_is_bound_to_the_values_and_happens_once() {
        let mut t = terms();
        t.accepted_version = 0;
        assert!(t
            .require_acceptable(NOW + 100, 10, 50, SettlementPolicy::Manual, LIMIT, NOW)
            .is_ok());
        assert!(t
            .require_acceptable(NOW + 101, 10, 50, SettlementPolicy::Manual, LIMIT, NOW)
            .is_err());
        assert!(t
            .require_acceptable(NOW + 100, 11, 50, SettlementPolicy::Manual, LIMIT, NOW)
            .is_err());
        assert!(t
            .require_acceptable(NOW + 100, 10, 49, SettlementPolicy::Manual, LIMIT, NOW)
            .is_err());
        assert!(t
            .require_acceptable(
                NOW + 100,
                10,
                50,
                SettlementPolicy::Manual,
                LIMIT,
                NOW + 111
            )
            .is_err());
        t.record_accepted(NOW);
        assert!(t
            .require_acceptable(NOW + 100, 10, 50, SettlementPolicy::Manual, LIMIT, NOW)
            .is_err());
    }

    #[test]
    fn a_release_or_a_tranche_needs_a_real_review_period() {
        let ok = |review, policy, tranches| {
            AgreementTerms::require_valid(NOW + 1, 0, review, policy, tranches, NOW).is_ok()
        };
        use SettlementPolicy::{Manual, ReleaseAfterReview};
        for (policy, tranches) in [
            (ReleaseAfterReview, false),
            (ReleaseAfterReview, true),
            (Manual, true),
        ] {
            assert!(!ok(0, policy, tranches));
            assert!(!ok(MIN_RELEASE_REVIEW_SECONDS - 1, policy, tranches));
            assert!(ok(MIN_RELEASE_REVIEW_SECONDS, policy, tranches));
        }
        assert!(ok(0, Manual, false));
    }

    #[test]
    fn the_policy_is_part_of_what_the_seller_accepts() {
        let mut t = terms();
        t.accepted_version = 0;
        let policy = SettlementPolicy::ReleaseAfterReview;
        assert!(t
            .require_acceptable(NOW + 100, 10, 50, policy, LIMIT, NOW)
            .is_err());
    }

    #[test]
    fn the_redelivery_limit_is_part_of_what_the_seller_accepts() {
        let mut t = terms();
        t.accepted_version = 0;
        let accept = |limit| {
            t.require_acceptable(NOW + 100, 10, 50, SettlementPolicy::Manual, limit, NOW)
                .is_ok()
        };
        assert!(accept(LIMIT));
        assert!(!accept(RedeliveryLimit { count: 1, ..LIMIT }));
        assert!(!accept(RedeliveryLimit {
            seconds: LIMIT.seconds + 1,
            ..LIMIT
        }));
    }

    #[test]
    fn redelivery_limits_are_bounded_and_only_for_tranches() {
        let ok = |seconds, count| {
            RedeliveryLimit { seconds, count }
                .require_valid(true)
                .is_ok()
        };
        assert!(ok(MIN_REDELIVERY_SECONDS, 0));
        assert!(ok(MAX_HORIZON_SECONDS, MAX_REDELIVERIES));
        assert!(!ok(MIN_REDELIVERY_SECONDS - 1, 2));
        assert!(!ok(MAX_HORIZON_SECONDS + 1, 2));
        assert!(!ok(MIN_REDELIVERY_SECONDS, MAX_REDELIVERIES + 1));
        assert!(!ok(0, 0));
        assert!(RedeliveryLimit::default().require_valid(false).is_ok());
        assert!(LIMIT.require_valid(false).is_err());
    }

    #[test]
    fn a_rejection_can_be_answered_until_its_window_ends_and_no_oftener_than_agreed() {
        let end = NOW + LIMIT.seconds;
        for (delivered, now, open) in [
            (1, end, true),
            (2, end, true),
            (3, end, false),
            (1, end + 1, false),
        ] {
            let answerable = LIMIT.require_count_left(delivered).is_ok()
                && LIMIT.require_answerable(NOW, now).is_ok();
            assert_eq!(answerable, open);
        }
        // The last rejection can still be disputed.
        assert!(LIMIT.require_answerable(NOW, end).is_ok());
        assert!(LIMIT.require_answerable(NOW, end + 1).is_err());
    }

    #[test]
    fn objection_and_release_never_overlap() {
        let mut t = terms();
        // Without the policy an objection has no last moment and nothing is
        // ever released.
        assert!(t.require_review_open(NOW, i64::MAX).is_ok());
        assert!(t.require_releasable(NOW, i64::MAX).is_err());
        t.settlement_policy = SettlementPolicy::ReleaseAfterReview;
        for (now, open) in [(NOW + 49, true), (NOW + 50, true), (NOW + 51, false)] {
            assert_eq!(t.require_review_open(NOW, now).is_ok(), open);
            assert_eq!(t.require_releasable(NOW, now).is_ok(), !open);
        }
        t.accepted_version = 0;
        assert!(t.require_releasable(NOW, NOW + 51).is_err());
    }

    #[test]
    fn grace_only_grows_and_never_revives_an_expired_obligation() {
        let mut t = terms();
        assert!(t.require_extension_proposable(10, NOW).is_err());
        assert!(t.require_extension_proposable(9, NOW).is_err());
        assert!(t.require_extension_proposable(20, NOW + 110).is_ok());
        assert!(t.require_extension_proposable(20, NOW + 111).is_err());
        t.proposed_grace_seconds = 20;
        assert!(t.require_extension_acceptable(1, 21, NOW).is_err());
        assert!(t.require_extension_acceptable(2, 20, NOW).is_err());
        assert!(t.require_extension_acceptable(1, 20, NOW + 111).is_err());
        assert!(t.require_extension_acceptable(1, 20, NOW + 110).is_ok());
        t.record_extension(NOW).unwrap();
        assert_eq!((t.version, t.grace_seconds), (2, 20));
        assert!(t.is_accepted());
        assert!(t.require_extension_acceptable(1, 20, NOW).is_err());
    }
}
