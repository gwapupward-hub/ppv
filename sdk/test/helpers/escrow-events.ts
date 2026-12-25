import { createHash } from "node:crypto";
import {
  AGREEMENT_STATES,
  AGREEMENT_TYPES,
  EVENT_IX_TAG,
  SETTLEMENT_POLICIES,
  decodeBase58,
  encodeBase58,
  type AgreementState,
  type AgreementType,
  type EscrowAgreementOpenedEvent,
  type EscrowCounterpartyAssignedEvent,
  type EscrowDisputeOpenedEvent,
  type EscrowDisputeResolvedEvent,
  type EscrowProofApprovedEvent,
  type EscrowProofRejectedEvent,
  type EscrowProofSubmittedEvent,
  type EscrowRefundExecutedEvent,
  type EscrowSettlementExecutedEvent,
  type PpvEscrowEvent,
} from "../../src/index.js";

/**
 * Test-side borsh encoder for `ppv_escrow` events. Layouts mirror
 * `programs/ppv_escrow/src/events/` and are pinned on the Rust side too, so a
 * drift shows up in CI on whichever side moved.
 */

export function addressFromByte(byte: number): string {
  return encodeBase58(new Uint8Array(32).fill(byte));
}

export function hexFromByte(byte: number, length: number): string {
  return Buffer.alloc(length, byte).toString("hex");
}

export function signatureFromByte(byte: number): string {
  return encodeBase58(new Uint8Array(64).fill(byte));
}

function pubkey(value: string): Buffer {
  const bytes = decodeBase58(value);
  if (bytes.length !== 32) throw new Error(`not a 32-byte address: ${value}`);
  return Buffer.from(bytes);
}

function u64(value: bigint): Buffer {
  const out = Buffer.alloc(8);
  out.writeBigUInt64LE(value);
  return out;
}

function u32(value: number): Buffer {
  const out = Buffer.alloc(4);
  out.writeUInt32LE(value);
  return out;
}

function i64(value: number): Buffer {
  const out = Buffer.alloc(8);
  out.writeBigInt64LE(BigInt(value));
  return out;
}

function state(value: AgreementState): Buffer {
  return Buffer.from([AGREEMENT_STATES.indexOf(value)]);
}

function agreementType(value: AgreementType): Buffer {
  return Buffer.from([AGREEMENT_TYPES.indexOf(value)]);
}

function milestoneState(value: "Pending" | "Submitted" | "Approved" | "Settled" | "Expired"): Buffer {
  return Buffer.from([["Pending", "Submitted", "Approved", "Settled", "Expired"].indexOf(value)]);
}

function outcome(value: "SellerPaid" | "BuyerRefunded"): Buffer {
  return Buffer.from([value === "SellerPaid" ? 0 : 1]);
}

function optionalPubkey(value: string | null): Buffer {
  return value === null ? Buffer.from([0]) : Buffer.concat([Buffer.from([1]), pubkey(value)]);
}

function discriminator(name: string): Buffer {
  return createHash("sha256").update(`event:${name}`).digest().subarray(0, 8);
}

