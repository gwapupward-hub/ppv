import { anchorDiscriminator } from "../reputation/hashing.js";
import { EVENT_IX_TAG } from "../reputation/chain-events.js";
import { BorshReader, bytesEqual } from "./reader.js";
import type {
  AgreementState,
  AgreementType,
  DisputeOutcome,
  MilestoneState,
  RedeliveryLimit,
  SettlementPolicy,
} from "./states.js";

/**
 * Decoder for the events `ppv_escrow` emits through Anchor's event CPI.
 * Layouts mirror `programs/ppv_escrow/src/events/` field by field, and the Rust
 * crate pins the same discriminators and byte offsets in its unit tests.
 *
 * An event CPI is an inner instruction to the emitting program whose data is:
 *   [8 bytes event-instruction tag][8 bytes event discriminator][borsh fields]
 *
 * Event identity is the pair (program id, discriminator), never the
 * discriminator alone. No PPV program shares an event name with another — the
 * escrow kernel's `AgreementCreated` and `AgreementCancelled` were renamed to
 * `AgreementOpened` and `AgreementAbandoned` for exactly that reason, since
 * Anchor derives the discriminator from the name and `ppv_commerce` had those
 * two first. `scripts/test/discriminators.test.mjs` fails if a new one appears.
 *
 * That is defence in depth, not a licence to key on the discriminator alone.
 * This decoder stays a separate entry point rather than more cases in the
 * shared one: an indexer must still select the decoder by the program id the
 * inner instruction targeted, because event identity is the pair (program id,
 * discriminator) and only the program id is authoritative.
 */

export const PPV_ESCROW_EVENT_NAMES = [
  "AgreementOpened",
  "AgreementFunded",
  "WorkCompleted",
  "SettlementExecuted",
  "ProofSubmitted",
  "ProofApproved",
  "ProofRejected",
  "AgreementAbandoned",
  "DisputeOpened",
  "DisputeResolved",
  "RefundExecuted",
  "MilestoneCreated",
  "MilestoneSubmitted",
  "MilestoneApproved",
  "MilestoneRejected",
  "MilestoneSettled",
  "CounterpartyAssigned",
  "SettlementApproved",
  "TermsProposed",
  "TermsAccepted",
  "ExtensionProposed",
  "ObligationExpired",
  "MilestoneApprovalBound",
  "DeliveryRecorded",
  "ObligationReleased",
  "DisputeSplit",
  "PauseAuthoritySet",
  "IngressPaused",
] as const;
export type PpvEscrowEventName = (typeof PPV_ESCROW_EVENT_NAMES)[number];

type Base = { program: "ppv_escrow"; agreement: string; timestamp: number };

export type EscrowAgreementOpenedEvent = Base & {
  name: "AgreementOpened";
  agreementId: bigint;
  creator: string;
  counterparty: string;
  agreementType: AgreementType;
  mint: string;
  vault: string;
  amount: bigint;
  termsHash: string;
  newState: AgreementState;
};

export type EscrowAgreementFundedEvent = Base & {
  name: "AgreementFunded";
  creator: string;
  counterparty: string;
  amount: bigint;
  mint: string;
  vault: string;
  previousState: AgreementState;
  newState: AgreementState;
};

export type EscrowWorkCompletedEvent = Base & {
  name: "WorkCompleted";
  creator: string;
  counterparty: string;
  actor: string;
  previousState: AgreementState;
  newState: AgreementState;
};

export type EscrowSettlementExecutedEvent = Base & {
  name: "SettlementExecuted";
  buyer: string;
  seller: string;
  amount: bigint;
  mint: string;
  destination: string;
  /** Always null in the kernel; the proof vault arrives in Phase 3. */
  proof: string | null;
  previousState: AgreementState;
  newState: AgreementState;
};

export type EscrowProofSubmittedEvent = Base & {
  name: "ProofSubmitted";
  proof: string;
  /**
   * The `ppv_core` ProofRecord minted by the same instruction. That account,
   * not this event and not ppv_escrow's Proof account, is where the commitment
   * lives and where a revocation would be recorded.
   */
  coreProof: string;
  creator: string;
  counterparty: string;
  submitter: string;
  proofIndex: number;
  contentHash: string;
  metadataHash: string;
  /** The state the agreement was in. Anchoring evidence does not change it. */
  agreementState: AgreementState;
};

