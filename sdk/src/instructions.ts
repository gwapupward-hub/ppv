import { decodeBase58 } from "./reputation/base58.js";
import {
  coreProofId,
  deriveAgreement as deriveEscrowAgreement,
  deriveCoreProof,
  deriveIngressPause,
  deriveMilestone,
  deriveProof,
  deriveTerms,
  deriveVault,
  deriveVaultAuthority,
  findProgramAddress,
  type Address,
} from "./escrow/pdas.js";
import { requireSupportedMint, type Cluster } from "./escrow/mints.js";
import { MIN_RELEASE_REVIEW_SECONDS, SETTLEMENT_POLICIES, type RedeliveryLimit, type SettlementPolicy } from "./escrow/states.js";
import { anchorDiscriminator } from "./reputation/hashing.js";

export const SYSTEM_PROGRAM_ID = "11111111111111111111111111111111";
export const CLASSIC_TOKEN_PROGRAM_ID = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
const EVENT_AUTHORITY_SEED = new TextEncoder().encode("__event_authority");
const CORE_PROOF_SEED = new TextEncoder().encode("proof");
const COMMERCE_AGREEMENT_SEED = new TextEncoder().encode("agreement");

export type InstructionAccountSpec = Readonly<{
  address: Address;
  isSigner: boolean;
  isWritable: boolean;
}>;

export type InstructionSpec = Readonly<{
  programId: Address;
  accounts: readonly InstructionAccountSpec[];
  data: Uint8Array;
}>;

export type CoreProofInstructionKind =
  | "creation"
  | "document"
  | "agreement"
  | "invoice"
  | "deliverable"
  | "other";

const CORE_PROOF_KINDS: readonly CoreProofInstructionKind[] = [
  "creation",
  "document",
  "agreement",
  "invoice",
  "deliverable",
  "other",
];

export type EscrowAgreementType = "Escrow" | "Invoice" | "Contract" | "MilestoneContract" | "Bounty" | "ProofOnly";

const ESCROW_AGREEMENT_TYPES: Readonly<Record<EscrowAgreementType, number>> = Object.freeze({
  Escrow: 0,
  Invoice: 1,
  Contract: 2,
  MilestoneContract: 3,
  Bounty: 4,
  ProofOnly: 5,
});

const MAX_U64 = BigInt("18446744073709551615");
const MIN_I64 = BigInt("-9223372036854775808");
const MAX_I64 = BigInt("9223372036854775807");

function addressBytes(address: Address): Uint8Array {
  const bytes = decodeBase58(address);
  if (bytes.length !== 32) throw new RangeError(`not a 32-byte address: ${address}`);
  return bytes;
}

function exactInteger(value: bigint | string, label: string): bigint {
  if (typeof value === "bigint") return value;
  if (!/^-?(0|[1-9][0-9]*)$/.test(value)) throw new RangeError(`${label} must be an exact base-10 integer`);
  return BigInt(value);
}

function u64(value: bigint | string, label = "u64"): Uint8Array {
  const parsed = exactInteger(value, label);
  if (parsed < 0n || parsed > MAX_U64) throw new RangeError(`${label} is out of u64 range`);
  const out = new Uint8Array(8);
  new DataView(out.buffer).setBigUint64(0, parsed, true);
  return out;
}

function positiveU64(value: bigint | string, label: string): Uint8Array {
  const encoded = u64(value, label);
  if (exactInteger(value, label) === 0n) throw new RangeError(`${label} must be greater than zero`);
  return encoded;
}

function i64(value: bigint | string, label = "i64"): Uint8Array {
  const parsed = exactInteger(value, label);
  if (parsed < MIN_I64 || parsed > MAX_I64) throw new RangeError(`${label} is out of i64 range`);
  const out = new Uint8Array(8);
  new DataView(out.buffer).setBigInt64(0, parsed, true);
  return out;
}

function u32(value: number, label = "u32"): Uint8Array {
  if (!Number.isInteger(value) || value < 0 || value > 0xffff_ffff) {
    throw new RangeError(`${label} is out of u32 range`);
  }
  const out = new Uint8Array(4);
  new DataView(out.buffer).setUint32(0, value, true);
  return out;
}

function fixed(value: Uint8Array, bytes: number, label: string, nonZero = false): Uint8Array {
  if (!(value instanceof Uint8Array) || value.length !== bytes) {
    throw new RangeError(`${label} must be exactly ${bytes} bytes`);
  }
  if (nonZero && value.every((byte) => byte === 0)) {
    throw new RangeError(`${label} must not be all zeroes`);
  }
  return value;
}