export function encodeEscrowEvent(event: PpvEscrowEvent): Uint8Array {
  let body: Buffer = Buffer.alloc(0);
  switch (event.name) {
    case "AgreementOpened":
      body = Buffer.concat([
        pubkey(event.agreement),
        u64(event.agreementId),
        pubkey(event.creator),
        pubkey(event.counterparty),
        agreementType(event.agreementType),
        pubkey(event.mint),
        pubkey(event.vault),
        u64(event.amount),
        Buffer.from(event.termsHash, "hex"),
        state(event.newState),
        i64(event.timestamp),
      ]);
      break;
    case "AgreementFunded":
      body = Buffer.concat([
        pubkey(event.agreement),
        pubkey(event.creator),
        pubkey(event.counterparty),
        u64(event.amount),
        pubkey(event.mint),
        pubkey(event.vault),
        state(event.previousState),
        state(event.newState),
        i64(event.timestamp),
      ]);
      break;
    case "WorkCompleted":
      body = Buffer.concat([
        pubkey(event.agreement),
        pubkey(event.creator),
        pubkey(event.counterparty),
        pubkey(event.actor),
        state(event.previousState),
        state(event.newState),
        i64(event.timestamp),
      ]);
      break;
    case "SettlementExecuted":
      body = Buffer.concat([
        pubkey(event.agreement),
        pubkey(event.buyer),
        pubkey(event.seller),
        u64(event.amount),
        pubkey(event.mint),
        pubkey(event.destination),
        optionalPubkey(event.proof),
        state(event.previousState),
        state(event.newState),
        i64(event.timestamp),
      ]);
      break;
    case "ProofSubmitted":
      body = Buffer.concat([
        pubkey(event.agreement),
        pubkey(event.proof),
        pubkey(event.coreProof),
        pubkey(event.creator),
        pubkey(event.counterparty),
        pubkey(event.submitter),
        u32(event.proofIndex),
        Buffer.from(event.contentHash, "hex"),
        Buffer.from(event.metadataHash, "hex"),
        state(event.agreementState),
        i64(event.timestamp),
      ]);
      break;
    case "ProofApproved":
    case "ProofRejected":
      body = Buffer.concat([
        pubkey(event.agreement),
        pubkey(event.proof),
        pubkey(event.coreProof),
        pubkey(event.creator),
        pubkey(event.counterparty),
        pubkey(event.submitter),
        pubkey(event.decidedBy),
        u32(event.proofIndex),
        state(event.agreementState),
        i64(event.timestamp),
      ]);
      break;
    case "AgreementAbandoned":
      body = Buffer.concat([
        pubkey(event.agreement),
        pubkey(event.creator),
        pubkey(event.counterparty),
        pubkey(event.cancelledBy),
        state(event.previousState),
        state(event.newState),
        i64(event.timestamp),
      ]);
      break;
    case "DisputeOpened":
      body = Buffer.concat([
        pubkey(event.agreement),
        pubkey(event.creator),
        pubkey(event.counterparty),
        pubkey(event.openedBy),
        Buffer.from(event.reasonHash, "hex"),
        state(event.previousState),
        state(event.newState),
        i64(event.timestamp),
      ]);
      break;
    case "DisputeResolved":
      body = Buffer.concat([
        pubkey(event.agreement),
        pubkey(event.creator),
        pubkey(event.counterparty),
        pubkey(event.resolvedBy),
        pubkey(event.beneficiary),
        outcome(event.outcome),
        pubkey(event.openedBy),
        state(event.resultingState),
        i64(event.timestamp),
      ]);
      break;
    case "RefundExecuted":
      body = Buffer.concat([
        pubkey(event.agreement),
        pubkey(event.buyer),
        pubkey(event.seller),
        pubkey(event.refundedBy),
        u64(event.amount),
        pubkey(event.mint),
        pubkey(event.destination),
        state(event.previousState),
        state(event.newState),
        i64(event.timestamp),
      ]);
      break;
    case "MilestoneCreated":
      body = Buffer.concat([
        pubkey(event.agreement),
        pubkey(event.milestone),
        pubkey(event.creator),
        pubkey(event.counterparty),
        u32(event.milestoneIndex),
        u64(event.amount),
        Buffer.from(event.termsHash, "hex"),
        state(event.agreementState),
        i64(event.timestamp),
      ]);
      break;
    case "MilestoneSubmitted":
    case "MilestoneApproved":
    case "MilestoneRejected":
      body = Buffer.concat([
        pubkey(event.agreement),
        pubkey(event.milestone),
        pubkey(event.creator),
        pubkey(event.counterparty),
        u32(event.milestoneIndex),
        milestoneState(event.previousState),
        milestoneState(event.newState),
        state(event.agreementState),
        i64(event.timestamp),
      ]);
      break;
    case "MilestoneSettled":
      body = Buffer.concat([
        pubkey(event.agreement),
        pubkey(event.milestone),
        pubkey(event.creator),
        pubkey(event.counterparty),
        u32(event.milestoneIndex),
        u64(event.amount),
        pubkey(event.destination),
        optionalPubkey(event.proof),
        milestoneState(event.previousState),
        milestoneState(event.newState),
        state(event.agreementState),
        i64(event.timestamp),
      ]);
      break;
    case "SettlementApproved":
      body = Buffer.concat([
        pubkey(event.agreement),
        pubkey(event.buyer),
        pubkey(event.seller),
        u64(event.amount),
        Buffer.from(event.termsHash, "hex"),
        optionalPubkey(event.proof),
        i64(event.timestamp),
      ]);
      break;
    case "TermsProposed":
    case "TermsAccepted":
      body = Buffer.concat([
        pubkey(event.agreement),
        pubkey(event.terms),
        u32(event.version),
        i64(event.deliveryDeadline),
        i64(event.graceSeconds),
        i64(event.reviewSeconds),
        Buffer.from([SETTLEMENT_POLICIES.indexOf(event.settlementPolicy)]),
        i64(event.redelivery.seconds),
        Buffer.from([event.redelivery.count]),
        ...(event.name === "TermsAccepted" ? [pubkey(event.acceptedBy)] : []),
        i64(event.timestamp),
      ]);
      break;
    case "ExtensionProposed":
      body = Buffer.concat([
        pubkey(event.agreement),
        pubkey(event.terms),
        u32(event.version),
        i64(event.proposedGraceSeconds),
        i64(event.timestamp),
      ]);
      break;
    case "DeliveryRecorded":
      body = Buffer.concat([
        pubkey(event.agreement),
        optionalPubkey(event.milestone),
        pubkey(event.proof),
        pubkey(event.coreProof),
        pubkey(event.seller),
        u32(event.submission),
        event.reviewDeadline === null
          ? Buffer.from([0])
          : Buffer.concat([Buffer.from([1]), i64(event.reviewDeadline)]),
        i64(event.timestamp),
      ]);
      break;
    case "ObligationReleased":
      body = Buffer.concat([
        pubkey(event.agreement),
        optionalPubkey(event.milestone),
        pubkey(event.proof),
        pubkey(event.buyer),
        pubkey(event.seller),
        u64(event.amount),
        i64(event.reviewDeadline),
        pubkey(event.executedBy),
        state(event.agreementState),
        i64(event.timestamp),
      ]);
      break;
    case "DisputeSplit":
      body = Buffer.concat([
        pubkey(event.agreement),
        pubkey(event.buyer),
        pubkey(event.seller),
        u64(event.buyerAmount),
        u64(event.sellerAmount),
        pubkey(event.openedBy),
        state(event.resultingState),
        i64(event.timestamp),
      ]);
      break;
    case "PauseAuthoritySet":
      body = Buffer.concat([pubkey(event.authority), pubkey(event.setBy), i64(event.timestamp)]);
      break;
    case "IngressPaused":
      body = Buffer.concat([pubkey(event.authority), i64(event.pausedUntil), i64(event.timestamp)]);
      break;
    case "ObligationExpired":
      body = Buffer.concat([
        pubkey(event.agreement),
        optionalPubkey(event.milestone),
        u32(event.deliveries),
        pubkey(event.buyer),
        pubkey(event.seller),
        u64(event.amount),
        i64(event.effectiveDeadline),
        pubkey(event.executedBy),
        state(event.agreementState),
        i64(event.timestamp),
      ]);
      break;
    case "MilestoneApprovalBound":
      body = Buffer.concat([
        pubkey(event.agreement),
        pubkey(event.milestone),
        u32(event.submission),
        u64(event.amount),
        pubkey(event.recipient),
        optionalPubkey(event.proof),
        i64(event.timestamp),
      ]);
      break;
    case "CounterpartyAssigned":
      body = Buffer.concat([
        pubkey(event.agreement),
        pubkey(event.creator),
        pubkey(event.counterparty),
        state(event.agreementState),
        i64(event.timestamp),
      ]);
      break;
  }
  return Uint8Array.from(Buffer.concat([Buffer.from(EVENT_IX_TAG), discriminator(event.name), body]));
}