/**
 * Approval and rejection carry identical fields; only the name differs.
 *
 * No `contentHash`: a decision is about a proof, and the hash is an attribute
 * of the proof. Read it from the `ppv_core` record at `coreProof`, or from the
 * `ProofSubmitted` event that created it.
 */
type ProofDecision = Base & {
  proof: string;
  coreProof: string;
  creator: string;
  counterparty: string;
  submitter: string;
  decidedBy: string;
  proofIndex: number;
  agreementState: AgreementState;
};

export type EscrowProofApprovedEvent = ProofDecision & { name: "ProofApproved" };
export type EscrowProofRejectedEvent = ProofDecision & { name: "ProofRejected" };

export type EscrowAgreementAbandonedEvent = Base & {
  name: "AgreementAbandoned";
  creator: string;
  counterparty: string;
  cancelledBy: string;
  previousState: AgreementState;
  newState: AgreementState;
};

export type EscrowDisputeOpenedEvent = Base & {
  name: "DisputeOpened";
  creator: string;
  counterparty: string;
  openedBy: string;
  /** A commitment to the complaint, not the complaint. */
  reasonHash: string;
  previousState: AgreementState;
  newState: AgreementState;
};

/**
 * Reports how a dispute ended, and deliberately not a state transition: the
 * `SettlementExecuted` or `RefundExecuted` emitted beside it carries that. Two
 * events claiming to leave `Disputed` would look like a fork.
 */
export type EscrowDisputeResolvedEvent = Base & {
  name: "DisputeResolved";
  creator: string;
  counterparty: string;
  resolvedBy: string;
  beneficiary: string;
  outcome: DisputeOutcome;
  openedBy: string;
  resultingState: AgreementState;
};

export type EscrowRefundExecutedEvent = Base & {
  name: "RefundExecuted";
  buyer: string;
  seller: string;
  refundedBy: string;
  amount: bigint;
  mint: string;
  destination: string;
  previousState: AgreementState;
  newState: AgreementState;
};

type MilestoneBase = Base & {
  milestone: string;
  creator: string;
  counterparty: string;
  milestoneIndex: number;
  /** The agreement's state; a milestone step does not change it. */
  agreementState: AgreementState;
};

export type EscrowMilestoneCreatedEvent = MilestoneBase & {
  name: "MilestoneCreated";
  amount: bigint;
  termsHash: string;
};

/** Submission, approval and rejection share one shape. */
type MilestoneTransition = MilestoneBase & {
  previousState: MilestoneState;
  newState: MilestoneState;
};

export type EscrowMilestoneSubmittedEvent = MilestoneTransition & { name: "MilestoneSubmitted" };
export type EscrowMilestoneApprovedEvent = MilestoneTransition & { name: "MilestoneApproved" };
export type EscrowMilestoneRejectedEvent = MilestoneTransition & { name: "MilestoneRejected" };

export type EscrowMilestoneSettledEvent = MilestoneTransition & {
  name: "MilestoneSettled";
  amount: bigint;
  destination: string;
  proof: string | null;
};

/** A bounty's payee, named after the fact. Cannot repeat for one agreement. */
export type EscrowCounterpartyAssignedEvent = Base & {
  name: "CounterpartyAssigned";
  creator: string;
  counterparty: string;
  agreementState: AgreementState;
};

export type EscrowSettlementApprovedEvent = Base & {
  name: "SettlementApproved";
  buyer: string;
  seller: string;
  amount: bigint;
  termsHash: string;
  proof: string | null;
};

type TermsValues = Base & {
  terms: string;
  version: number;
  deliveryDeadline: number;
  graceSeconds: number;
  reviewSeconds: number;
  settlementPolicy: SettlementPolicy;
  redelivery: RedeliveryLimit;
};

export type EscrowTermsProposedEvent = TermsValues & { name: "TermsProposed" };
export type EscrowTermsAcceptedEvent = TermsValues & { name: "TermsAccepted"; acceptedBy: string };

