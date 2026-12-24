use anchor_lang::prelude::*;

#[error_code]
pub enum EscrowError {
    #[msg("Counterparty must be a non-default wallet different from the creator")]
    InvalidCounterparty,
    #[msg("Escrow amount must be greater than zero")]
    InvalidAmount,
    #[msg("Terms hash must not be all zeroes")]
    InvalidTermsHash,
    #[msg("This agreement type is not implemented by the escrow kernel")]
    UnsupportedAgreementType,
    #[msg("Signer is not the buyer for this agreement")]
    NotTheBuyer,
    #[msg("Signer is not the seller for this agreement")]
    NotTheSeller,
    #[msg("Signer is not a party to this agreement")]
    NotAParty,
    #[msg("EscrowAgreement is not in a valid state for this instruction")]
    BadState,
    #[msg("Account does not use the agreement mint")]
    MintMismatch,
    #[msg("Funding source is not owned by the buyer")]
    SourceNotOwnedByBuyer,
    #[msg("Settlement destination is not owned by the seller")]
    DestinationNotOwnedBySeller,
    #[msg("Refund destination is not owned by the buyer")]
    DestinationNotOwnedByBuyer,
    #[msg("Custody did not move by exactly the agreement amount")]
    CustodyMismatch,
    #[msg("Proof content hash must not be all zeroes")]
    InvalidContentHash,
    #[msg("Proof does not belong to this agreement")]
    ProofAgreementMismatch,
    #[msg("A party cannot decide its own proof")]
    CannotDecideOwnProof,
    #[msg("Proof has already been approved or rejected")]
    ProofAlreadyDecided,
    #[msg("Settlement can only cite an approved proof")]
    ProofNotApproved,
    #[msg("A party cannot concede a dispute to itself")]
    CannotConcedeToSelf,
    #[msg("Destination is not owned by a party to this agreement")]
    DestinationNotAParty,
    #[msg("This instruction does not apply to this agreement type")]
    WrongAgreementType,
    #[msg("This agreement's counterparty has already been assigned")]
    CounterpartyAlreadyAssigned,
    #[msg("This agreement has no counterparty yet")]
    CounterpartyNotAssigned,
    #[msg("Milestone amounts must not exceed the agreement amount")]
    MilestoneTotalMismatch,
    #[msg("A milestone contract must be fully scheduled before it is funded")]
    MilestonesNotFullyScheduled,
    #[msg("Milestone does not belong to this agreement")]
    MilestoneAgreementMismatch,
    #[msg("Milestone is not in a valid state for this instruction")]
    MilestoneBadState,
    #[msg("Milestone amount must be greater than zero")]
    InvalidMilestoneAmount,
    #[msg("Vault address already holds data")]
    VaultAlreadyInitialized,
    #[msg("Arithmetic overflow")]
    Overflow,
    #[msg("Core proof account is not the address this agreement and index derive")]
    CoreProofMismatch,
    #[msg("Settlement citing evidence must also present that evidence's ppv_core proof record")]
    CoreProofRequired,
    #[msg("Settlement citing no evidence must present no ppv_core proof record")]
    UnexpectedCoreProof,
    #[msg("The cited evidence's ppv_core commitment has been revoked")]
    CoreProofRevoked,
    #[msg("The buyer has not approved settlement")]
    SettlementNotApproved,
    #[msg("Settlement is already approved and the approval is final")]
    SettlementAlreadyApproved,
    #[msg("Approval does not match the agreement's amount, recipient or terms")]
    ApprovalMismatch,
    #[msg("Settlement cites evidence the buyer did not approve")]
    ApprovedEvidenceMismatch,
    #[msg("This agreement needs deadlines before it can proceed")]
    TermsRequired,
    #[msg("The seller has not accepted the deadlines")]
    TermsNotAccepted,
    #[msg("The deadlines are already accepted")]
    TermsAlreadyAccepted,
    #[msg("Values do not match the proposed terms")]
    TermsMismatch,
    #[msg("Deadline, grace or review period is out of bounds")]
    InvalidDeadline,
    #[msg("The delivery deadline has passed")]
    DeadlinePassed,
    #[msg("The delivery deadline has not passed")]
    DeadlineNotReached,
    #[msg("This obligation cannot expire")]
    NotExpirable,
    #[msg("That is not the current submission")]
    SubmissionMismatch,
    #[msg("This agreement predates deadlines")]
    LegacyAgreement,
    #[msg("A delivery claim needs the seller's evidence")]
    EvidenceRequired,
    #[msg("Delivery evidence must be the seller's own")]
    EvidenceNotFromSeller,
    #[msg("This evidence was rejected")]
    EvidenceRejected,
    #[msg("This evidence already supports another delivery")]
    EvidenceAlreadyUsed,
    #[msg("This is not the evidence for the current submission")]
    EvidenceMismatch,
    #[msg("A release, or a tranche, needs a review period of at least 72 hours")]
    ReviewTooShort,
    #[msg("The parties did not agree to release after review")]
    ReleaseNotAuthorized,
    #[msg("The review period has not ended")]
    ReviewNotEnded,
    #[msg("The review period has ended")]
    ReviewEnded,
    #[msg("Nothing has been delivered to dispute")]
    NothingDelivered,
    #[msg("Only the recipient may choose another of its token accounts")]
    DestinationNotCanonical,
    #[msg("This build accepts no new agreements or deposits")]
    IngressClosed,
    #[msg("New agreements and deposits are paused")]
    IngressPaused,
    #[msg("A pause lasts at most 72 hours")]
    InvalidPause,
    #[msg("Another pause is not allowed until 72 hours after the last one ended")]
    PauseCoolingDown,
    #[msg("Signer is not the pause authority")]
    NotThePauseAuthority,
    #[msg("Only this program's upgrade authority may name the pause authority")]
    NotTheUpgradeAuthority,
    #[msg("The pause authority must be a separate key")]
    InvalidPauseAuthority,
    #[msg("Both sides of a split must be positive and add up to what the vault owes")]
    SplitMismatch,
    #[msg("The redelivery limit does not fit this agreement")]
    InvalidRedeliveryLimit,
    #[msg("This tranche has used all its redeliveries")]
    RedeliveriesUsedUp,
    #[msg("The time to answer this rejection has passed")]
    RedeliveryWindowClosed,
}
