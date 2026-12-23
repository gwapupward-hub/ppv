use anchor_lang::prelude::*;

use crate::errors::EscrowError;
use crate::state::enums::{AgreementState, AgreementType, DisputeOutcome};

/// Version 2 agreements must have accepted deadlines before funding. Version 1
/// accounts have none and keep behaving as they did, except that ordinary
/// settlement now needs the buyer's approval.
pub const AGREEMENT_SCHEMA_VERSION: u8 = 2;

/// One agreement is one custody namespace: its own PDA, its own vault
/// authority, its own vault. Nothing here is shared between agreements.
#[account]
#[derive(InitSpace)]
pub struct EscrowAgreement {
    pub schema_version: u8,
    pub bump: u8,
    pub vault_authority_bump: u8,
    pub vault_bump: u8,
    /// Buyer. Funds the escrow and pays for the accounts.
    pub creator: Pubkey,
    /// Seller. Performs the work and receives settlement.
    pub counterparty: Pubkey,
    pub agreement_id: u64,
    pub agreement_type: AgreementType,
    /// Fixed at initialization and never rewritten (Invariant 7).
    pub mint: Pubkey,
    pub vault: Pubkey,
    /// The exact amount `fund` moves in and `settle` moves out.
    pub amount: u64,
    /// SHA-256 commitment to the canonical terms document.
    pub terms_hash: [u8; 32],
    pub state: AgreementState,
    pub created_at: i64,
    pub funded_at: i64,
    pub completed_at: i64,
    pub settled_at: i64,
    /// Number of proofs anchored to this agreement. Also the index the next
    /// one gets, which is what keeps proof indices dense and ordered instead
    /// of client-chosen and sparse.
    pub proof_count: u32,
    /// The approved proof settlement cited, or the default address when it
    /// cited none. Recording it here makes a settlement auditable from the
    /// account alone, without replaying its event.
    pub settlement_proof: Pubkey,
    /// Who opened the dispute, or the default address when none was opened.
    pub dispute_opened_by: Pubkey,
    /// When the agreement last changed state by a Phase 5 path — cancelled,
    /// disputed, or refunded. The earlier per-state timestamps stay as they
    /// are; adding one field per state would duplicate the event log on chain,
    /// which is the thing receipts exist to avoid.
    pub state_changed_at: i64,
    /// How many milestones exist, and the index the next one gets.
    pub milestone_count: u32,
    /// How many have settled. The agreement itself settles when the last does.
    pub milestones_settled: u32,
    /// Sum of the milestone amounts created so far. Must equal `amount` before
    /// a milestone contract can be funded.
    pub milestone_total: u64,
    /// How much has left the vault for this agreement, by any path.
    pub settled_total: u64,
    /// The evidence the buyer cited when approving settlement, or the default
    /// address. Occupies formerly reserved bytes; zero on existing accounts.
    pub approved_evidence: Pubkey,
    /// Returned to the buyer by tranche expiry or a split. The other 8 formerly
    /// reserved bytes.
    pub expired_total: u64,
}

impl EscrowAgreement {
    pub fn buyer(&self) -> Pubkey {
        self.creator
    }

    pub fn seller(&self) -> Pubkey {
        self.counterparty
    }

    /// Whether the wallet that will be paid is known yet. Only a bounty can
    /// exist without one, and only before it is selected.
    pub fn has_counterparty(&self) -> bool {
        self.counterparty != Pubkey::default()
    }

    /// A bounty escrows before it knows who will be paid — that is the point:
    /// applicants can see the money exists before doing the work. The sponsor
    /// names the winner once, and from that moment the payee is frozen exactly
    /// as it is for every other agreement.
    pub fn require_counterparty_assignable(&self, signer: &Pubkey) -> Result<()> {
        require_keys_eq!(*signer, self.creator, EscrowError::NotTheBuyer);
        require!(
            self.agreement_type == AgreementType::Bounty,
            EscrowError::WrongAgreementType
        );
        require!(
            !self.has_counterparty(),
            EscrowError::CounterpartyAlreadyAssigned
        );
        require!(
            matches!(self.state, AgreementState::Open | AgreementState::Funded),
            EscrowError::BadState
        );
        Ok(())
    }

    pub fn record_counterparty(&mut self, winner: Pubkey, now: i64) -> Result<()> {
        require!(
            winner != Pubkey::default() && winner != self.creator,
            EscrowError::InvalidCounterparty
        );
        self.counterparty = winner;
        self.state_changed_at = now;
        Ok(())
    }

    /// True for agreements whose money is released in tranches rather than in
    /// one payment at the end.
    pub fn is_milestone_contract(&self) -> bool {
        self.agreement_type == AgreementType::MilestoneContract
    }

    /// What the vault still owes this agreement. Every payout path pays this,
    /// not `amount`: once milestones have released part of the escrow, the
    /// remainder is all there is to settle or return.
    pub fn remaining(&self) -> u64 {
        self.amount
            .saturating_sub(self.settled_total)
            .saturating_sub(self.expired_total)
    }