export type EscrowExtensionProposedEvent = Base & {
  name: "ExtensionProposed";
  terms: string;
  version: number;
  proposedGraceSeconds: number;
};

/**
 * An obligation returned to the buyer because the seller's time ran out, beside
 * its `RefundExecuted`. `deliveries` is zero if nothing was ever delivered.
 * Otherwise the last delivery was rejected and not answered in time, which does
 * not say that the rejection was right.
 */
export type EscrowObligationExpiredEvent = Base & {
  name: "ObligationExpired";
  milestone: string | null;
  deliveries: number;
  buyer: string;
  seller: string;
  amount: bigint;
  effectiveDeadline: number;
  executedBy: string;
  agreementState: AgreementState;
};

/**
 * The evidence a delivery claim rests on. `reviewDeadline` is set when the
 * buyer's silence past it releases the payment.
 */
export type EscrowDeliveryRecordedEvent = Base & {
  name: "DeliveryRecorded";
  milestone: string | null;
  proof: string;
  coreProof: string;
  seller: string;
  submission: number;
  reviewDeadline: number | null;
};

/**
 * Paid because the review ended unanswered, beside its `SettlementExecuted`.
 * The buyer agreed to this before funding; it did not approve this delivery.
 */
export type EscrowObligationReleasedEvent = Base & {
  name: "ObligationReleased";
  milestone: string | null;
  proof: string;
  buyer: string;
  seller: string;
  amount: bigint;
  reviewDeadline: number;
  executedBy: string;
  agreementState: AgreementState;
};

export type EscrowMilestoneApprovalBoundEvent = Base & {
  name: "MilestoneApprovalBound";
  milestone: string;
  submission: number;
  amount: bigint;
  recipient: string;
  proof: string | null;
};

/**
 * A dispute both parties ended with one signed division. The money is reported
 * by the `RefundExecuted` and the `SettlementExecuted` beside it.
 */
export type EscrowDisputeSplitEvent = Base & {
  name: "DisputeSplit";
  buyer: string;
  seller: string;
  buyerAmount: bigint;
  sellerAmount: bigint;
  openedBy: string;
  resultingState: AgreementState;
};

/** About the program, not an agreement, so these two name none. */
type ProgramBase = { program: "ppv_escrow"; timestamp: number };

export type EscrowPauseAuthoritySetEvent = ProgramBase & {
  name: "PauseAuthoritySet";
  authority: string;
  setBy: string;
};

/** New agreements and deposits are refused through `pausedUntil`. */
export type EscrowIngressPausedEvent = ProgramBase & {
  name: "IngressPaused";
  authority: string;
  pausedUntil: number;
};

export type PpvEscrowEvent =
  | EscrowDisputeSplitEvent
  | EscrowPauseAuthoritySetEvent
  | EscrowIngressPausedEvent
  | EscrowSettlementApprovedEvent
  | EscrowTermsProposedEvent
  | EscrowTermsAcceptedEvent
  | EscrowExtensionProposedEvent
  | EscrowObligationExpiredEvent
  | EscrowMilestoneApprovalBoundEvent
  | EscrowDeliveryRecordedEvent
  | EscrowObligationReleasedEvent
  | EscrowAgreementOpenedEvent
  | EscrowAgreementFundedEvent
  | EscrowWorkCompletedEvent
  | EscrowSettlementExecutedEvent
  | EscrowProofSubmittedEvent
  | EscrowProofApprovedEvent
  | EscrowProofRejectedEvent
  | EscrowAgreementAbandonedEvent
  | EscrowDisputeOpenedEvent
  | EscrowDisputeResolvedEvent
  | EscrowRefundExecutedEvent
  | EscrowMilestoneCreatedEvent
  | EscrowMilestoneSubmittedEvent
  | EscrowMilestoneApprovedEvent
  | EscrowMilestoneRejectedEvent
  | EscrowMilestoneSettledEvent
  | EscrowCounterpartyAssignedEvent;

export function escrowEventDiscriminatorHex(name: PpvEscrowEventName): string {
  return Buffer.from(anchorDiscriminator("event", name)).toString("hex");
}