function concat(parts: readonly Uint8Array[]): Uint8Array {
  const size = parts.reduce((sum, part) => sum + part.length, 0);
  const out = new Uint8Array(size);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

const ro = (address: Address): InstructionAccountSpec => ({ address, isSigner: false, isWritable: false });
const rw = (address: Address): InstructionAccountSpec => ({ address, isSigner: false, isWritable: true });
const signer = (address: Address, isWritable = false): InstructionAccountSpec => ({
  address,
  isSigner: true,
  isWritable,
});

export function deriveEventAuthority(programId: Address): Address {
  return findProgramAddress([EVENT_AUTHORITY_SEED], programId).address;
}

function eventAccounts(programId: Address): readonly InstructionAccountSpec[] {
  return [ro(deriveEventAuthority(programId)), ro(programId)];
}

function instruction(
  programId: Address,
  name: string,
  accounts: readonly InstructionAccountSpec[],
  args: readonly Uint8Array[] = [],
): InstructionSpec {
  return {
    programId,
    accounts: [...accounts, ...eventAccounts(programId)],
    data: concat([anchorDiscriminator("global", name), ...args]),
  };
}

export function deriveCoreProofRecord(
  programId: Address,
  authority: Address,
  proofId: Uint8Array,
): Address {
  return findProgramAddress(
    [CORE_PROOF_SEED, addressBytes(authority), fixed(proofId, 16, "proofId")],
    programId,
  ).address;
}

export function deriveCommerceAgreement(
  programId: Address,
  partyA: Address,
  agreementId: Uint8Array,
): Address {
  return findProgramAddress(
    [COMMERCE_AGREEMENT_SEED, addressBytes(partyA), fixed(agreementId, 16, "agreementId")],
    programId,
  ).address;
}

export function buildCreateProofInstruction(input: {
  programId: Address;
  authority: Address;
  proofId: Uint8Array;
  contentHash: Uint8Array;
  contextHash: Uint8Array;
  kind: CoreProofInstructionKind;
}): InstructionSpec {
  const kind = CORE_PROOF_KINDS.indexOf(input.kind);
  if (kind < 0) throw new RangeError(`unknown proof kind: ${input.kind}`);
  const proofId = fixed(input.proofId, 16, "proofId");
  const proof = deriveCoreProofRecord(input.programId, input.authority, proofId);
  return instruction(
    input.programId,
    "create_proof",
    [signer(input.authority, true), rw(proof), ro(SYSTEM_PROGRAM_ID)],
    [
      proofId,
      fixed(input.contentHash, 32, "contentHash", true),
      fixed(input.contextHash, 32, "contextHash"),
      Uint8Array.of(kind),
    ],
  );
}

export function buildRevokeProofInstruction(input: {
  programId: Address;
  authority: Address;
  proof: Address;
}): InstructionSpec {
  return instruction(input.programId, "revoke_proof", [signer(input.authority), rw(input.proof)]);
}

export function buildCreateCommerceAgreementInstruction(input: {
  programId: Address;
  partyA: Address;
  partyB: Address;
  agreementId: Uint8Array;
  contentHash: Uint8Array;
  termsHash: Uint8Array;
  expiresAt: bigint | string;
}): InstructionSpec {
  if (input.partyA === input.partyB || input.partyB === SYSTEM_PROGRAM_ID) {
    throw new RangeError("partyB must be a distinct non-default wallet");
  }
  fixed(addressBytes(input.partyB), 32, "partyB");
  const agreementId = fixed(input.agreementId, 16, "agreementId");
  const agreement = deriveCommerceAgreement(input.programId, input.partyA, agreementId);
  return instruction(
    input.programId,
    "create_agreement",
    [signer(input.partyA, true), rw(agreement), ro(SYSTEM_PROGRAM_ID)],
    [
      agreementId,
      addressBytes(input.partyB),
      fixed(input.contentHash, 32, "contentHash", true),
      fixed(input.termsHash, 32, "termsHash", true),
      i64(input.expiresAt, "expiresAt"),
    ],
  );
}

export function buildReviseCommerceAgreementInstruction(input: {
  programId: Address;
  signer: Address;
  agreement: Address;
  expectedVersion: number;
  contentHash: Uint8Array;
  termsHash: Uint8Array;
}): InstructionSpec {
  return instruction(
    input.programId,
    "propose_revision",
    [signer(input.signer), rw(input.agreement)],
    [
      u32(input.expectedVersion, "expectedVersion"),
      fixed(input.contentHash, 32, "contentHash", true),
      fixed(input.termsHash, 32, "termsHash", true),
    ],
  );
}

export function buildSignCommerceAgreementInstruction(input: {
  programId: Address;
  signer: Address;
  agreement: Address;
  expectedVersion: number;
  contentHash: Uint8Array;
  termsHash: Uint8Array;
}): InstructionSpec {
  return instruction(
    input.programId,
    "sign_agreement",
    [signer(input.signer), rw(input.agreement)],
    [
      u32(input.expectedVersion, "expectedVersion"),
      fixed(input.contentHash, 32, "contentHash", true),
      fixed(input.termsHash, 32, "termsHash", true),
    ],
  );
}

export function buildCancelCommerceAgreementInstruction(input: {
  programId: Address;
  signer: Address;
  agreement: Address;
}): InstructionSpec {
  return instruction(input.programId, "cancel_agreement", [signer(input.signer), rw(input.agreement)]);
}

function escrowInstruction(
  programId: Address,
  name: string,
  accounts: readonly InstructionAccountSpec[],
  args: readonly Uint8Array[] = [],
): InstructionSpec {
  return instruction(programId, name, accounts, args);
}

function citationAccounts(input: {
  programId: Address;
  settlementProof?: Address | null;
  coreProof?: Address | null;
}): readonly [InstructionAccountSpec, InstructionAccountSpec] {
  const settlementProof = input.settlementProof ?? null;
  const coreProof = input.coreProof ?? null;
  if ((settlementProof === null) !== (coreProof === null)) {
    throw new RangeError("settlementProof and coreProof must be supplied together");
  }
  if (settlementProof !== null && settlementProof === coreProof) {
    throw new RangeError("settlementProof and coreProof are distinct accounts");
  }
  return [
    ro(settlementProof ?? input.programId),
    ro(coreProof ?? input.programId),
  ];
}

/** `cluster` decides which tokens are accepted. See `escrow/mints.ts`. */
export function buildInitializeEscrowInstruction(input: {
  programId: Address;
  cluster: Cluster;
  creator: Address;
  mint: Address;
  agreementId: bigint | string;
  counterparty: Address;
  agreementType?: EscrowAgreementType;
  amountBaseUnits: bigint | string;
  termsHash: Uint8Array;
  tokenProgram?: Address;
}): InstructionSpec {
  requireSupportedMint(input.cluster, input.mint);
  const agreementType = input.agreementType ?? "Escrow";
  const agreementTypeIndex = ESCROW_AGREEMENT_TYPES[agreementType];
  if (agreementTypeIndex === undefined) throw new RangeError(`unknown agreement type: ${agreementType}`);
  if (!["Escrow", "MilestoneContract", "Bounty"].includes(agreementType)) {
    throw new RangeError(`${agreementType} is reserved and not currently supported by ppv_escrow`);
  }
  if (input.counterparty === input.creator || (agreementType !== "Bounty" && input.counterparty === SYSTEM_PROGRAM_ID)) {
    throw new RangeError("counterparty is not valid for this agreement type");
  }
  const agreement = deriveEscrowAgreement(input.programId, input.creator, exactInteger(input.agreementId, "agreementId")).address;
  const vaultAuthority = deriveVaultAuthority(input.programId, agreement).address;
  const vault = deriveVault(input.programId, agreement).address;
  return escrowInstruction(
    input.programId,
    "initialize_agreement",
    [
      signer(input.creator, true),
      ro(input.mint),
      rw(agreement),
      ro(vaultAuthority),
      rw(vault),
      ro(input.tokenProgram ?? CLASSIC_TOKEN_PROGRAM_ID),
      ro(SYSTEM_PROGRAM_ID),
      ro(deriveIngressPause(input.programId).address),
    ],
    [
      u64(input.agreementId, "agreementId"),
      addressBytes(input.counterparty),
      Uint8Array.of(agreementTypeIndex),
      positiveU64(input.amountBaseUnits, "amountBaseUnits"),
      fixed(input.termsHash, 32, "termsHash", true),
    ],
  );
}

/**
 * The optional terms account. Derived unless the caller passes `null`, which is
 * right only for an agreement created before deadlines existed: the program
 * refuses a newer one without it.
 */
function optionalTerms(input: {
  programId: Address;
  agreement: Address;
  terms?: Address | null;
}): InstructionAccountSpec {
  if (input.terms === null) return ro(input.programId);
  return ro(input.terms ?? deriveTerms(input.programId, input.agreement).address);
}

export function buildFundEscrowInstruction(input: {
  programId: Address;
  cluster: Cluster;
  buyer: Address;
  agreement: Address;
  mint: Address;
  vault: Address;
  funderTokenAccount: Address;
  terms?: Address | null;
  tokenProgram?: Address;
}): InstructionSpec {
  requireSupportedMint(input.cluster, input.mint);
  return escrowInstruction(input.programId, "fund", [
    signer(input.buyer),
    rw(input.agreement),
    ro(input.mint),
    rw(input.vault),
    rw(input.funderTokenAccount),
    ro(input.tokenProgram ?? CLASSIC_TOKEN_PROGRAM_ID),
    optionalTerms(input),
    ro(deriveIngressPause(input.programId).address),
  ]);
}

/**
 * The evidence a delivery rests on: the seller's own, unused, and committed
 * under this agreement. Commit it in the same transaction as the delivery
 * where possible, so the buyer cannot refuse it in between. Only an agreement
 * created before deadlines existed may pass null.
 */
type DeliveryEvidence = { evidence: Address | null; coreProof: Address | null };

function evidenceAccounts(
  input: { programId: Address } & DeliveryEvidence,
): readonly [InstructionAccountSpec, InstructionAccountSpec] {
  if ((input.evidence === null) !== (input.coreProof === null)) {
    throw new RangeError("evidence and coreProof must be supplied together");
  }
  return [
    input.evidence === null ? ro(input.programId) : rw(input.evidence),
    ro(input.coreProof ?? input.programId),
  ];
}

/**
 * After its review ended, the buyer may still object to a delivery whose
 * evidence was rejected in time or withdrawn, by presenting that evidence.
 */
type LateObjection = { evidence?: Address | null; coreProof?: Address | null };

function lateObjectionAccounts(
  input: { programId: Address } & LateObjection,
): readonly [InstructionAccountSpec, InstructionAccountSpec] {
  const [evidence, coreProof] = evidenceAccounts({
    programId: input.programId,
    evidence: input.evidence ?? null,
    coreProof: input.coreProof ?? null,
  });
  return [ro(evidence.address), coreProof];
}

export function buildMarkCompletedEscrowInstruction(
  input: {
    programId: Address;
    seller: Address;
    agreement: Address;
    terms?: Address | null;
  } & DeliveryEvidence,
): InstructionSpec {
  return escrowInstruction(input.programId, "mark_completed", [
    signer(input.seller),
    rw(input.agreement),
    optionalTerms(input),
    ...evidenceAccounts(input),
  ]);
}

export function buildSettleEscrowInstruction(input: {
  programId: Address;
  signer: Address;
  agreement: Address;
  mint: Address;
  vault: Address;
  vaultAuthority: Address;
  sellerTokenAccount: Address;
  settlementProof?: Address | null;
  coreProof?: Address | null;
  tokenProgram?: Address;
}): InstructionSpec {
  const citation = citationAccounts(input);
  return escrowInstruction(input.programId, "settle", [
    signer(input.signer),
    rw(input.agreement),
    ro(input.mint),
    rw(input.vault),
    ro(input.vaultAuthority),
    rw(input.sellerTokenAccount),
    ...citation,
    ro(input.tokenProgram ?? CLASSIC_TOKEN_PROGRAM_ID),
  ]);
}

export function buildCancelEscrowInstruction(input: {
  programId: Address;
  creator: Address;
  agreement: Address;
}): InstructionSpec {
  return escrowInstruction(input.programId, "cancel", [signer(input.creator), rw(input.agreement)]);
}

export function buildRefundEscrowInstruction(input: {
  programId: Address;
  seller: Address;
  agreement: Address;
  mint: Address;
  vault: Address;
  vaultAuthority: Address;
  buyerTokenAccount: Address;
  tokenProgram?: Address;
}): InstructionSpec {
  return escrowInstruction(input.programId, "refund", [
    signer(input.seller),
    rw(input.agreement),
    ro(input.mint),
    rw(input.vault),
    ro(input.vaultAuthority),
    rw(input.buyerTokenAccount),
    ro(input.tokenProgram ?? CLASSIC_TOKEN_PROGRAM_ID),
  ]);
}

export function buildOpenDisputeEscrowInstruction(input: {
  programId: Address;
  party: Address;
  agreement: Address;
  reasonHash: Uint8Array;
  terms?: Address | null;
  /** The tranche in dispute; required when the contract releases after review. */
  milestone?: Address | null;
} & LateObjection): InstructionSpec {
  return escrowInstruction(
    input.programId,
    "open_dispute",
    [
      signer(input.party),
      rw(input.agreement),
      optionalTerms(input),
      ro(input.milestone ?? input.programId),
      ...lateObjectionAccounts(input),
    ],
    [fixed(input.reasonHash, 32, "reasonHash", true)],
  );
}

export function buildResolveDisputeEscrowInstruction(input: {
  programId: Address;
  signer: Address;
  agreement: Address;
  mint: Address;
  vault: Address;
  vaultAuthority: Address;
  destination: Address;
  tokenProgram?: Address;
}): InstructionSpec {
  return escrowInstruction(input.programId, "resolve_dispute", [
    signer(input.signer),
    rw(input.agreement),
    ro(input.mint),
    rw(input.vault),
    ro(input.vaultAuthority),
    rw(input.destination),
    ro(input.tokenProgram ?? CLASSIC_TOKEN_PROGRAM_ID),
  ]);
}

/**
 * Ends a dispute by agreement. Both parties sign the one transaction. The two
 * amounts must be positive and add up to everything the vault still owes.
 */
export function buildSplitDisputeEscrowInstruction(input: {
  programId: Address;
  buyer: Address;
  seller: Address;
  agreement: Address;
  mint: Address;
  vault: Address;
  vaultAuthority: Address;
  buyerTokenAccount: Address;
  sellerTokenAccount: Address;
  buyerAmountBaseUnits: bigint | string;
  sellerAmountBaseUnits: bigint | string;
  tokenProgram?: Address;
}): InstructionSpec {
  return escrowInstruction(
    input.programId,
    "split_dispute",
    [
      signer(input.buyer),
      signer(input.seller),
      rw(input.agreement),
      ro(input.mint),
      rw(input.vault),
      ro(input.vaultAuthority),
      rw(input.buyerTokenAccount),
      rw(input.sellerTokenAccount),
      ro(input.tokenProgram ?? CLASSIC_TOKEN_PROGRAM_ID),
    ],
    [
      positiveU64(input.buyerAmountBaseUnits, "buyerAmountBaseUnits"),
      positiveU64(input.sellerAmountBaseUnits, "sellerAmountBaseUnits"),
    ],
  );
}

export function buildSelectCounterpartyEscrowInstruction(input: {
  programId: Address;
  creator: Address;
  agreement: Address;
  counterparty: Address;
  terms?: Address | null;
}): InstructionSpec {
  return escrowInstruction(
    input.programId,
    "select_counterparty",
    [signer(input.creator), rw(input.agreement), optionalTerms(input)],
    [addressBytes(input.counterparty)],
  );
}

export function buildCreateMilestoneEscrowInstruction(input: {
  programId: Address;
  creator: Address;
  agreement: Address;
  milestoneIndex: number;
  amountBaseUnits: bigint | string;
  termsHash: Uint8Array;
  /** Unix seconds; not before the agreement's accepted delivery deadline. */
  deliveryDeadline: bigint | string;
}): InstructionSpec {
  const milestone = deriveMilestone(input.programId, input.agreement, input.milestoneIndex).address;
  return escrowInstruction(
    input.programId,
    "create_milestone",
    [
      signer(input.creator, true),
      rw(input.agreement),
      rw(milestone),
      ro(SYSTEM_PROGRAM_ID),
      ro(deriveTerms(input.programId, input.agreement).address),
    ],
    [
      positiveU64(input.amountBaseUnits, "amountBaseUnits"),
      fixed(input.termsHash, 32, "termsHash", true),
      i64(input.deliveryDeadline, "deliveryDeadline"),
    ],
  );
}

export function buildSubmitMilestoneEscrowInstruction(
  input: {
    programId: Address;
    signer: Address;
    agreement: Address;
    milestone: Address;
    terms?: Address | null;
  } & DeliveryEvidence,
): InstructionSpec {
  return escrowInstruction(input.programId, "submit_milestone", [
    signer(input.signer),
    ro(input.agreement),
    rw(input.milestone),
    optionalTerms(input),
    ...evidenceAccounts(input),
  ]);
}

/**
 * Names the submission it answers. Refused once that review has ended in a release.
 *
 * After the review, always pass this delivery's `evidence` and `coreProof`. If the
 * seller revoked that Core record, showing it is what starts the refund clock.
 * Without them the rejection counts as late, for good, and the tranche never
 * returns to the buyer by itself.
 */
export function buildRejectMilestoneEscrowInstruction(input: {
  programId: Address;
  signer: Address;
  agreement: Address;
  milestone: Address;
  submission: number;
  terms?: Address | null;
} & LateObjection): InstructionSpec {
  return escrowInstruction(
    input.programId,
    "reject_milestone",
    [
      signer(input.signer),
      ro(input.agreement),
      rw(input.milestone),
      optionalTerms(input),
      ...lateObjectionAccounts(input),
    ],
    [u32(input.submission, "submission")],
  );
}

export function buildApproveMilestoneEscrowInstruction(input: {
  programId: Address;
  signer: Address;
  agreement: Address;
  milestone: Address;
  submission: number;
  amountBaseUnits: bigint | string;
  recipient: Address;
  termsHash: Uint8Array;
  settlementProof?: Address | null;
  coreProof?: Address | null;
}): InstructionSpec {
  return escrowInstruction(
    input.programId,
    "approve_milestone",
    [signer(input.signer), ro(input.agreement), rw(input.milestone), ...citationAccounts(input)],
    [
      u32(input.submission, "submission"),
      positiveU64(input.amountBaseUnits, "amountBaseUnits"),
      addressBytes(input.recipient),
      fixed(input.termsHash, 32, "termsHash", true),
    ],
  );
}

/** The buyer's authorization to pay. `settle` executes it. */
export function buildApproveSettlementEscrowInstruction(input: {
  programId: Address;
  buyer: Address;
  agreement: Address;
  amountBaseUnits: bigint | string;
  recipient: Address;
  termsHash: Uint8Array;
  settlementProof?: Address | null;
  coreProof?: Address | null;
}): InstructionSpec {
  return escrowInstruction(
    input.programId,
    "approve_settlement",
    [signer(input.buyer), rw(input.agreement), ...citationAccounts(input)],
    [
      positiveU64(input.amountBaseUnits, "amountBaseUnits"),
      addressBytes(input.recipient),
      fixed(input.termsHash, 32, "termsHash", true),
    ],
  );
}

/** `Manual` unless the caller says otherwise: a release is never a default. */
function settlementPolicy(policy: SettlementPolicy = "Manual"): Uint8Array {
  const index = SETTLEMENT_POLICIES.indexOf(policy);
  if (index < 0) throw new RangeError(`unknown settlement policy ${policy}`);
  return Uint8Array.of(index);
}

/** Zero for every agreement that is not a milestone contract. */
function redelivery(limit: RedeliveryLimit = { seconds: 0, count: 0 }): Uint8Array {
  if (!Number.isInteger(limit.count) || limit.count < 0 || limit.count > 255) {
    throw new RangeError("redelivery.count is out of u8 range");
  }
  return concat([i64(BigInt(limit.seconds), "redelivery.seconds"), Uint8Array.of(limit.count)]);
}

/**
 * `redelivery` is required for a milestone contract, where the program refuses
 * terms without one. It is never filled in for the caller, because the seller
 * signs it. `DEFAULT_REDELIVERY` is the value to offer first.
 *
 * With a redelivery window, `reviewSeconds` must be at least
 * `MIN_RELEASE_REVIEW_SECONDS`, or the program refuses the terms. The buyer may
 * still approve at any moment.
 */
export function buildProposeTermsEscrowInstruction(input: {
  programId: Address;
  buyer: Address;
  agreement: Address;
  deliveryDeadline: bigint | string;
  graceSeconds?: bigint | string;
  reviewSeconds?: bigint | string;
  settlementPolicy?: SettlementPolicy;
  redelivery?: RedeliveryLimit;
}): InstructionSpec {
  if ((input.redelivery?.seconds ?? 0) > 0 && BigInt(input.reviewSeconds ?? 0n) < BigInt(MIN_RELEASE_REVIEW_SECONDS)) {
    throw new RangeError("a redelivery window needs reviewSeconds of at least 72 hours");
  }
  return escrowInstruction(
    input.programId,
    "propose_terms",
    [
      signer(input.buyer, true),
      ro(input.agreement),
      rw(deriveTerms(input.programId, input.agreement).address),
      ro(SYSTEM_PROGRAM_ID),
    ],
    [
      i64(input.deliveryDeadline, "deliveryDeadline"),
      i64(input.graceSeconds ?? 0n, "graceSeconds"),
      i64(input.reviewSeconds ?? 0n, "reviewSeconds"),
      settlementPolicy(input.settlementPolicy),
      redelivery(input.redelivery),
    ],
  );
}

function updateTerms(
  input: { programId: Address; signer: Address; agreement: Address },
  name: string,
  args: readonly Uint8Array[],
): InstructionSpec {
  return escrowInstruction(
    input.programId,
    name,
    [signer(input.signer), ro(input.agreement), rw(deriveTerms(input.programId, input.agreement).address)],
    args,
  );
}

/** The seller signs the values it saw. */
export function buildAcceptTermsEscrowInstruction(input: {
  programId: Address;
  signer: Address;
  agreement: Address;
  deliveryDeadline: bigint | string;
  graceSeconds?: bigint | string;
  reviewSeconds?: bigint | string;
  settlementPolicy?: SettlementPolicy;
  redelivery?: RedeliveryLimit;
  amountBaseUnits: bigint | string;
  termsHash: Uint8Array;
  /** The number of tranches the seller read. Leave out for the other types. */
  milestoneCount?: number;
}): InstructionSpec {
  return updateTerms(input, "accept_terms", [
    i64(input.deliveryDeadline, "deliveryDeadline"),
    i64(input.graceSeconds ?? 0n, "graceSeconds"),
    i64(input.reviewSeconds ?? 0n, "reviewSeconds"),
    settlementPolicy(input.settlementPolicy),
    redelivery(input.redelivery),
    positiveU64(input.amountBaseUnits, "amountBaseUnits"),
    fixed(input.termsHash, 32, "termsHash", true),
    u32(input.milestoneCount ?? 0, "milestoneCount"),
  ]);
}

export function buildProposeExtensionEscrowInstruction(input: {
  programId: Address;
  signer: Address;
  agreement: Address;
  graceSeconds: bigint | string;
}): InstructionSpec {
  return updateTerms(input, "propose_extension", [i64(input.graceSeconds, "graceSeconds")]);
}

export function buildAcceptExtensionEscrowInstruction(input: {
  programId: Address;
  signer: Address;
  agreement: Address;
  expectedVersion: number;
  graceSeconds: bigint | string;
}): InstructionSpec {
  return updateTerms(input, "accept_extension", [
    u32(input.expectedVersion, "expectedVersion"),
    i64(input.graceSeconds, "graceSeconds"),
  ]);
}

type ExpiryInput = {
  programId: Address;
  caller: Address;
  agreement: Address;
  mint: Address;
  vault: Address;
  vaultAuthority: Address;
  buyerTokenAccount: Address;
  tokenProgram?: Address;
};

/**
 * Permissionless: the program fixes the recipient and the amount. Unless the
 * caller is the buyer, `buyerTokenAccount` must be the buyer's associated
 * token account.
 */
export function buildExpireAgreementEscrowInstruction(input: ExpiryInput): InstructionSpec {
  return escrowInstruction(input.programId, "expire_agreement", [
    signer(input.caller),
    rw(input.agreement),
    ro(deriveTerms(input.programId, input.agreement).address),
    ro(input.mint),
    rw(input.vault),
    ro(input.vaultAuthority),
    rw(input.buyerTokenAccount),
    ro(input.tokenProgram ?? CLASSIC_TOKEN_PROGRAM_ID),
  ]);
}

export function buildExpireMilestoneEscrowInstruction(
  input: ExpiryInput & { milestone: Address },
): InstructionSpec {
  return escrowInstruction(input.programId, "expire_milestone", [
    signer(input.caller),
    rw(input.agreement),
    ro(deriveTerms(input.programId, input.agreement).address),
    rw(input.milestone),
    ro(input.mint),
    rw(input.vault),
    ro(input.vaultAuthority),
    rw(input.buyerTokenAccount),
    ro(input.tokenProgram ?? CLASSIC_TOKEN_PROGRAM_ID),
  ]);
}

type ReleaseInput = {
  programId: Address;
  caller: Address;
  agreement: Address;
  evidence: Address;
  coreProof: Address;
  mint: Address;
  vault: Address;
  vaultAuthority: Address;
  sellerTokenAccount: Address;
  tokenProgram?: Address;
};

/**
 * Pays the seller after a review both parties agreed to and the buyer left
 * unanswered. Permissionless; unless the caller is the seller,
 * `sellerTokenAccount` must be the seller's associated token account.
 */
export function buildReleaseAgreementEscrowInstruction(input: ReleaseInput): InstructionSpec {
  return releaseInstruction(input, "release_agreement", []);
}

export function buildReleaseMilestoneEscrowInstruction(
  input: ReleaseInput & { milestone: Address },
): InstructionSpec {
  return releaseInstruction(input, "release_milestone", [rw(input.milestone)]);
}

function releaseInstruction(
  input: ReleaseInput,
  name: string,
  tranche: readonly InstructionAccountSpec[],
): InstructionSpec {
  return escrowInstruction(input.programId, name, [
    signer(input.caller),
    rw(input.agreement),
    ro(deriveTerms(input.programId, input.agreement).address),
    ...tranche,
    ro(input.evidence),
    ro(input.coreProof),
    ro(input.mint),
    rw(input.vault),
    ro(input.vaultAuthority),
    rw(input.sellerTokenAccount),
    ro(input.tokenProgram ?? CLASSIC_TOKEN_PROGRAM_ID),
  ]);
}

export function buildSettleMilestoneEscrowInstruction(input: {
  programId: Address;
  signer: Address;
  agreement: Address;
  milestone: Address;
  mint: Address;
  vault: Address;
  vaultAuthority: Address;
  sellerTokenAccount: Address;
  settlementProof?: Address | null;
  coreProof?: Address | null;
  tokenProgram?: Address;
}): InstructionSpec {
  const citation = citationAccounts(input);
  return escrowInstruction(input.programId, "settle_milestone", [
    signer(input.signer),
    rw(input.agreement),
    rw(input.milestone),
    ro(input.mint),
    rw(input.vault),
    ro(input.vaultAuthority),
    rw(input.sellerTokenAccount),
    ...citation,
    ro(input.tokenProgram ?? CLASSIC_TOKEN_PROGRAM_ID),
  ]);
}

export function buildSubmitProofEscrowInstruction(input: {
  programId: Address;
  coreProgramId: Address;
  submitter: Address;
  agreement: Address;
  proofIndex: number;
  contentHash: Uint8Array;
  metadataHash: Uint8Array;
}): InstructionSpec {
  const proof = deriveProof(input.programId, input.agreement, input.proofIndex).address;
  const coreProof = deriveCoreProof(
    input.coreProgramId,
    input.submitter,
    input.agreement,
    input.proofIndex,
  ).address;
  return escrowInstruction(
    input.programId,
    "submit_proof",
    [
      signer(input.submitter, true),
      rw(input.agreement),
      rw(proof),
      rw(coreProof),
      ro(deriveEventAuthority(input.coreProgramId)),
      ro(input.coreProgramId),
      ro(SYSTEM_PROGRAM_ID),
    ],
    [
      fixed(input.contentHash, 32, "contentHash", true),
      fixed(input.metadataHash, 32, "metadataHash"),
    ],
  );
}

export function buildDecideProofEscrowInstruction(input: {
  programId: Address;
  action: "approve_proof" | "reject_proof";
  decider: Address;
  agreement: Address;
  proof: Address;
}): InstructionSpec {
  return escrowInstruction(input.programId, input.action, [
    signer(input.decider),
    ro(input.agreement),
    rw(input.proof),
  ]);
}

export function deriveEscrowProofAddress(input: {
  programId: Address;
  agreement: Address;
  proofIndex: number;
}): Address {
  return deriveProof(input.programId, input.agreement, input.proofIndex).address;
}

export function deriveLinkedCoreProofAddress(input: {
  coreProgramId: Address;
  submitter: Address;
  agreement: Address;
  proofIndex: number;
}): Address {
  return deriveCoreProof(
    input.coreProgramId,
    input.submitter,
    input.agreement,
    input.proofIndex,
  ).address;
}

export function deriveLinkedCoreProofId(input: {
  agreement: Address;
  proofIndex: number;
}): Uint8Array {
  return coreProofId(input.agreement, input.proofIndex);
}