    /// Computed, checked, and only then written.
    ///
    /// Anchor unwinds the account on a returned error, so writing first and
    /// validating after happens to be safe on chain today. It is still the
    /// inverse of the rule the rest of this file follows — decide, then
    /// record — and it leaves the struct holding a total the agreement never
    /// paid for as long as the error is in flight. Any caller that ever
    /// inspects the account after a failed call, or handles the error rather
    /// than propagating it, would read custody accounting that is wrong.
    pub fn record_payout(&mut self, paid: u64) -> Result<()> {
        let total = self
            .settled_total
            .checked_add(paid)
            .ok_or(EscrowError::Overflow)?;
        require!(
            total
                .checked_add(self.expired_total)
                .is_some_and(|gone| gone <= self.amount),
            EscrowError::CustodyMismatch
        );
        self.settled_total = total;
        Ok(())
    }

    /// The default address is nobody.
    ///
    /// An unclaimed bounty stores `Pubkey::default()` in `counterparty`, so a
    /// naive comparison makes that address look like the seller. Nothing can
    /// sign for it, but a *destination* does not sign — it is named — and a
    /// token account can be owned by any address at all. Excluding it here
    /// keeps "is this a party" answerable without every caller first asking
    /// whether the payee exists.
    pub fn is_party(&self, signer: &Pubkey) -> bool {
        if *signer == Pubkey::default() {
            return false;
        }
        *signer == self.creator || *signer == self.counterparty
    }

    /// Every guard is expressed as a `require_*` that runs *before* any token
    /// movement, paired with a `record_*` that runs only after custody has
    /// actually settled. Protocol state is never written on the strength of a
    /// transfer that has not happened yet.
    pub fn require_fundable(&self, signer: &Pubkey) -> Result<()> {
        require_keys_eq!(*signer, self.creator, EscrowError::NotTheBuyer);
        require!(self.state == AgreementState::Open, EscrowError::BadState);
        Ok(())
    }

    pub fn record_funded(&mut self, now: i64) -> AgreementState {
        let previous = self.state;
        self.state = AgreementState::Funded;
        self.funded_at = now;
        previous
    }

    pub fn require_completable(&self, signer: &Pubkey) -> Result<()> {
        // Nobody can sign as the default address, so an unselected bounty is
        // already unreachable here. Saying so explicitly costs nothing and
        // means a reader does not have to derive it.
        require!(
            self.has_counterparty(),
            EscrowError::CounterpartyNotAssigned
        );
        require_keys_eq!(*signer, self.counterparty, EscrowError::NotTheSeller);
        require!(self.state == AgreementState::Funded, EscrowError::BadState);
        // A milestone contract has no single moment of completion; each
        // milestone is submitted, approved and settled on its own.
        require!(
            !self.is_milestone_contract(),
            EscrowError::WrongAgreementType
        );
        Ok(())
    }

    pub fn record_completed(&mut self, now: i64) -> AgreementState {
        let previous = self.state;
        self.state = AgreementState::Completed;
        self.completed_at = now;
        previous
    }

    /// Either party may trigger settlement. That is safe because the
    /// destination is constrained to the seller's own token account, so a
    /// buyer-initiated settlement can only pay the seller; it is not a
    /// permissionless crank, because a third party has no business touching
    /// custody in the kernel.
    pub fn require_settleable(&self, signer: &Pubkey) -> Result<()> {
        require!(
            self.has_counterparty(),
            EscrowError::CounterpartyNotAssigned
        );
        require!(self.is_party(signer), EscrowError::NotAParty);
        require!(
            self.state != AgreementState::Completed,
            EscrowError::SettlementNotApproved
        );
        require!(
            self.state == AgreementState::Approved,
            EscrowError::BadState
        );
        Ok(())
    }

    pub fn requires_terms(&self) -> bool {
        self.schema_version >= 2
    }

    /// OF-ESC-01: delivery (`mark_completed`), the buyer's approval and the
    /// payout are three separate acts. The arguments are what the buyer saw,
    /// so a signature cannot be applied to anything else.
    pub fn require_approvable(
        &self,
        signer: &Pubkey,
        amount: u64,
        recipient: &Pubkey,
        terms_hash: &[u8; 32],
    ) -> Result<()> {
        require!(
            self.has_counterparty(),
            EscrowError::CounterpartyNotAssigned
        );
        require_keys_eq!(*signer, self.creator, EscrowError::NotTheBuyer);
        require!(
            self.state != AgreementState::Approved,
            EscrowError::SettlementAlreadyApproved
        );
        require!(
            self.state == AgreementState::Completed,
            EscrowError::BadState
        );
        require!(amount == self.remaining(), EscrowError::ApprovalMismatch);
        require!(
            *recipient == self.counterparty,
            EscrowError::ApprovalMismatch
        );
        require!(
            *terms_hash == self.terms_hash,
            EscrowError::ApprovalMismatch
        );
        Ok(())
    }

    pub fn record_approved(&mut self, evidence: Pubkey, now: i64) -> AgreementState {
        let previous = self.state;
        self.state = AgreementState::Approved;
        self.approved_evidence = evidence;
        self.state_changed_at = now;
        previous
    }

    /// A citation is optional, but if there is one it must be the evidence the
    /// buyer named.
    pub fn require_cited_as_approved(&self, cited: Option<Pubkey>) -> Result<()> {
        require!(
            !matches!(cited, Some(proof) if proof != self.approved_evidence),
            EscrowError::ApprovedEvidenceMismatch
        );
        Ok(())
    }

