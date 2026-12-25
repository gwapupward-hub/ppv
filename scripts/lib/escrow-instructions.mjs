/**
 * The `ppv_escrow` instruction set, encoded by hand.
 *
 * Deliberately not generated from the IDL, for the same reason
 * `scripts/devnet-lifecycle.mjs` encodes Core and Commerce by hand: a client
 * generated from the same build being tested agrees with that build by
 * construction, and agreeing with itself is not evidence. What an outside
 * integrator actually depends on is the public interface — the discriminator,
 * the borsh argument encoding, the account order, and the PDA seeds — and that
 * is what is written out here. If this file and the deployed program disagree,
 * the transaction fails on chain, which is the failure worth having.
 *
 * Account orders mirror the `#[derive(Accounts)]` structs in
 * `programs/ppv_escrow/src/instructions/` field by field. Anchor's
 * `#[event_cpi]` appends `event_authority` and `program` to the end of every
 * one of them, so every builder here does too.
 *
 * Nothing in this file signs, sends, or reads. It builds instructions.
 */

import { createHash } from "node:crypto";

import { PublicKey, SystemProgram, TransactionInstruction } from "@solana/web3.js";

import { PERMANENT_PROGRAM_IDS } from "./identity.mjs";

export const ESCROW_PROGRAM_ID = new PublicKey(PERMANENT_PROGRAM_IDS.ppv_escrow);
export const CORE_PROGRAM_ID = new PublicKey(PERMANENT_PROGRAM_IDS.ppv_core);

/**
 * Classic SPL Token, and only Classic SPL Token.
 *
 * `ppv_escrow` declares `Program<'info, Token>`, which is this program id and
 * not Token-2022. A Token-2022 mint cannot be escrowed here at all, and the
 * harness must not accidentally create one: transfer hooks and fee extensions
 * change what a transfer means, and every custody assertion in this repository
 * assumes an amount that arrives is the amount that was sent.
 */
export const TOKEN_PROGRAM_ID = new PublicKey("TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA");
export const TOKEN_2022_PROGRAM_ID = new PublicKey("TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb");
export const ASSOCIATED_TOKEN_PROGRAM_ID = new PublicKey(
  "ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL",
);

/** Anchor's instruction discriminator: sha256("global:<name>")[..8]. */
export function instructionDiscriminator(name) {
  return createHash("sha256").update(`global:${name}`).digest().subarray(0, 8);
}

/** Anchor's `#[event_cpi]` accounts, appended to every instruction's list. */
export function eventCpiAccounts(programId = ESCROW_PROGRAM_ID) {
  const [eventAuthority] = PublicKey.findProgramAddressSync(
    [Buffer.from("__event_authority")],
    programId,
  );
  return [
    { pubkey: eventAuthority, isSigner: false, isWritable: false },
    { pubkey: programId, isSigner: false, isWritable: false },
  ];
}

/* ------------------------------------------------------------ derivations */

export function u64(value) {
  const out = Buffer.alloc(8);
  out.writeBigUInt64LE(BigInt(value));
  return out;
}

export function u32(value) {
  const out = Buffer.alloc(4);
  out.writeUInt32LE(value);
  return out;
}

export function deriveAgreement(creator, agreementId, programId = ESCROW_PROGRAM_ID) {
  return PublicKey.findProgramAddressSync(
    [Buffer.from("agreement"), creator.toBuffer(), u64(agreementId)],
    programId,
  );
}

export function deriveVaultAuthority(agreement, programId = ESCROW_PROGRAM_ID) {
  return PublicKey.findProgramAddressSync(
    [Buffer.from("vault"), agreement.toBuffer()],
    programId,
  );
}

export function deriveVault(agreement, programId = ESCROW_PROGRAM_ID) {
  return PublicKey.findProgramAddressSync(
    [Buffer.from("vault_token"), agreement.toBuffer()],
    programId,
  );
}

export function deriveTerms(agreement, programId = ESCROW_PROGRAM_ID) {
  return PublicKey.findProgramAddressSync(
    [Buffer.from("terms"), agreement.toBuffer()],
    programId,
  );
}