const DISCRIMINATORS: ReadonlyArray<{ name: PpvEscrowEventName; bytes: Uint8Array }> =
  PPV_ESCROW_EVENT_NAMES.map((name) => ({ name, bytes: anchorDiscriminator("event", name) }));

/**
 * Decodes the data of one inner instruction that targeted the `ppv_escrow`
 * program. Returns null when the data is not a PPV escrow event, and throws
 * when it claims to be one but is malformed, so an indexer can tell "not ours"
 * from "corrupt".
 */
function readMilestoneTransition(reader: BorshReader) {
  return {
    program: "ppv_escrow" as const,
    agreement: reader.pubkey(),
    milestone: reader.pubkey(),
    creator: reader.pubkey(),
    counterparty: reader.pubkey(),
    milestoneIndex: reader.u32(),
    previousState: reader.milestoneState(),
    newState: reader.milestoneState(),
    agreementState: reader.state(),
    timestamp: reader.i64(),
  };
}

export function decodeEscrowEventData(data: Uint8Array): PpvEscrowEvent | null {
  if (data.length < 16 || !bytesEqual(data.subarray(0, 8), EVENT_IX_TAG)) return null;
  const discriminator = data.subarray(8, 16);
  const match = DISCRIMINATORS.find((entry) => bytesEqual(entry.bytes, discriminator));
  if (!match) return null;

  const reader = new BorshReader(data.subarray(16));
  let event: PpvEscrowEvent;
  switch (match.name) {
    case "AgreementOpened":
      event = {
        program: "ppv_escrow",
        name: "AgreementOpened",
        agreement: reader.pubkey(),
        agreementId: reader.u64(),
        creator: reader.pubkey(),
        counterparty: reader.pubkey(),
        agreementType: reader.agreementType(),
        mint: reader.pubkey(),
        vault: reader.pubkey(),
        amount: reader.u64(),
        termsHash: reader.hex(32),
        newState: reader.state(),
        timestamp: reader.i64(),
      };
      break;
    case "AgreementFunded":
      event = {
        program: "ppv_escrow",
        name: "AgreementFunded",
        agreement: reader.pubkey(),
        creator: reader.pubkey(),
        counterparty: reader.pubkey(),
        amount: reader.u64(),
        mint: reader.pubkey(),
        vault: reader.pubkey(),
        previousState: reader.state(),
        newState: reader.state(),
        timestamp: reader.i64(),
      };
      break;
    case "WorkCompleted":
      event = {
        program: "ppv_escrow",
        name: "WorkCompleted",
        agreement: reader.pubkey(),
        creator: reader.pubkey(),
        counterparty: reader.pubkey(),
        actor: reader.pubkey(),
        previousState: reader.state(),
        newState: reader.state(),
        timestamp: reader.i64(),
      };
      break;
    case "SettlementExecuted":
      event = {
        program: "ppv_escrow",
        name: "SettlementExecuted",
        agreement: reader.pubkey(),
        buyer: reader.pubkey(),
        seller: reader.pubkey(),
        amount: reader.u64(),
        mint: reader.pubkey(),
        destination: reader.pubkey(),
        proof: reader.optionalPubkey(),
        previousState: reader.state(),
        newState: reader.state(),
        timestamp: reader.i64(),
      };
      break;
    case "ProofSubmitted":
      event = {
        program: "ppv_escrow",
        name: "ProofSubmitted",
        agreement: reader.pubkey(),
        proof: reader.pubkey(),
        coreProof: reader.pubkey(),
        creator: reader.pubkey(),
        counterparty: reader.pubkey(),
        submitter: reader.pubkey(),
        proofIndex: reader.u32(),
        contentHash: reader.hex(32),
        metadataHash: reader.hex(32),
        agreementState: reader.state(),
        timestamp: reader.i64(),
      };
      break;
    case "ProofApproved":
    case "ProofRejected":
      event = {
        program: "ppv_escrow",
        name: match.name,
        agreement: reader.pubkey(),
        proof: reader.pubkey(),
        coreProof: reader.pubkey(),
        creator: reader.pubkey(),
        counterparty: reader.pubkey(),
        submitter: reader.pubkey(),
        decidedBy: reader.pubkey(),
        proofIndex: reader.u32(),
        agreementState: reader.state(),
        timestamp: reader.i64(),
      };
      break;
    case "AgreementAbandoned":
      event = {
        program: "ppv_escrow",
        name: "AgreementAbandoned",
        agreement: reader.pubkey(),
        creator: reader.pubkey(),
        counterparty: reader.pubkey(),
        cancelledBy: reader.pubkey(),
        previousState: reader.state(),
        newState: reader.state(),
        timestamp: reader.i64(),
      };
      break;
    case "DisputeOpened":
      event = {
        program: "ppv_escrow",
        name: "DisputeOpened",
        agreement: reader.pubkey(),
        creator: reader.pubkey(),
        counterparty: reader.pubkey(),
        openedBy: reader.pubkey(),
        reasonHash: reader.hex(32),
        previousState: reader.state(),
        newState: reader.state(),
        timestamp: reader.i64(),
      };
      break;
    case "DisputeResolved":
      event = {
        program: "ppv_escrow",
        name: "DisputeResolved",
        agreement: reader.pubkey(),
        creator: reader.pubkey(),
        counterparty: reader.pubkey(),
        resolvedBy: reader.pubkey(),
        beneficiary: reader.pubkey(),
        outcome: reader.disputeOutcome(),
        openedBy: reader.pubkey(),
        resultingState: reader.state(),
        timestamp: reader.i64(),
      };
      break;
    case "DisputeSplit":
      event = {
        program: "ppv_escrow",
        name: "DisputeSplit",
        agreement: reader.pubkey(),
        buyer: reader.pubkey(),
        seller: reader.pubkey(),
        buyerAmount: reader.u64(),
        sellerAmount: reader.u64(),
        openedBy: reader.pubkey(),
        resultingState: reader.state(),
        timestamp: reader.i64(),
      };
      break;
    case "PauseAuthoritySet":
      event = {
        program: "ppv_escrow",
        name: "PauseAuthoritySet",
        authority: reader.pubkey(),
        setBy: reader.pubkey(),
        timestamp: reader.i64(),
      };
      break;
    case "IngressPaused":
      event = {
        program: "ppv_escrow",
        name: "IngressPaused",
        authority: reader.pubkey(),
        pausedUntil: reader.i64(),
        timestamp: reader.i64(),
      };
      break;
    case "RefundExecuted":
      event = {
        program: "ppv_escrow",
        name: "RefundExecuted",
        agreement: reader.pubkey(),
        buyer: reader.pubkey(),
        seller: reader.pubkey(),
        refundedBy: reader.pubkey(),
        amount: reader.u64(),
        mint: reader.pubkey(),
        destination: reader.pubkey(),
        previousState: reader.state(),
        newState: reader.state(),
        timestamp: reader.i64(),
      };
      break;
    case "MilestoneCreated":
      event = {
        program: "ppv_escrow",
        name: "MilestoneCreated",
        agreement: reader.pubkey(),
        milestone: reader.pubkey(),
        creator: reader.pubkey(),
        counterparty: reader.pubkey(),
        milestoneIndex: reader.u32(),
        amount: reader.u64(),
        termsHash: reader.hex(32),
        agreementState: reader.state(),
        timestamp: reader.i64(),
      };
      break;
    // One shape, three names. Read once and name it per case: a variable name
    // would leave the union unnarrowed, and a cast would defeat the point of
    // the union in the first place.
    case "MilestoneSubmitted":
      event = { ...readMilestoneTransition(reader), name: "MilestoneSubmitted" };
      break;
    case "MilestoneApproved":
      event = { ...readMilestoneTransition(reader), name: "MilestoneApproved" };
      break;
    case "MilestoneRejected":
      event = { ...readMilestoneTransition(reader), name: "MilestoneRejected" };
      break;
    case "MilestoneSettled":
      event = {
        program: "ppv_escrow",
        name: "MilestoneSettled",
        agreement: reader.pubkey(),
        milestone: reader.pubkey(),
        creator: reader.pubkey(),
        counterparty: reader.pubkey(),
        milestoneIndex: reader.u32(),
        amount: reader.u64(),
        destination: reader.pubkey(),
        proof: reader.optionalPubkey(),
        previousState: reader.milestoneState(),
        newState: reader.milestoneState(),
        agreementState: reader.state(),
        timestamp: reader.i64(),
      };
      break;
    case "SettlementApproved":
      event = {
        program: "ppv_escrow",
        name: "SettlementApproved",
        agreement: reader.pubkey(),
        buyer: reader.pubkey(),
        seller: reader.pubkey(),
        amount: reader.u64(),
        termsHash: reader.hex(32),
        proof: reader.optionalPubkey(),
        timestamp: reader.i64(),
      };
      break;
    case "TermsProposed":
      event = {
        program: "ppv_escrow",
        name: "TermsProposed",
        agreement: reader.pubkey(),
        terms: reader.pubkey(),
        version: reader.u32(),
        deliveryDeadline: reader.i64(),
        graceSeconds: reader.i64(),
        reviewSeconds: reader.i64(),
        settlementPolicy: reader.settlementPolicy(),
        redelivery: reader.redelivery(),
        timestamp: reader.i64(),
      };
      break;
    case "TermsAccepted":
      event = {
        program: "ppv_escrow",
        name: "TermsAccepted",
        agreement: reader.pubkey(),
        terms: reader.pubkey(),
        version: reader.u32(),
        deliveryDeadline: reader.i64(),
        graceSeconds: reader.i64(),
        reviewSeconds: reader.i64(),
        settlementPolicy: reader.settlementPolicy(),
        redelivery: reader.redelivery(),
        acceptedBy: reader.pubkey(),
        timestamp: reader.i64(),
      };
      break;
    case "ExtensionProposed":
      event = {
        program: "ppv_escrow",
        name: "ExtensionProposed",
        agreement: reader.pubkey(),
        terms: reader.pubkey(),
        version: reader.u32(),
        proposedGraceSeconds: reader.i64(),
        timestamp: reader.i64(),
      };
      break;
    case "ObligationExpired":
      event = {
        program: "ppv_escrow",
        name: "ObligationExpired",
        agreement: reader.pubkey(),
        milestone: reader.optionalPubkey(),
        deliveries: reader.u32(),
        buyer: reader.pubkey(),
        seller: reader.pubkey(),
        amount: reader.u64(),
        effectiveDeadline: reader.i64(),
        executedBy: reader.pubkey(),
        agreementState: reader.state(),
        timestamp: reader.i64(),
      };
      break;
    case "DeliveryRecorded":
      event = {
        program: "ppv_escrow",
        name: "DeliveryRecorded",
        agreement: reader.pubkey(),
        milestone: reader.optionalPubkey(),
        proof: reader.pubkey(),
        coreProof: reader.pubkey(),
        seller: reader.pubkey(),
        submission: reader.u32(),
        reviewDeadline: reader.optionalI64(),
        timestamp: reader.i64(),
      };
      break;
    case "ObligationReleased":
      event = {
        program: "ppv_escrow",
        name: "ObligationReleased",
        agreement: reader.pubkey(),
        milestone: reader.optionalPubkey(),
        proof: reader.pubkey(),
        buyer: reader.pubkey(),
        seller: reader.pubkey(),
        amount: reader.u64(),
        reviewDeadline: reader.i64(),
        executedBy: reader.pubkey(),
        agreementState: reader.state(),
        timestamp: reader.i64(),
      };
      break;
    case "MilestoneApprovalBound":
      event = {
        program: "ppv_escrow",
        name: "MilestoneApprovalBound",
        agreement: reader.pubkey(),
        milestone: reader.pubkey(),
        submission: reader.u32(),
        amount: reader.u64(),
        recipient: reader.pubkey(),
        proof: reader.optionalPubkey(),
        timestamp: reader.i64(),
      };
      break;
    case "CounterpartyAssigned":
      event = {
        program: "ppv_escrow",
        name: "CounterpartyAssigned",
        agreement: reader.pubkey(),
        creator: reader.pubkey(),
        counterparty: reader.pubkey(),
        agreementState: reader.state(),
        timestamp: reader.i64(),
      };
      break;
  }
  if (reader.remaining !== 0) throw new RangeError("event data has trailing bytes");
  return event;
}
