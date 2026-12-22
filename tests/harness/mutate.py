#!/usr/bin/env python3
"""Removes one authorization or expiry guard from a program tree.

    python3 -I tests/harness/mutate.py <tree> <mutant>

Matching ignores whitespace, so rustfmt re-wrapping does not silently skip a
mutant, and a pattern that matches anything but the expected number of times is
an error.
"""
import re
import sys

A = "state/agreement.rs"
M = "state/milestone.rs"
T = "state/terms.rs"
IM = "instructions/milestone.rs"
IT = "instructions/terms.rs"

MUTANTS = {
    # LB-01: who may authorize a payment, and what the authorization binds.
    "G1": (A, "require!( self.state != AgreementState::Completed, EscrowError::SettlementNotApproved ); require!( self.state == AgreementState::Approved, EscrowError::BadState );",
           "require!(matches!(self.state, AgreementState::Completed | AgreementState::Approved), EscrowError::BadState);"),
    "G2": (A, "require_keys_eq!(*signer, self.creator, EscrowError::NotTheBuyer); require!( self.state != AgreementState::Approved,",
           "require!(self.state != AgreementState::Approved,"),
    "G3": (A, "self.state == AgreementState::Completed, EscrowError::BadState ); require!(amount",
           "matches!(self.state, AgreementState::Completed | AgreementState::Funded), EscrowError::BadState); require!(amount"),
    "G4": (A, "require!( self.state != AgreementState::Approved, EscrowError::SettlementAlreadyApproved );", ""),
    "G5": (A, "require!(amount == self.remaining(), EscrowError::ApprovalMismatch);", ""),
    "G6": (A, "require!( *recipient == self.counterparty, EscrowError::ApprovalMismatch );", ""),
    "G7": (A, "require!( *terms_hash == self.terms_hash, EscrowError::ApprovalMismatch );", ""),
    "G8": (A, "!matches!(cited, Some(proof) if proof != self.approved_evidence)", "true || cited.is_none()"),
    "G9": ("instructions/approve_settlement.rs",
           "require_cited_proof( &ctx.accounts.settlement_proof, &ctx.accounts.core_proof, &agreement_key, )?;",
           "ctx.accounts.settlement_proof.as_ref().map(|p| p.key());"),
    "G10": (A, "AgreementState::Funded | AgreementState::Completed ), EscrowError::BadState",
            "AgreementState::Funded | AgreementState::Completed | AgreementState::Approved ), EscrowError::BadState"),
    "G11": (IM, "ctx.accounts.agreement.require_milestone_payable()?;", "ctx.accounts.agreement.require_milestone_active()?;"),
    "G12": (M, "self.require_submission(submission)?;", ""),
    "G13a": (M, "require!(amount == self.amount, EscrowError::ApprovalMismatch);", ""),
    "G13b": (M, "require!( *recipient == agreement.counterparty, EscrowError::ApprovalMismatch );", ""),
    "G13c": (M, "require!( *terms_hash == self.terms_hash, EscrowError::ApprovalMismatch );", ""),
    "G14": (IM, "ctx.accounts.milestone.require_submission(submission)?;", ""),
    "G15": (M, "!matches!(cited, Some(proof) if proof != self.proof)", "true || cited.is_none()"),
    # LB-02: accepted deadlines and permissionless expiry.
    "M1": ("instructions/fund.rs", "require!(terms.is_accepted(), EscrowError::TermsNotAccepted);", ""),
    "M2": ("instructions/fund.rs", "terms.require_window_open(terms.delivery_deadline, Clock::get()?.unix_timestamp)?;", ""),
    "M3": ("instructions/mark_completed.rs", "terms.require_window_open(terms.delivery_deadline, now)?;", ""),
    "M4": ("instructions/mark_completed.rs", "require!(terms.is_accepted(), EscrowError::TermsNotAccepted);", ""),
    "M5": (IT, "EscrowError::CounterpartyNotAssigned ); require_keys_eq!(signer, agreement.counterparty, EscrowError::NotTheSeller);",
           "EscrowError::CounterpartyNotAssigned);"),
    "M6": (T, "deadline == self.delivery_deadline && grace == self.grace_seconds && review == self.review_seconds,",
           "true || (deadline, grace, review) == (0, 0, 0),"),
    "M7": (IT, "amount == agreement.amount && terms_hash == agreement.terms_hash,", "true || (amount == 0 && terms_hash == [0; 32]),"),
    "M8": (IT, "agreement.milestone_total == agreement.amount,", "true,"),
    "M9": (A, "!self.is_milestone_contract(), EscrowError::WrongAgreementType ); require!(self.state == AgreementState::Funded, EscrowError::BadState);",
           "!self.is_milestone_contract(), EscrowError::WrongAgreementType); require!(matches!(self.state, AgreementState::Funded | AgreementState::Completed | AgreementState::Approved | AgreementState::Disputed), EscrowError::BadState);"),
    "M10": (T, ".checked_add(self.grace_seconds)", ".checked_add(0)"),
    "M11": ("instructions/expire.rs",
            "constraint = buyer_token_account.owner == agreement.creator @ EscrowError::DestinationNotOwnedByBuyer,", "", 2),
    "M12": (M, "&& self.submission_count == 0", ""),
    "M13": (IM, "terms.require_window_open(ctx.accounts.milestone.delivery_deadline, now)?;", ""),
    "M14": (IM, "delivery_deadline >= ctx.accounts.terms.delivery_deadline &&", ""),
    "M15": (T, "require!(grace > self.grace_seconds, EscrowError::InvalidDeadline);", ""),
    "M16": (IT, "let agreement = &ctx.accounts.agreement; require_keys_eq!(signer, agreement.counterparty, EscrowError::NotTheSeller); require!( agreement.state",
            "let agreement = &ctx.accounts.agreement; require!(agreement.state"),
    "M17": ("instructions/open_dispute.rs", "require!(terms.is_accepted(), EscrowError::TermsNotAccepted);", ""),
    "M18": ("instructions/select_counterparty.rs", "terms.require_window_open(terms.delivery_deadline, now)?;", ""),
    "M19a": ("instructions/expire.rs", "let previous_state = agreement.record_refunded(now);", "let previous_state = agreement.state;"),
    "M19b": ("instructions/expire.rs", "ctx.accounts.milestone.record_expired();", ""),
    "M20": (IT, "require_keys_eq!( ctx.accounts.buyer.key(), agreement.creator, EscrowError::NotTheBuyer );", ""),
    "M21": (T, "require!( end.saturating_sub(now) <= MAX_HORIZON_SECONDS, EscrowError::InvalidDeadline ); Ok(()) } /// The seller",
            "Ok(()) } /// The seller"),
    "M22": (T, "require!(self.is_accepted(), EscrowError::TermsNotAccepted); self.require_window_open(self.delivery_deadline, now)?;",
            "require!(self.is_accepted(), EscrowError::TermsNotAccepted);"),
    "M23": (T, "EscrowError::TermsMismatch ); self.require_window_open(self.delivery_deadline, now) } pub fn record_extension",
            "EscrowError::TermsMismatch ); Ok(()) } pub fn record_extension"),
    "M24": (A, "&& self.state_changed_at > effective_deadline", ""),
    "M27": ("instructions/expire.rs", "refunded_by: Pubkey::default(),", "refunded_by: caller,", 2),
    "M25": ("instructions/open_dispute.rs", "terms.require_window_open(terms.delivery_deadline, Clock::get()?.unix_timestamp)?;", ""),
    "M26": (A, "|| (self.state == AgreementState::Disputed && self.state_changed_at > effective_deadline)", ""),
}


def test_tag(name):
    """The deterministic test that must fail when this guard is removed."""
    return name.rstrip("abc")


def main(tree, name):
    entry = MUTANTS[name]
    path, old, new = entry[:3]
    expected = entry[3] if len(entry) > 3 else 1
    path = f"{tree}/programs/ppv_escrow/src/{path}"
    with open(path) as handle:
        source = handle.read()
    pattern = r"\s*".join(re.escape(token) for token in re.findall(r"\w+|[^\w\s]", old))
    mutated, count = re.subn(pattern, lambda _: new, source)
    if count != expected:
        sys.exit(f"{name}: expected {expected} match(es) in {path}, found {count}")
    with open(path, "w") as handle:
        handle.write(mutated)


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