/** Always passed, whether or not anyone has created the account. */
export function deriveIngressPause(programId = ESCROW_PROGRAM_ID) {
  return PublicKey.findProgramAddressSync([Buffer.from("ingress_pause")], programId);
}

export function i64(value) {
  const out = Buffer.alloc(8);
  out.writeBigInt64LE(BigInt(value));
  return out;
}

export function deriveProof(agreement, proofIndex, programId = ESCROW_PROGRAM_ID) {
  return PublicKey.findProgramAddressSync(
    [Buffer.from("proof"), agreement.toBuffer(), u32(proofIndex)],
    programId,
  );
}

export function deriveMilestone(agreement, milestoneIndex, programId = ESCROW_PROGRAM_ID) {
  return PublicKey.findProgramAddressSync(
    [Buffer.from("milestone"), agreement.toBuffer(), u32(milestoneIndex)],
    programId,
  );
}

/**
 * The 16-byte `proof_id` escrow asks ppv_core to mint.
 *
 * Mirrors `core_proof_id` in `programs/ppv_escrow/src/state/proof.rs`: a domain
 * separator, the agreement, and the index, hashed, truncated to 16 bytes. The
 * client chooses nothing, which is what makes the core record's address a pure
 * function of facts already on chain.
 */
export function coreProofId(agreement, proofIndex) {
  return createHash("sha256")
    .update(Buffer.from("ppv:escrow:core-proof:v1"))
    .update(agreement.toBuffer())
    .update(u32(proofIndex))
    .digest()
    .subarray(0, 16);
}

export function deriveCoreProof(submitter, proofId, programId = CORE_PROGRAM_ID) {
  return PublicKey.findProgramAddressSync(
    [Buffer.from("proof"), submitter.toBuffer(), Buffer.from(proofId)],
    programId,
  );
}

/** ppv_core's own `#[event_cpi]` authority, which escrow forwards on the CPI. */
export function coreEventAuthority(programId = CORE_PROGRAM_ID) {
  return PublicKey.findProgramAddressSync([Buffer.from("__event_authority")], programId)[0];
}

/* ----------------------------------------------------------------- enums */

/** Borsh discriminants, in declaration order. */
export const AGREEMENT_TYPE = Object.freeze({
  Escrow: 0,
  Invoice: 1,
  Contract: 2,
  MilestoneContract: 3,
  Bounty: 4,
  ProofOnly: 5,
});

export const AGREEMENT_STATE = Object.freeze([
  "Open",
  "Funded",
  "Completed",
  "Settled",
  "Cancelled",
  "Disputed",
  "Refunded",
  "Approved",
]);

/** What an unanswered review does. A release is never a default. */
export const SETTLEMENT_POLICY = Object.freeze({ Manual: 0, ReleaseAfterReview: 1 });

export const MILESTONE_STATE = Object.freeze(["Pending", "Submitted", "Approved", "Settled", "Expired"]);

/* ------------------------------------------------------------ instructions */

const ro = (pubkey) => ({ pubkey, isSigner: false, isWritable: false });
const rw = (pubkey) => ({ pubkey, isSigner: false, isWritable: true });
const signer = (pubkey, writable = false) => ({ pubkey, isSigner: true, isWritable: writable });

function escrowIx(name, keys, data = Buffer.alloc(0), programId = ESCROW_PROGRAM_ID) {
  return new TransactionInstruction({
    programId,
    keys: [...keys, ...eventCpiAccounts(programId)],
    data: Buffer.concat([instructionDiscriminator(name), data]),
  });
}