const BUYER = addressFromByte(1);
const SELLER = addressFromByte(2);
const MINT = addressFromByte(3);
const VAULT = addressFromByte(4);
const AGREEMENT = addressFromByte(5);
const SELLER_ATA = addressFromByte(6);

/** One complete, well-formed lifecycle, shared by the event and receipt tests. */
export const LIFECYCLE_FIXTURE: readonly PpvEscrowEvent[] = [
  {
    program: "ppv_escrow",
    name: "AgreementOpened",
    agreement: AGREEMENT,
    agreementId: 42n,
    creator: BUYER,
    counterparty: SELLER,
    agreementType: "Escrow",
    mint: MINT,
    vault: VAULT,
    amount: 100_000_000n,
    termsHash: hexFromByte(7, 32),
    newState: "Open",
    timestamp: 1_700_000_000,
  },
  {
    program: "ppv_escrow",
    name: "AgreementFunded",
    agreement: AGREEMENT,
    creator: BUYER,
    counterparty: SELLER,
    amount: 100_000_000n,
    mint: MINT,
    vault: VAULT,
    previousState: "Open",
    newState: "Funded",
    timestamp: 1_700_000_100,
  },
  {
    program: "ppv_escrow",
    name: "WorkCompleted",
    agreement: AGREEMENT,
    creator: BUYER,
    counterparty: SELLER,
    actor: SELLER,
    previousState: "Funded",
    newState: "Completed",
    timestamp: 1_700_000_200,
  },
  {
    program: "ppv_escrow",
    name: "SettlementApproved",
    agreement: AGREEMENT,
    buyer: BUYER,
    seller: SELLER,
    amount: 100_000_000n,
    termsHash: "a".repeat(64),
    proof: null,
    timestamp: 1700000300,
  },
  {
    program: "ppv_escrow",
    name: "SettlementExecuted",
    agreement: AGREEMENT,
    buyer: BUYER,
    seller: SELLER,
    amount: 100_000_000n,
    mint: MINT,
    destination: SELLER_ATA,
    proof: null,
    previousState: "Approved",
    newState: "Settled",
    timestamp: 1_700_000_300,
  },
];