    /// Undelivered, undisputed and unapproved: the only shape that may expire.
    pub fn require_expirable(&self) -> Result<()> {
        require!(
            !self.is_milestone_contract(),
            EscrowError::WrongAgreementType
        );
        require!(self.state == AgreementState::Funded, EscrowError::BadState);
        Ok(())
    }

    /// Delivered in one piece and not yet answered by the buyer.
    pub fn require_releasable(&self) -> Result<()> {
        require!(
            !self.is_milestone_contract(),
            EscrowError::WrongAgreementType
        );
        require!(
            self.state == AgreementState::Completed,
            EscrowError::BadState
        );
        Ok(())
    }

    /// A tranche whose outcome was already due when a dispute was opened keeps
    /// it, so a late dispute can hold neither a refund nor a release. `Disputed`
    /// keeps the time the dispute opened in `state_changed_at`.
    pub fn require_tranche_undisputed(&self, due_at: i64) -> Result<()> {
        require!(
            self.is_milestone_contract(),
            EscrowError::WrongAgreementType
        );
        require!(
            self.state == AgreementState::Funded
                || (self.state == AgreementState::Disputed && self.state_changed_at > due_at),
            EscrowError::BadState
        );
        Ok(())
    }

    /// An approved tranche stays payable if a dispute is opened afterwards.
    pub fn require_milestone_payable(&self) -> Result<()> {
        require!(
            self.is_milestone_contract(),
            EscrowError::WrongAgreementType
        );
        require!(
            matches!(
                self.state,
                AgreementState::Funded | AgreementState::Disputed
            ),
            EscrowError::BadState
        );
        Ok(())
    }

    /// Returns a tranche's share to the buyer. The agreement ends when nothing
    /// is left: settled if any tranche was paid, otherwise refunded.
    pub fn record_milestone_expired(&mut self, amount: u64, now: i64) -> Result<()> {
        let expired = self
            .expired_total
            .checked_add(amount)
            .ok_or(EscrowError::Overflow)?;
        require!(
            expired
                .checked_add(self.settled_total)
                .is_some_and(|gone| gone <= self.amount),
            EscrowError::CustodyMismatch
        );
        self.expired_total = expired;
        if self.remaining() == 0 {
            if self.settled_total > 0 {
                self.state = AgreementState::Settled;
                self.settled_at = now;
            } else {
                self.state = AgreementState::Refunded;
            }
            self.state_changed_at = now;
        }
        Ok(())
    }

    /// Milestones are planned before the money arrives, so the buyer funds a
    /// schedule it has already seen in full and the seller knows every tranche
    /// is covered.
    pub fn require_milestone_creatable(&self, signer: &Pubkey) -> Result<()> {
        require_keys_eq!(*signer, self.creator, EscrowError::NotTheBuyer);
        require!(
            self.is_milestone_contract(),
            EscrowError::WrongAgreementType
        );
        require!(self.state == AgreementState::Open, EscrowError::BadState);
        Ok(())
    }

    /// Same discipline as `record_payout`: the schedule is validated before it
    /// is written, so a refused milestone leaves the count and the total
    /// exactly as they were.
    pub fn record_milestone(&mut self, amount: u64) -> Result<u32> {
        let index = self.milestone_count;
        let count = index.checked_add(1).ok_or(EscrowError::Overflow)?;
        let total = self
            .milestone_total
            .checked_add(amount)
            .ok_or(EscrowError::Overflow)?;
        // The schedule can never promise more than the escrow will hold.
        require!(total <= self.amount, EscrowError::MilestoneTotalMismatch);
        self.milestone_count = count;
        self.milestone_total = total;
        Ok(index)
    }

    /// Milestone work happens against escrowed money, and stops while disputed.
    pub fn require_milestone_active(&self) -> Result<()> {
        require!(
            self.is_milestone_contract(),
            EscrowError::WrongAgreementType
        );
        require!(self.state == AgreementState::Funded, EscrowError::BadState);
        Ok(())
    }

    /// Records a settled milestone, and reports whether it was the last one —
    /// the moment the agreement itself is finished.
    pub fn record_milestone_settled(&mut self, paid: u64, now: i64) -> Result<bool> {
        let settled = self
            .milestones_settled
            .checked_add(1)
            .ok_or(EscrowError::Overflow)?;
        self.record_payout(paid)?;
        self.milestones_settled = settled;
        let finished = self.remaining() == 0;
        if finished {
            self.state = AgreementState::Settled;
            self.settled_at = now;
        }
        Ok(finished)
    }

    /// The window in which the agreement still accepts facts about itself.
    /// Before funding there is nothing escrowed to say anything about; after
    /// settlement the record is closed.
    pub fn is_live(&self) -> bool {
        matches!(
            self.state,
            AgreementState::Funded
                | AgreementState::Completed
                | AgreementState::Approved
                | AgreementState::Disputed
        )
    }

    /// Abandoning an agreement nobody funded. Cancellation and refund are not
    /// the same act and must never share a path: this one moves no money
    /// because there is none to move, and the check that keeps it that way is
    /// the `Open` requirement.
    pub fn require_cancellable(&self, signer: &Pubkey) -> Result<()> {
        require_keys_eq!(*signer, self.creator, EscrowError::NotTheBuyer);
        require!(self.state == AgreementState::Open, EscrowError::BadState);
        Ok(())
    }

    pub fn record_cancelled(&mut self, now: i64) -> AgreementState {
        let previous = self.state;
        self.state = AgreementState::Cancelled;
        self.state_changed_at = now;
        previous
    }