/**
 * `Option<Account<'info, T>>` in Anchor 0.30 is signalled by passing the
 * *program's own id* in the account slot. Passing the system program, or
 * omitting the account, is a different thing and fails deserialization.
 *
 * Read-only either way. Anchor decides writability from the IDL, and it forces
 * `isWritable = false` when an optional account is absent — but when it is
 * *present* it uses whatever the struct declared, and `settlement_proof` is
 * declared without `#[account(mut)]` in both `Settle` and `SettleMilestone`.
 * A settlement cites evidence; it does not modify it.
 *
 * Marking it writable anyway would have been accepted by the runtime, which is
 * what makes it worth stating: it would have diverged from the generated
 * client without ever failing, and the divergence is the thing this file exists
 * to avoid.
 *
 * Both settlement instructions carry two of these, and the program requires
 * them both-or-neither (RR13-001): evidence may only be cited together with the
 * `ppv_core::ProofRecord` it stands on, whose status is re-read at the moment
 * custody moves. `deriveCoreProof(submitter, coreProofId(agreement, index))` is
 * the only address the program accepts, so a caller that cites a proof derives
 * the record rather than choosing it.
 */
function optionalAccount(account, programId = ESCROW_PROGRAM_ID) {
  return ro(account ?? programId);
}

/**
 * The optional terms account. Derived unless the caller says `null`, which is
 * right only for an agreement created before deadlines existed: the program
 * refuses a newer one without it.
 */
function optionalTerms(terms, agreement, programId) {
  return terms === null ? ro(programId) : ro(terms ?? deriveTerms(agreement, programId)[0]);
}

export function initializeAgreementInstruction({
  creator,
  mint,
  agreementId,
  counterparty,
  agreementType = "Escrow",
  amount,
  termsHash,
  programId = ESCROW_PROGRAM_ID,
  tokenProgram = TOKEN_PROGRAM_ID,
}) {
  const [agreement] = deriveAgreement(creator, agreementId, programId);
  const [vaultAuthority] = deriveVaultAuthority(agreement, programId);
  const [vault] = deriveVault(agreement, programId);
  const typeIndex = AGREEMENT_TYPE[agreementType];
  if (typeIndex === undefined) throw new Error(`unknown agreement type: ${agreementType}`);
  return escrowIx(
    "initialize_agreement",
    [
      signer(creator, true),
      ro(mint),
      rw(agreement),
      ro(vaultAuthority),
      rw(vault),
      ro(tokenProgram),
      ro(SystemProgram.programId),
      ro(deriveIngressPause(programId)[0]),
    ],
    Buffer.concat([
      u64(agreementId),
      counterparty.toBuffer(),
      Buffer.from([typeIndex]),
      u64(amount),
      Buffer.from(termsHash),
    ]),
    programId,
  );
}

export function fundInstruction({
  buyer,
  agreement,
  mint,
  vault,
  funderTokenAccount,
  terms,
  programId = ESCROW_PROGRAM_ID,
  tokenProgram = TOKEN_PROGRAM_ID,
}) {
  return escrowIx(
    "fund",
    [
      signer(buyer),
      rw(agreement),
      ro(mint),
      rw(vault),
      rw(funderTokenAccount),
      ro(tokenProgram),
      optionalTerms(terms, agreement, programId),
      ro(deriveIngressPause(programId)[0]),
    ],
    Buffer.alloc(0),
    programId,
  );
}

/**
 * The evidence a delivery rests on, marked writable when present because the
 * program records the delivery on it. Both or neither, and neither only for an
 * agreement created before deadlines existed.
 */
function evidenceAccounts(evidence, coreProof, programId) {
  if ((evidence === null) !== (coreProof === null)) {
    throw new Error("evidence and coreProof must be supplied together");
  }
  return [evidence === null ? ro(programId) : rw(evidence), ro(coreProof ?? programId)];
}

/** Read, not written: only an objection made after the review ended needs them. */
function lateObjectionAccounts(evidence, coreProof, programId) {
  return evidenceAccounts(evidence, coreProof, programId).map(({ pubkey }) => ro(pubkey));
}

/** `evidence` and `coreProof` are required arguments: `null` must be written out. */
export function markCompletedInstruction({
  seller,
  agreement,
  terms,
  evidence,
  coreProof,
  programId = ESCROW_PROGRAM_ID,
}) {
  if (evidence === undefined || coreProof === undefined) {
    throw new Error("mark_completed needs evidence and coreProof");
  }
  return escrowIx(
    "mark_completed",
    [
      signer(seller),
      rw(agreement),
      optionalTerms(terms, agreement, programId),
      ...evidenceAccounts(evidence, coreProof, programId),
    ],
    Buffer.alloc(0),
    programId,
  );
}