const PROOF = addressFromByte(8);
/** The ppv_core record the same instruction mints. */
const CORE_PROOF = addressFromByte(9);

/** One proof anchored while the agreement was Funded, for the annotation tests. */
export const PROOF_FIXTURE: EscrowProofSubmittedEvent = {
  program: "ppv_escrow",
  name: "ProofSubmitted",
  agreement: AGREEMENT,
  proof: PROOF,
  coreProof: CORE_PROOF,
  creator: BUYER,
  counterparty: SELLER,
  submitter: SELLER,
  proofIndex: 0,
  contentHash: hexFromByte(12, 32),
  metadataHash: hexFromByte(0, 32),
  agreementState: "Funded",
  timestamp: 1_700_000_150,
};

/** The buyer accepting the seller's deliverable. */
export const PROOF_APPROVED_FIXTURE: EscrowProofApprovedEvent = {
  program: "ppv_escrow",
  name: "ProofApproved",
  agreement: AGREEMENT,
  proof: PROOF,
  coreProof: CORE_PROOF,
  creator: BUYER,
  counterparty: SELLER,
  submitter: SELLER,
  decidedBy: BUYER,
  proofIndex: 0,
  agreementState: "Funded",
  timestamp: 1_700_000_180,
};

export const PROOF_REJECTED_FIXTURE: EscrowProofRejectedEvent = {
  ...PROOF_APPROVED_FIXTURE,
  name: "ProofRejected",
};

const BUYER_ATA = addressFromByte(13);

/** A dispute the seller conceded: the buyer gets its money back. */
export const DISPUTE_OPENED_FIXTURE: EscrowDisputeOpenedEvent = {
  program: "ppv_escrow",
  name: "DisputeOpened",
  agreement: AGREEMENT,
  creator: BUYER,
  counterparty: SELLER,
  openedBy: BUYER,
  reasonHash: hexFromByte(21, 32),
  previousState: "Funded",
  newState: "Disputed",
  timestamp: 1_700_000_400,
};

export const REFUND_FIXTURE: EscrowRefundExecutedEvent = {
  program: "ppv_escrow",
  name: "RefundExecuted",
  agreement: AGREEMENT,
  buyer: BUYER,
  seller: SELLER,
  refundedBy: SELLER,
  amount: 100_000_000n,
  mint: MINT,
  destination: BUYER_ATA,
  previousState: "Disputed",
  newState: "Refunded",
  timestamp: 1_700_000_500,
};