    /// Either party may raise a dispute over money already escrowed. Doing so
    /// halts the normal settlement path, because `settle` demands `Completed`
    /// and this state is not it (Invariant 9).
    pub fn require_disputable(&self, signer: &Pubkey) -> Result<()> {
        // A dispute is between two parties. An unclaimed bounty has one, and
        // `Disputed` is a state it could not leave: `select_counterparty`
        // wants `Open` or `Funded`, and both payout paths want a payee.
        require!(
            self.has_counterparty(),
            EscrowError::CounterpartyNotAssigned
        );
        require!(self.is_party(signer), EscrowError::NotAParty);
        require!(
            matches!(
                self.state,
                AgreementState::Funded | AgreementState::Completed
            ),
            EscrowError::BadState
        );
        // Approval is final: `Approved` is not in the list above, so a later
        // dispute cannot take it back.
        Ok(())
    }

    pub fn record_disputed(&mut self, opened_by: Pubkey, now: i64) -> AgreementState {
        let previous = self.state;
        self.state = AgreementState::Disputed;
        self.dispute_opened_by = opened_by;
        self.state_changed_at = now;
        previous
    }

    /// Resolution by concession: the signer gives up its own claim, and the
    /// beneficiary is the other party. Nobody can direct this agreement's money
    /// to a party that did not have it conceded to them, and no third party is
    /// trusted to decide, because none is consulted.
    pub fn require_resolvable(&self, signer: &Pubkey, beneficiary: &Pubkey) -> Result<()> {
        require!(
            self.has_counterparty(),
            EscrowError::CounterpartyNotAssigned
        );
        require!(
            self.state == AgreementState::Disputed,
            EscrowError::BadState
        );
        require!(self.is_party(signer), EscrowError::NotAParty);
        require!(self.is_party(beneficiary), EscrowError::NotAParty);
        require!(signer != beneficiary, EscrowError::CannotConcedeToSelf);
        Ok(())
    }

    /// Resolution by agreement: both parties sign one division of what the vault
    /// still owes. The sum must be exact, so if a tranche is paid between the
    /// signing and the execution, the split fails instead of dividing a
    /// different amount. An agreement can be disputed only once, so naming it
    /// also names the dispute. A side that gets nothing is a concession, which
    /// needs only one signature.
    pub fn require_splittable(
        &self,
        buyer: &Pubkey,
        seller: &Pubkey,
        buyer_amount: u64,
        seller_amount: u64,
    ) -> Result<()> {
        require_keys_eq!(*buyer, self.creator, EscrowError::NotTheBuyer);
        require_keys_eq!(*seller, self.counterparty, EscrowError::NotTheSeller);
        require!(
            self.state == AgreementState::Disputed,
            EscrowError::BadState
        );
        require!(
            buyer_amount > 0
                && seller_amount > 0
                && buyer_amount.checked_add(seller_amount) == Some(self.remaining()),
            EscrowError::SplitMismatch
        );
        Ok(())
    }

    /// Each share goes to the total that names it, so the account alone shows
    /// who received what.
    pub fn record_split(&mut self, buyer_amount: u64, seller_amount: u64, now: i64) -> Result<()> {
        let expired = self
            .expired_total
            .checked_add(buyer_amount)
            .ok_or(EscrowError::Overflow)?;
        self.record_payout(seller_amount)?;
        self.expired_total = expired;
        self.record_settled(now);
        self.state_changed_at = now;
        Ok(())
    }

    /// A seller giving the money back without an argument. Restricted to the
    /// seller because it is the seller's claim being surrendered; a buyer who
    /// wants its money back over the seller's objection has to dispute.
    pub fn require_refundable(&self, signer: &Pubkey) -> Result<()> {
        require!(
            self.has_counterparty(),
            EscrowError::CounterpartyNotAssigned
        );
        require_keys_eq!(*signer, self.counterparty, EscrowError::NotTheSeller);
        require!(
            matches!(
                self.state,
                AgreementState::Funded | AgreementState::Completed | AgreementState::Approved
            ),
            EscrowError::BadState
        );
        Ok(())
    }

    pub fn record_refunded(&mut self, now: i64) -> AgreementState {
        let previous = self.state;
        self.state = AgreementState::Refunded;
        self.state_changed_at = now;
        previous
    }

    /// Which side a resolution favours, derived from who receives the money.
    pub fn outcome_for(&self, beneficiary: &Pubkey) -> DisputeOutcome {
        if *beneficiary == self.counterparty {
            DisputeOutcome::SellerPaid
        } else {
            DisputeOutcome::BuyerRefunded
        }
    }

    /// Evidence may be anchored while the agreement is live. Submission is not
    /// a state transition: it adds a fact, and no custody or lifecycle
    /// consequence follows from it on its own.
    pub fn require_proof_submittable(&self, signer: &Pubkey) -> Result<()> {
        require!(self.is_party(signer), EscrowError::NotAParty);
        require!(self.is_live(), EscrowError::BadState);
        Ok(())
    }

    pub fn record_proof(&mut self) -> Result<u32> {
        let index = self.proof_count;
        self.proof_count = self
            .proof_count
            .checked_add(1)
            .ok_or(EscrowError::Overflow)?;
        Ok(index)
    }