export function settleInstruction({
  signerKey,
  agreement,
  mint,
  vault,
  vaultAuthority,
  sellerTokenAccount,
  settlementProof = null,
  coreProof = null,
  programId = ESCROW_PROGRAM_ID,
  tokenProgram = TOKEN_PROGRAM_ID,
}) {
  return escrowIx(
    "settle",
    [
      signer(signerKey),
      rw(agreement),
      ro(mint),
      rw(vault),
      ro(vaultAuthority),
      rw(sellerTokenAccount),
      optionalAccount(settlementProof, programId),
      optionalAccount(coreProof, programId),
      ro(tokenProgram),
    ],
    Buffer.alloc(0),
    programId,
  );
}

export function cancelInstruction({ creator, agreement, programId = ESCROW_PROGRAM_ID }) {
  return escrowIx("cancel", [signer(creator), rw(agreement)], Buffer.alloc(0), programId);
}

export function refundInstruction({
  seller,
  agreement,
  mint,
  vault,
  vaultAuthority,
  buyerTokenAccount,
  programId = ESCROW_PROGRAM_ID,
  tokenProgram = TOKEN_PROGRAM_ID,
}) {
  return escrowIx(
    "refund",
    [
      signer(seller),
      rw(agreement),
      ro(mint),
      rw(vault),
      ro(vaultAuthority),
      rw(buyerTokenAccount),
      ro(tokenProgram),
    ],
    Buffer.alloc(0),
    programId,
  );
}

export function openDisputeInstruction({
  party,
  agreement,
  reasonHash,
  terms,
  milestone = null,
  evidence = null,
  coreProof = null,
  programId = ESCROW_PROGRAM_ID,
}) {
  return escrowIx(
    "open_dispute",
    [
      signer(party),
      rw(agreement),
      optionalTerms(terms, agreement, programId),
      optionalAccount(milestone, programId),
      ...lateObjectionAccounts(evidence, coreProof, programId),
    ],
    Buffer.from(reasonHash),
    programId,
  );
}

export function resolveDisputeInstruction({
  signerKey,
  agreement,
  mint,
  vault,
  vaultAuthority,
  destination,
  programId = ESCROW_PROGRAM_ID,
  tokenProgram = TOKEN_PROGRAM_ID,
}) {
  return escrowIx(
    "resolve_dispute",
    [
      signer(signerKey),
      rw(agreement),
      ro(mint),
      rw(vault),
      ro(vaultAuthority),
      rw(destination),
      ro(tokenProgram),
    ],
    Buffer.alloc(0),
    programId,
  );
}

/** Both parties sign the one transaction. The amounts must add up to what is owed. */
export function splitDisputeInstruction({
  buyer,
  seller,
  agreement,
  mint,
  vault,
  vaultAuthority,
  buyerTokenAccount,
  sellerTokenAccount,
  buyerAmount,
  sellerAmount,
  programId = ESCROW_PROGRAM_ID,
  tokenProgram = TOKEN_PROGRAM_ID,
}) {
  return escrowIx(
    "split_dispute",
    [
      signer(buyer),
      signer(seller),
      rw(agreement),
      ro(mint),
      rw(vault),
      ro(vaultAuthority),
      rw(buyerTokenAccount),
      rw(sellerTokenAccount),
      ro(tokenProgram),
    ],
    Buffer.concat([u64(buyerAmount), u64(sellerAmount)]),
    programId,
  );
}

const UPGRADEABLE_LOADER = new PublicKey("BPFLoaderUpgradeab1e11111111111111111111111");

function programData(programId) {
  return PublicKey.findProgramAddressSync([programId.toBuffer()], UPGRADEABLE_LOADER)[0];
}