export const DISPUTE_RESOLVED_FIXTURE: EscrowDisputeResolvedEvent = {
  program: "ppv_escrow",
  name: "DisputeResolved",
  agreement: AGREEMENT,
  creator: BUYER,
  counterparty: SELLER,
  resolvedBy: SELLER,
  beneficiary: BUYER,
  outcome: "BuyerRefunded",
  openedBy: BUYER,
  resultingState: "Refunded",
  timestamp: 1_700_000_500,
};

export const DISPUTE_FIXTURE: readonly PpvEscrowEvent[] = [
  DISPUTE_OPENED_FIXTURE,
  REFUND_FIXTURE,
  DISPUTE_RESOLVED_FIXTURE,
];

export const CANCELLED_FIXTURE: PpvEscrowEvent = {
  program: "ppv_escrow",
  name: "AgreementAbandoned",
  agreement: AGREEMENT,
  creator: BUYER,
  counterparty: SELLER,
  cancelledBy: BUYER,
  previousState: "Open",
  newState: "Cancelled",
  timestamp: 1_700_000_050,
};

/** The settlement step of the lifecycle, narrowed for tests that vary it. */
export const SETTLEMENT_FIXTURE: EscrowSettlementExecutedEvent = (() => {
  const event = LIFECYCLE_FIXTURE[4];
  if (event?.name !== "SettlementExecuted") throw new Error("fixture order changed");
  return event;
})();

const MILESTONE_A = addressFromByte(14);
const MILESTONE_B = addressFromByte(15);

/**
 * A two-tranche contract funded once and released in parts. The settlement
 * events are the same ones a single-payment agreement emits: the first leaves
 * the agreement Funded, the last one settles it.
 */
export const MILESTONE_FIXTURE: readonly PpvEscrowEvent[] = [
  {
    program: "ppv_escrow",
    name: "MilestoneCreated",
    agreement: AGREEMENT,
    milestone: MILESTONE_A,
    creator: BUYER,
    counterparty: SELLER,
    milestoneIndex: 0,
    amount: 60_000_000n,
    termsHash: hexFromByte(31, 32),
    agreementState: "Open",
    timestamp: 1_700_000_010,
  },
  {
    program: "ppv_escrow",
    name: "MilestoneCreated",
    agreement: AGREEMENT,
    milestone: MILESTONE_B,
    creator: BUYER,
    counterparty: SELLER,
    milestoneIndex: 1,
    amount: 40_000_000n,
    termsHash: hexFromByte(32, 32),
    agreementState: "Open",
    timestamp: 1_700_000_011,
  },
  {
    program: "ppv_escrow",
    name: "MilestoneSubmitted",
    agreement: AGREEMENT,
    milestone: MILESTONE_A,
    creator: BUYER,
    counterparty: SELLER,
    milestoneIndex: 0,
    previousState: "Pending",
    newState: "Submitted",
    agreementState: "Funded",
    timestamp: 1_700_000_120,
  },
  {
    program: "ppv_escrow",
    name: "MilestoneApproved",
    agreement: AGREEMENT,
    milestone: MILESTONE_A,
    creator: BUYER,
    counterparty: SELLER,
    milestoneIndex: 0,
    previousState: "Submitted",
    newState: "Approved",
    agreementState: "Funded",
    timestamp: 1_700_000_130,
  },
  {
    program: "ppv_escrow",
    name: "MilestoneRejected",
    agreement: AGREEMENT,
    milestone: MILESTONE_B,
    creator: BUYER,
    counterparty: SELLER,
    milestoneIndex: 1,
    previousState: "Submitted",
    newState: "Pending",
    agreementState: "Funded",
    timestamp: 1_700_000_140,
  },
  {
    program: "ppv_escrow",
    name: "MilestoneSettled",
    agreement: AGREEMENT,
    milestone: MILESTONE_A,
    creator: BUYER,
    counterparty: SELLER,
    milestoneIndex: 0,
    amount: 60_000_000n,
    destination: SELLER_ATA,
    proof: null,
    previousState: "Approved",
    newState: "Settled",
    agreementState: "Funded",
    timestamp: 1_700_000_150,
  },
];