    pub fn record_settled(&mut self, now: i64) -> AgreementState {
        let previous = self.state;
        self.state = AgreementState::Settled;
        self.settled_at = now;
        previous
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const TERMS: [u8; 32] = [9; 32];

    fn open(buyer: Pubkey, seller: Pubkey) -> EscrowAgreement {
        EscrowAgreement {
            schema_version: AGREEMENT_SCHEMA_VERSION,
            bump: 254,
            vault_authority_bump: 253,
            vault_bump: 252,
            creator: buyer,
            counterparty: seller,
            agreement_id: 42,
            agreement_type: AgreementType::Escrow,
            mint: Pubkey::new_unique(),
            vault: Pubkey::new_unique(),
            amount: 100,
            terms_hash: TERMS,
            state: AgreementState::Open,
            created_at: 10,
            funded_at: 0,
            completed_at: 0,
            settled_at: 0,
            proof_count: 0,
            settlement_proof: Pubkey::default(),
            dispute_opened_by: Pubkey::default(),
            state_changed_at: 0,
            milestone_count: 0,
            milestones_settled: 0,
            milestone_total: 0,
            settled_total: 0,
            approved_evidence: Pubkey::default(),
            expired_total: 0,
        }
    }

    fn parties() -> (Pubkey, Pubkey, Pubkey) {
        (
            Pubkey::new_unique(),
            Pubkey::new_unique(),
            Pubkey::new_unique(),
        )
    }

    #[test]
    fn a_split_needs_both_parties_a_dispute_and_the_exact_sum() {
        let (buyer, seller, other) = parties();
        let mut a = open(buyer, seller);
        a.record_funded(20);
        assert!(a.require_splittable(&buyer, &seller, 40, 60).is_err());
        a.record_disputed(buyer, 30);
        assert!(a.require_splittable(&buyer, &seller, 40, 60).is_ok());
        assert!(a.require_splittable(&buyer, &other, 40, 60).is_err());
        assert!(a.require_splittable(&other, &seller, 40, 60).is_err());
        for (b, s) in [(40, 59), (40, 61), (0, 100), (100, 0), (u64::MAX, 101)] {
            assert!(a.require_splittable(&buyer, &seller, b, s).is_err());
        }
        a.record_split(40, 60, 50).unwrap();
        assert_eq!((a.settled_total, a.expired_total), (60, 40));
        assert_eq!((a.remaining(), a.state), (0, AgreementState::Settled));
        assert!(a.require_splittable(&buyer, &seller, 40, 60).is_err());
    }

    #[test]
    fn happy_path_walks_the_whole_lifecycle() {
        let (buyer, seller, _) = parties();
        let mut agreement = open(buyer, seller);

        agreement.require_fundable(&buyer).unwrap();
        assert_eq!(agreement.record_funded(20), AgreementState::Open);

        agreement.require_completable(&seller).unwrap();
        assert_eq!(agreement.record_completed(30), AgreementState::Funded);

        let (amount, terms) = (agreement.amount, agreement.terms_hash);
        agreement
            .require_approvable(&buyer, amount, &seller, &terms)
            .unwrap();
        assert_eq!(
            agreement.record_approved(Pubkey::default(), 35),
            AgreementState::Completed
        );
        agreement.require_settleable(&buyer).unwrap();
        assert_eq!(agreement.record_settled(40), AgreementState::Approved);

        assert_eq!(agreement.state, AgreementState::Settled);
        assert_eq!(
            (
                agreement.funded_at,
                agreement.completed_at,
                agreement.settled_at
            ),
            (20, 30, 40)
        );
    }

    #[test]
    fn only_the_buyer_can_fund() {
        let (buyer, seller, attacker) = parties();
        let agreement = open(buyer, seller);
        assert!(agreement.require_fundable(&seller).is_err());
        assert!(agreement.require_fundable(&attacker).is_err());
        assert!(agreement.require_fundable(&buyer).is_ok());
    }

    #[test]
    fn funding_twice_is_rejected() {
        let (buyer, seller, _) = parties();
        let mut agreement = open(buyer, seller);
        agreement.require_fundable(&buyer).unwrap();
        agreement.record_funded(20);
        assert!(agreement.require_fundable(&buyer).is_err());
    }

    #[test]
    fn completion_requires_funding_and_the_seller() {
        let (buyer, seller, attacker) = parties();
        let mut agreement = open(buyer, seller);

        // Complete before funding.
        assert!(agreement.require_completable(&seller).is_err());

        agreement.record_funded(20);
        assert!(agreement.require_completable(&buyer).is_err());
        assert!(agreement.require_completable(&attacker).is_err());
        assert!(agreement.require_completable(&seller).is_ok());
    }

    #[test]
    fn completion_cannot_repeat() {
        let (buyer, seller, _) = parties();
        let mut agreement = open(buyer, seller);
        agreement.record_funded(20);
        agreement.require_completable(&seller).unwrap();
        agreement.record_completed(30);
        assert!(agreement.require_completable(&seller).is_err());
    }

    #[test]
    fn settlement_is_illegal_before_completion() {
        let (buyer, seller, _) = parties();
        let mut agreement = open(buyer, seller);

        assert!(agreement.require_settleable(&seller).is_err()); // Open
        agreement.record_funded(20);
        assert!(agreement.require_settleable(&seller).is_err()); // Funded
        agreement.record_completed(30);
        assert!(agreement.require_settleable(&seller).is_err()); // Completed
        agreement.record_approved(Pubkey::default(), 35);
        assert!(agreement.require_settleable(&seller).is_ok());
    }

    #[test]
    fn double_settlement_is_impossible() {
        let (buyer, seller, _) = parties();
        let mut agreement = open(buyer, seller);
        agreement.record_funded(20);
        agreement.record_completed(30);
        agreement.record_approved(Pubkey::default(), 35);
        agreement.require_settleable(&seller).unwrap();
        agreement.record_settled(40);

        assert!(agreement.require_settleable(&seller).is_err());
        assert!(agreement.require_settleable(&buyer).is_err());
    }

    #[test]
    fn an_outsider_can_do_nothing() {
        let (buyer, seller, attacker) = parties();
        let mut agreement = open(buyer, seller);
        agreement.record_funded(20);
        agreement.record_completed(30);
        assert!(agreement.require_settleable(&attacker).is_err());
    }

    #[test]
    fn evidence_can_be_anchored_only_while_the_agreement_is_live() {
        let (buyer, seller, attacker) = parties();
        let mut agreement = open(buyer, seller);

        // Nothing has been escrowed yet, so there is nothing to deliver against.
        assert!(agreement.require_proof_submittable(&seller).is_err());

        agreement.record_funded(20);
        assert!(agreement.require_proof_submittable(&seller).is_ok());
        assert!(agreement.require_proof_submittable(&buyer).is_ok());
        assert!(agreement.require_proof_submittable(&attacker).is_err());

        agreement.record_completed(30);
        assert!(agreement.require_proof_submittable(&seller).is_ok());

        // Settlement closes the record. Evidence cannot be added to a finished
        // agreement after the money has moved.
        agreement.record_settled(40);
        assert!(agreement.require_proof_submittable(&seller).is_err());
    }

    #[test]
    fn proof_indices_are_dense_and_assigned_by_the_agreement() {
        let (buyer, seller, _) = parties();
        let mut agreement = open(buyer, seller);
        assert_eq!(agreement.record_proof().unwrap(), 0);
        assert_eq!(agreement.record_proof().unwrap(), 1);
        assert_eq!(agreement.record_proof().unwrap(), 2);
        assert_eq!(agreement.proof_count, 3);
    }

    #[test]
    fn cancellation_is_only_for_an_agreement_nobody_funded() {
        let (buyer, seller, attacker) = parties();
        let mut agreement = open(buyer, seller);

        assert!(agreement.require_cancellable(&seller).is_err());
        assert!(agreement.require_cancellable(&attacker).is_err());
        assert!(agreement.require_cancellable(&buyer).is_ok());

        // Once money is escrowed, giving it back is a refund, not a
        // cancellation, and it has to move custody.
        agreement.record_funded(20);
        assert!(agreement.require_cancellable(&buyer).is_err());
    }

    #[test]
    fn a_dispute_halts_settlement() {
        let (buyer, seller, attacker) = parties();
        let mut agreement = open(buyer, seller);

        assert!(
            agreement.require_disputable(&buyer).is_err(),
            "nothing escrowed yet"
        );
        agreement.record_funded(20);
        assert!(agreement.require_disputable(&attacker).is_err());
        assert!(agreement.require_disputable(&buyer).is_ok());

        agreement.record_completed(30);
        assert_eq!(
            agreement.record_disputed(seller, 40),
            AgreementState::Completed
        );
        assert_eq!(agreement.dispute_opened_by, seller);

        // Invariant 9, and not as a separate check: settlement demands
        // Completed, and the agreement is no longer in it.
        assert!(agreement.require_settleable(&buyer).is_err());
        assert!(agreement.require_completable(&seller).is_err());
    }

    #[test]
    fn resolution_gives_the_money_to_the_other_party() {
        let (buyer, seller, attacker) = parties();
        let mut agreement = open(buyer, seller);
        agreement.record_funded(20);
        agreement.record_disputed(buyer, 30);

        // Each party can only concede: neither can direct the money to itself.
        assert!(agreement.require_resolvable(&buyer, &seller).is_ok());
        assert!(agreement.require_resolvable(&seller, &buyer).is_ok());
        assert!(agreement.require_resolvable(&buyer, &buyer).is_err());
        assert!(agreement.require_resolvable(&seller, &seller).is_err());
        assert!(agreement.require_resolvable(&attacker, &seller).is_err());
        assert!(agreement.require_resolvable(&buyer, &attacker).is_err());

        assert_eq!(agreement.outcome_for(&seller), DisputeOutcome::SellerPaid);
        assert_eq!(agreement.outcome_for(&buyer), DisputeOutcome::BuyerRefunded);
    }

    #[test]
    fn only_a_disputed_agreement_can_be_resolved() {
        let (buyer, seller, _) = parties();
        let mut agreement = open(buyer, seller);
        assert!(agreement.require_resolvable(&buyer, &seller).is_err());
        agreement.record_funded(20);
        assert!(agreement.require_resolvable(&buyer, &seller).is_err());
        agreement.record_completed(30);
        assert!(agreement.require_resolvable(&buyer, &seller).is_err());
    }

    #[test]
    fn a_refund_is_the_sellers_to_give() {
        let (buyer, seller, attacker) = parties();
        let mut agreement = open(buyer, seller);

        assert!(
            agreement.require_refundable(&seller).is_err(),
            "nothing escrowed yet"
        );
        agreement.record_funded(20);
        // A buyer wanting its money back over the seller's objection has to
        // dispute; it cannot simply take it.
        assert!(agreement.require_refundable(&buyer).is_err());
        assert!(agreement.require_refundable(&attacker).is_err());
        assert!(agreement.require_refundable(&seller).is_ok());

        assert_eq!(agreement.record_refunded(40), AgreementState::Funded);
        assert!(agreement.state.is_terminal());
        assert!(agreement.require_refundable(&seller).is_err());
    }

    #[test]
    fn every_ending_is_final() {
        let (buyer, seller, _) = parties();
        for ending in ["cancelled", "refunded", "settled"] {
            let mut agreement = open(buyer, seller);
            match ending {
                "cancelled" => {
                    agreement.record_cancelled(20);
                }
                "refunded" => {
                    agreement.record_funded(20);
                    agreement.record_refunded(30);
                }
                _ => {
                    agreement.record_funded(20);
                    agreement.record_completed(30);
                    agreement.record_settled(40);
                }
            }

            assert!(agreement.state.is_terminal(), "{ending} must be terminal");
            assert!(agreement.require_fundable(&buyer).is_err());
            assert!(agreement.require_completable(&seller).is_err());
            assert!(agreement.require_settleable(&buyer).is_err());
            assert!(agreement.require_disputable(&buyer).is_err());
            assert!(agreement.require_refundable(&seller).is_err());
            assert!(agreement.require_cancellable(&buyer).is_err());
            assert!(agreement.require_resolvable(&buyer, &seller).is_err());
            assert!(agreement.require_proof_submittable(&seller).is_err());
        }
    }

    #[test]
    fn evidence_can_still_be_anchored_during_a_dispute() {
        let (buyer, seller, _) = parties();
        let mut agreement = open(buyer, seller);
        agreement.record_funded(20);
        agreement.record_disputed(buyer, 30);

        // A dispute is exactly when the parties most need to put evidence on
        // the record.
        assert!(agreement.require_proof_submittable(&buyer).is_ok());
        assert!(agreement.require_proof_submittable(&seller).is_ok());
    }

    /// An unfunded bounty has no payee, and `Pubkey::default()` is not one.
    ///
    /// Every other guard says so by asking `has_counterparty` first. The
    /// dispute pair did not, and `is_party` answered yes for the default
    /// address because it compares against a `counterparty` field that is
    /// still zero. A sponsor could therefore dispute a bounty nobody had won,
    /// and a disputed agreement cannot go back: `select_counterparty` wants
    /// `Open` or `Funded`, `refund` and `settle` want a payee. The money is
    /// then reachable only by conceding it to a token account owned by the
    /// default address, which nothing can ever sign for.
    #[test]
    fn an_unclaimed_bounty_cannot_be_disputed_into_a_dead_end() {
        let (sponsor, _, _) = parties();
        let mut bounty = open(sponsor, Pubkey::default());
        bounty.agreement_type = AgreementType::Bounty;
        bounty.record_funded(20);

        assert!(!bounty.has_counterparty());
        // The default address is nobody. It is not a party to anything.
        assert!(
            !bounty.is_party(&Pubkey::default()),
            "the unassigned payee field must not make the default address a party",
        );
        assert!(
            bounty.require_disputable(&sponsor).is_err(),
            "a bounty with no payee has no counterparty to dispute with",
        );

        // And if one is somehow reached, conceding to nobody is not a
        // resolution — it is custody leaving the vault to an address that
        // cannot sign.
        bounty.record_disputed(sponsor, 30);
        assert!(
            bounty
                .require_resolvable(&sponsor, &Pubkey::default())
                .is_err(),
            "a dispute cannot be resolved in favour of the default address",
        );
    }

    /// The payee is assignable while a bounty is live, so a sponsor whose
    /// bounty nobody won is never stuck: it names a payee and the ordinary
    /// refund path returns the money.
    #[test]
    fn an_unclaimed_funded_bounty_still_has_a_way_out() {
        let (sponsor, winner, _) = parties();
        let mut bounty = open(sponsor, Pubkey::default());
        bounty.agreement_type = AgreementType::Bounty;
        bounty.record_funded(20);

        bounty.require_counterparty_assignable(&sponsor).unwrap();
        bounty.record_counterparty(winner, 30).unwrap();
        assert!(bounty.require_refundable(&winner).is_ok());
        assert!(bounty.require_disputable(&sponsor).is_ok());
    }

    #[test]
    fn a_bounty_names_its_winner_once_and_never_again() {
        let (sponsor, winner, other) = parties();
        let mut bounty = open(sponsor, Pubkey::default());
        bounty.agreement_type = AgreementType::Bounty;

        // Nothing can be completed, settled or refunded while nobody is named.
        assert!(!bounty.has_counterparty());
        assert!(bounty.require_completable(&winner).is_err());
        assert!(bounty.require_settleable(&sponsor).is_err());
        assert!(bounty.require_refundable(&winner).is_err());

        // Only the sponsor selects, and not itself.
        assert!(bounty.require_counterparty_assignable(&winner).is_err());
        assert!(bounty.require_counterparty_assignable(&sponsor).is_ok());
        assert!(bounty.record_counterparty(sponsor, 20).is_err());
        assert!(bounty.record_counterparty(Pubkey::default(), 20).is_err());

        bounty.record_counterparty(winner, 20).unwrap();
        assert_eq!(bounty.counterparty, winner);

        // Once named, the payee is as frozen as any other agreement's. The
        // sponsor cannot re-choose after seeing what a settlement would do.
        assert!(bounty.require_counterparty_assignable(&sponsor).is_err());
        assert!(
            bounty.record_counterparty(other, 30).is_ok(),
            "the guard, not the setter, is what forbids it"
        );
    }

    #[test]
    fn only_a_bounty_may_start_without_a_payee() {
        let (buyer, seller, _) = parties();
        let mut escrow = open(buyer, seller);
        assert!(escrow.require_counterparty_assignable(&buyer).is_err());

        escrow.agreement_type = AgreementType::MilestoneContract;
        assert!(escrow.require_counterparty_assignable(&buyer).is_err());
    }

    #[test]
    fn a_bounty_can_be_funded_before_its_winner_is_known() {
        let (sponsor, winner, _) = parties();
        let mut bounty = open(sponsor, Pubkey::default());
        bounty.agreement_type = AgreementType::Bounty;

        // The point of the exception: applicants can see the money exists
        // before doing the work.
        assert!(bounty.require_fundable(&sponsor).is_ok());
        bounty.record_funded(20);
        assert!(bounty.require_counterparty_assignable(&sponsor).is_ok());
        bounty.record_counterparty(winner, 30).unwrap();
        assert!(bounty.require_completable(&winner).is_ok());
    }

    #[test]
    fn a_settled_agreement_cannot_reopen() {
        let (buyer, seller, _) = parties();
        let mut agreement = open(buyer, seller);
        agreement.record_funded(20);
        agreement.record_completed(30);
        agreement.record_settled(40);

        assert!(agreement.state.is_terminal());
        assert!(agreement.require_fundable(&buyer).is_err());
        assert!(agreement.require_completable(&seller).is_err());
    }

    #[test]
    fn only_the_buyer_approves_what_it_saw_and_only_once() {
        let (buyer, seller, attacker) = parties();
        let mut agreement = open(buyer, seller);
        agreement.record_funded(20);
        let ok = |a: &EscrowAgreement, who, amount, to, hash| {
            a.require_approvable(&who, amount, &to, &hash).is_ok()
        };
        assert!(!ok(&agreement, buyer, 100, seller, TERMS)); // not delivered
        agreement.record_completed(30);
        assert!(!ok(&agreement, seller, 100, seller, TERMS));
        assert!(!ok(&agreement, attacker, 100, seller, TERMS));
        assert!(!ok(&agreement, buyer, 99, seller, TERMS));
        assert!(!ok(&agreement, buyer, 100, attacker, TERMS));
        assert!(!ok(&agreement, buyer, 100, seller, [8; 32]));
        assert!(ok(&agreement, buyer, 100, seller, TERMS));
        let evidence = Pubkey::new_unique();
        agreement.record_approved(evidence, 35);
        assert!(!ok(&agreement, buyer, 100, seller, TERMS));
        assert!(agreement.require_disputable(&buyer).is_err());
        assert!(agreement.require_refundable(&seller).is_ok());
        assert!(agreement.require_cited_as_approved(None).is_ok());
        assert!(agreement.require_cited_as_approved(Some(evidence)).is_ok());
        assert!(agreement
            .require_cited_as_approved(Some(Pubkey::new_unique()))
            .is_err());
    }

    #[test]
    fn only_an_undelivered_undisputed_single_payment_may_expire() {
        let (buyer, seller, _) = parties();
        let mut agreement = open(buyer, seller);
        for state in [
            AgreementState::Open,
            AgreementState::Completed,
            AgreementState::Approved,
            AgreementState::Disputed,
            AgreementState::Settled,
            AgreementState::Cancelled,
            AgreementState::Refunded,
        ] {
            agreement.state = state;
            assert!(agreement.require_expirable().is_err(), "{state:?}");
        }
        agreement.state = AgreementState::Funded;
        assert!(agreement.require_expirable().is_ok());
        agreement.agreement_type = AgreementType::MilestoneContract;
        assert!(agreement.require_expirable().is_err());
    }

    #[test]
    fn expired_and_paid_tranches_never_exceed_the_escrow() {
        let (buyer, seller, _) = parties();
        let mut agreement = open(buyer, seller);
        agreement.agreement_type = AgreementType::MilestoneContract;
        agreement.milestone_count = 3;
        agreement.milestone_total = 100;
        agreement.record_funded(20);
        agreement.record_milestone_expired(30, 40).unwrap();
        assert_eq!(agreement.remaining(), 70);
        assert!(!agreement.record_milestone_settled(50, 41).unwrap());
        assert!(agreement.record_milestone_expired(21, 42).is_err());
        assert!(agreement.record_payout(21).is_err());
        assert_eq!(agreement.remaining(), 20);
        agreement.record_milestone_expired(20, 43).unwrap();
        assert_eq!(agreement.state, AgreementState::Settled);

        let mut unpaid = open(buyer, seller);
        unpaid.agreement_type = AgreementType::MilestoneContract;
        unpaid.record_funded(20);
        unpaid.record_milestone_expired(100, 40).unwrap();
        assert_eq!(unpaid.state, AgreementState::Refunded);
    }
}