/** Signed by the program's upgrade authority. Works once. */
export function createPauseInstruction({ upgradeAuthority, payer, authority, programId = ESCROW_PROGRAM_ID }) {
  return escrowIx(
    "create_pause",
    [
      signer(upgradeAuthority),
      signer(payer, true),
      rw(deriveIngressPause(programId)[0]),
      ro(programData(programId)),
      ro(SystemProgram.programId),
    ],
    authority.toBuffer(),
    programId,
  );
}

/** Signed by the program's upgrade authority. */
export function setPauseAuthorityInstruction({ upgradeAuthority, authority, programId = ESCROW_PROGRAM_ID }) {
  return escrowIx(
    "set_pause_authority",
    [signer(upgradeAuthority), rw(deriveIngressPause(programId)[0]), ro(programData(programId))],
    authority.toBuffer(),
    programId,
  );
}

/** Signed by the pause authority. */
export function pauseIngressInstruction({ authority, seconds, programId = ESCROW_PROGRAM_ID }) {
  return escrowIx(
    "pause_ingress",
    [signer(authority), rw(deriveIngressPause(programId)[0])],
    i64(seconds),
    programId,
  );
}

export function selectCounterpartyInstruction({
  creator,
  agreement,
  counterparty,
  terms,
  programId = ESCROW_PROGRAM_ID,
}) {
  return escrowIx(
    "select_counterparty",
    [signer(creator), rw(agreement), optionalTerms(terms, agreement, programId)],
    counterparty.toBuffer(),
    programId,
  );
}

export function createMilestoneInstruction({
  creator,
  agreement,
  milestone,
  amount,
  termsHash,
  deliveryDeadline,
  programId = ESCROW_PROGRAM_ID,
}) {
  return escrowIx(
    "create_milestone",
    [
      signer(creator, true),
      rw(agreement),
      rw(milestone),
      ro(SystemProgram.programId),
      ro(deriveTerms(agreement, programId)[0]),
    ],
    Buffer.concat([u64(amount), Buffer.from(termsHash), i64(deliveryDeadline)]),
    programId,
  );
}

/** `evidence` and `coreProof` are required arguments: `null` must be written out. */
export function submitMilestoneInstruction({
  signerKey,
  agreement,
  milestone,
  terms,
  evidence,
  coreProof,
  programId = ESCROW_PROGRAM_ID,
}) {
  if (evidence === undefined || coreProof === undefined) {
    throw new Error("submit_milestone needs evidence and coreProof");
  }
  return escrowIx(
    "submit_milestone",
    [
      signer(signerKey),
      ro(agreement),
      rw(milestone),
      optionalTerms(terms, agreement, programId),
      ...evidenceAccounts(evidence, coreProof, programId),
    ],
    Buffer.alloc(0),
    programId,
  );
}

/**
 * Names the submission it answers. After the review, always pass `evidence` and
 * `coreProof`: a rejection counts as late unless they show that the seller withdrew.
 */
export function rejectMilestoneInstruction({
  signerKey,
  agreement,
  milestone,
  submission,
  terms,
  evidence = null,
  coreProof = null,
  programId = ESCROW_PROGRAM_ID,
}) {
  return escrowIx(
    "reject_milestone",
    [
      signer(signerKey),
      ro(agreement),
      rw(milestone),
      optionalTerms(terms, agreement, programId),
      ...lateObjectionAccounts(evidence, coreProof, programId),
    ],
    u32(submission),
    programId,
  );
}

export function approveMilestoneInstruction({
  signerKey,
  agreement,
  milestone,
  submission,
  amount,
  recipient,
  termsHash,
  settlementProof = null,
  coreProof = null,
  programId = ESCROW_PROGRAM_ID,
}) {
  return escrowIx(
    "approve_milestone",
    [
      signer(signerKey),
      ro(agreement),
      rw(milestone),
      optionalAccount(settlementProof, programId),
      optionalAccount(coreProof, programId),
    ],
    Buffer.concat([u32(submission), u64(amount), recipient.toBuffer(), Buffer.from(termsHash)]),
    programId,
  );
}