/** A bounty naming its winner after the money was already escrowed. */
export const OPENED_FIXTURE: EscrowAgreementOpenedEvent = (() => {
  const event = LIFECYCLE_FIXTURE[0];
  if (event?.name !== "AgreementOpened") throw new Error("fixture order changed");
  return event;
})();

export const COUNTERPARTY_ASSIGNED_FIXTURE: EscrowCounterpartyAssignedEvent = {
  program: "ppv_escrow",
  name: "CounterpartyAssigned",
  agreement: AGREEMENT,
  creator: BUYER,
  counterparty: SELLER,
  agreementState: "Funded",
  timestamp: 1_700_000_110,
};

export const FIXTURE_ADDRESSES = { BUYER, SELLER, MINT, VAULT, AGREEMENT, SELLER_ATA, PROOF, BUYER_ATA, MILESTONE_A, MILESTONE_B };

/** A dispute divided 40/60: one transaction, one transition. */
export const SPLIT_FIXTURE: readonly PpvEscrowEvent[] = (() => {
  const base = { program: "ppv_escrow" as const, agreement: AGREEMENT, buyer: BUYER, seller: SELLER, timestamp: 1_700_000_800 };
  return [
    { ...base, name: "DisputeSplit", buyerAmount: 40_000_000n, sellerAmount: 60_000_000n, openedBy: BUYER, resultingState: "Settled" },
    { ...base, name: "RefundExecuted", refundedBy: SELLER, amount: 40_000_000n, mint: MINT, destination: BUYER_ATA, previousState: "Disputed", newState: "Disputed" },
    { ...base, name: "SettlementExecuted", amount: 60_000_000n, mint: MINT, destination: SELLER_ATA, proof: null, previousState: "Disputed", newState: "Settled" },
  ];
})();

/** The events that name no agreement. */
export const PAUSE_FIXTURE: readonly PpvEscrowEvent[] = [
  { program: "ppv_escrow", name: "PauseAuthoritySet", authority: MINT, setBy: VAULT, timestamp: 1_700_000_000 },
  { program: "ppv_escrow", name: "IngressPaused", authority: MINT, pausedUntil: 1_700_259_200, timestamp: 1_700_000_000 },
];

/** The events that carry no lifecycle transition of their own. */
export const MAEP_FIXTURE: readonly PpvEscrowEvent[] = (() => {
  const base = { program: "ppv_escrow" as const, agreement: AGREEMENT, timestamp: 1_700_000_900 };
  const terms = { ...base, terms: VAULT, version: 1, deliveryDeadline: 1_800_000_000, graceSeconds: 60, reviewSeconds: 120, settlementPolicy: "ReleaseAfterReview" as const, redelivery: { seconds: 604_800, count: 2 } };
  return [
    { ...terms, name: "TermsProposed" },
    { ...terms, name: "TermsAccepted", acceptedBy: SELLER },
    { ...base, name: "ExtensionProposed", terms: VAULT, version: 1, proposedGraceSeconds: 90 },
    {
      ...base,
      name: "ObligationExpired",
      milestone: null,
      deliveries: 0,
      buyer: BUYER,
      seller: SELLER,
      amount: 100_000_000n,
      effectiveDeadline: 1_800_000_060,
      executedBy: MINT,
      agreementState: "Refunded",
    },
    { ...base, name: "DeliveryRecorded", milestone: null, proof: PROOF, coreProof: MINT, seller: SELLER, submission: 1, reviewDeadline: 1_800_000_120 },
    { ...base, name: "DeliveryRecorded", milestone: VAULT, proof: PROOF, coreProof: MINT, seller: SELLER, submission: 2, reviewDeadline: null },
    {
      ...base,
      name: "ObligationReleased",
      milestone: null,
      proof: PROOF,
      buyer: BUYER,
      seller: SELLER,
      amount: 100_000_000n,
      reviewDeadline: 1_800_000_120,
      executedBy: MINT,
      agreementState: "Settled",
    },
    { ...base, name: "MilestoneApprovalBound", milestone: VAULT, submission: 1, amount: 50n, recipient: SELLER, proof: null },
  ];
})();