export function approveSettlementInstruction({
  buyer,
  agreement,
  amount,
  recipient,
  termsHash,
  settlementProof = null,
  coreProof = null,
  programId = ESCROW_PROGRAM_ID,
}) {
  return escrowIx(
    "approve_settlement",
    [
      signer(buyer),
      rw(agreement),
      optionalAccount(settlementProof, programId),
      optionalAccount(coreProof, programId),
    ],
    Buffer.concat([u64(amount), recipient.toBuffer(), Buffer.from(termsHash)]),
    programId,
  );
}

function policyByte(policy) {
  const index = SETTLEMENT_POLICY[policy];
  if (index === undefined) throw new Error(`unknown settlement policy: ${policy}`);
  return Buffer.from([index]);
}

/** Zero for every agreement that is not a milestone contract. */
export const NO_REDELIVERY = Object.freeze({ seconds: 0, count: 0 });

function redeliveryBytes({ seconds, count }) {
  if (!Number.isInteger(count) || count < 0 || count > 255) throw new Error("redelivery.count is not a u8");
  return Buffer.concat([i64(seconds), Buffer.from([count])]);
}

export function proposeTermsInstruction({
  buyer,
  agreement,
  deliveryDeadline,
  graceSeconds = 0,
  reviewSeconds = 0,
  settlementPolicy = "Manual",
  redelivery = NO_REDELIVERY,
  programId = ESCROW_PROGRAM_ID,
}) {
  return escrowIx(
    "propose_terms",
    [
      signer(buyer, true),
      ro(agreement),
      rw(deriveTerms(agreement, programId)[0]),
      ro(SystemProgram.programId),
    ],
    Buffer.concat([
      i64(deliveryDeadline),
      i64(graceSeconds),
      i64(reviewSeconds),
      policyByte(settlementPolicy),
      redeliveryBytes(redelivery),
    ]),
    programId,
  );
}

function updateTermsIx(name, signerKey, agreement, data, programId) {
  return escrowIx(
    name,
    [signer(signerKey), ro(agreement), rw(deriveTerms(agreement, programId)[0])],
    data,
    programId,
  );
}

/** `milestoneCount` is the number of tranches the seller read, 0 for the other types. */
export function acceptTermsInstruction({
  signerKey,
  agreement,
  deliveryDeadline,
  graceSeconds = 0,
  reviewSeconds = 0,
  settlementPolicy = "Manual",
  redelivery = NO_REDELIVERY,
  amount,
  termsHash,
  milestoneCount = 0,
  programId = ESCROW_PROGRAM_ID,
}) {
  const data = Buffer.concat([
    i64(deliveryDeadline),
    i64(graceSeconds),
    i64(reviewSeconds),
    policyByte(settlementPolicy),
    redeliveryBytes(redelivery),
    u64(amount),
    Buffer.from(termsHash),
    u32(milestoneCount),
  ]);
  return updateTermsIx("accept_terms", signerKey, agreement, data, programId);
}

export function proposeExtensionInstruction({ signerKey, agreement, graceSeconds, programId = ESCROW_PROGRAM_ID }) {
  return updateTermsIx("propose_extension", signerKey, agreement, i64(graceSeconds), programId);
}

export function acceptExtensionInstruction({
  signerKey,
  agreement,
  expectedVersion,
  graceSeconds,
  programId = ESCROW_PROGRAM_ID,
}) {
  const data = Buffer.concat([u32(expectedVersion), i64(graceSeconds)]);
  return updateTermsIx("accept_extension", signerKey, agreement, data, programId);
}

/**
 * Permissionless: the recipient and the amount are fixed by the program. Unless
 * the caller is the buyer, `buyerTokenAccount` must be the buyer's associated
 * token account.
 */
export function expireAgreementInstruction({
  caller,
  agreement,
  mint,
  vault,
  vaultAuthority,
  buyerTokenAccount,
  programId = ESCROW_PROGRAM_ID,
  tokenProgram = TOKEN_PROGRAM_ID,
}) {
  return escrowIx(
    "expire_agreement",
    [
      signer(caller),
      rw(agreement),
      ro(deriveTerms(agreement, programId)[0]),
      ro(mint),
      rw(vault),
      ro(vaultAuthority),
      rw(buyerTokenAccount),
      ro(tokenProgram),
    ],
    Buffer.alloc(0),
    programId,
  );
}

export function expireMilestoneInstruction({
  caller,
  agreement,
  milestone,
  mint,
  vault,
  vaultAuthority,
  buyerTokenAccount,
  programId = ESCROW_PROGRAM_ID,
  tokenProgram = TOKEN_PROGRAM_ID,
}) {
  return escrowIx(
    "expire_milestone",
    [
      signer(caller),
      rw(agreement),
      ro(deriveTerms(agreement, programId)[0]),
      rw(milestone),
      ro(mint),
      rw(vault),
      ro(vaultAuthority),
      rw(buyerTokenAccount),
      ro(tokenProgram),
    ],
    Buffer.alloc(0),
    programId,
  );
}

/**
 * Pays the seller after a review both parties agreed to and the buyer left
 * unanswered. Permissionless; unless the caller is the seller,
 * `sellerTokenAccount` must be the seller's associated token account.
 */
export function releaseAgreementInstruction(input) {
  return releaseIx("release_agreement", input, []);
}

export function releaseMilestoneInstruction(input) {
  return releaseIx("release_milestone", input, [rw(input.milestone)]);
}

function releaseIx(
  name,
  {
    caller,
    agreement,
    evidence,
    coreProof,
    mint,
    vault,
    vaultAuthority,
    sellerTokenAccount,
    programId = ESCROW_PROGRAM_ID,
    tokenProgram = TOKEN_PROGRAM_ID,
  },
  tranche,
) {
  return escrowIx(
    name,
    [
      signer(caller),
      rw(agreement),
      ro(deriveTerms(agreement, programId)[0]),
      ...tranche,
      ro(evidence),
      ro(coreProof),
      ro(mint),
      rw(vault),
      ro(vaultAuthority),
      rw(sellerTokenAccount),
      ro(tokenProgram),
    ],
    Buffer.alloc(0),
    programId,
  );
}

export function settleMilestoneInstruction({
  signerKey,
  agreement,
  milestone,
  mint,
  vault,
  vaultAuthority,
  sellerTokenAccount,
  settlementProof = null,
  coreProof = null,
  programId = ESCROW_PROGRAM_ID,
  tokenProgram = TOKEN_PROGRAM_ID,
}) {
  return escrowIx(
    "settle_milestone",
    [
      signer(signerKey),
      rw(agreement),
      rw(milestone),
      ro(mint),
      rw(vault),
      ro(vaultAuthority),
      rw(sellerTokenAccount),
      optionalAccount(settlementProof, programId),
      optionalAccount(coreProof, programId),
      ro(tokenProgram),
    ],
    Buffer.alloc(0),
    programId,
  );
}

export function submitProofInstruction({
  submitter,
  agreement,
  proofIndex,
  contentHash,
  metadataHash,
  programId = ESCROW_PROGRAM_ID,
  coreProgramId = CORE_PROGRAM_ID,
}) {
  const [proof] = deriveProof(agreement, proofIndex, programId);
  const [coreProof] = deriveCoreProof(
    submitter,
    coreProofId(agreement, proofIndex),
    coreProgramId,
  );
  return escrowIx(
    "submit_proof",
    [
      signer(submitter, true),
      rw(agreement),
      rw(proof),
      rw(coreProof),
      ro(coreEventAuthority(coreProgramId)),
      ro(coreProgramId),
      ro(SystemProgram.programId),
    ],
    Buffer.concat([Buffer.from(contentHash), Buffer.from(metadataHash)]),
    programId,
  );
}

/** approve_proof and reject_proof share one accounts struct, so one builder. */
export function decideProofInstruction({
  name,
  decider,
  agreement,
  proof,
  programId = ESCROW_PROGRAM_ID,
}) {
  if (!["approve_proof", "reject_proof"].includes(name)) {
    throw new Error(`not a proof decision instruction: ${name}`);
  }
  return escrowIx(name, [signer(decider), ro(agreement), rw(proof)], Buffer.alloc(0), programId);
}
