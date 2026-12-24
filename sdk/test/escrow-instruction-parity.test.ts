/**
 * The SDK and the release scripts build the same escrow instructions twice.
 * They must agree byte for byte, account for account.
 */
import assert from "node:assert/strict";
import test from "node:test";

import { Keypair, PublicKey } from "@solana/web3.js";

import * as sdk from "../src/index.js";

const scripts: any = await import(new URL("../../scripts/lib/escrow-instructions.mjs", import.meta.url).href);

const PROGRAM = new PublicKey("7U1bCHQcr8Jg6J8G69JGaAWCRtsrZB1RYx4zo1sNEVF4");
const key = () => Keypair.generate().publicKey;
const agreement = key();
const milestone = key();
const mint = key();
const vault = key();
const vaultAuthority = key();
const tokens = key();
const actor = key();
const other = key();
const proof = key();
const coreProof = key();
const hash = new Uint8Array(32).fill(3);
const programId = PROGRAM.toBase58();
const b = (value: PublicKey) => value.toBase58();

const custody = { agreement, mint, vault, vaultAuthority };
const custodyB = { agreement: b(agreement), mint: b(mint), vault: b(vault), vaultAuthority: b(vaultAuthority) };
const citation = { settlementProof: proof, coreProof };
const citationB = { settlementProof: b(proof), coreProof: b(coreProof) };

const cases: ReadonlyArray<readonly [string, () => any, () => sdk.InstructionSpec]> = [
  ["fund", () => scripts.fundInstruction({ buyer: actor, ...custody, funderTokenAccount: tokens }),
    () => sdk.buildFundEscrowInstruction({ programId, cluster: "localnet", buyer: b(actor), ...custodyB, funderTokenAccount: b(tokens) })],
  ["fund without terms", () => scripts.fundInstruction({ buyer: actor, ...custody, funderTokenAccount: tokens, terms: null }),
    () => sdk.buildFundEscrowInstruction({ programId, cluster: "localnet", buyer: b(actor), ...custodyB, funderTokenAccount: b(tokens), terms: null })],
  ["mark_completed", () => scripts.markCompletedInstruction({ seller: actor, agreement, evidence: proof, coreProof }),
    () => sdk.buildMarkCompletedEscrowInstruction({ programId, seller: b(actor), agreement: b(agreement), evidence: b(proof), coreProof: b(coreProof) })],
  ["mark_completed on an agreement without terms", () => scripts.markCompletedInstruction({ seller: actor, agreement, terms: null, evidence: null, coreProof: null }),
    () => sdk.buildMarkCompletedEscrowInstruction({ programId, seller: b(actor), agreement: b(agreement), terms: null, evidence: null, coreProof: null })],
  ["open_dispute", () => scripts.openDisputeInstruction({ party: actor, agreement, reasonHash: hash }),
    () => sdk.buildOpenDisputeEscrowInstruction({ programId, party: b(actor), agreement: b(agreement), reasonHash: hash })],
  ["open_dispute on a tranche", () => scripts.openDisputeInstruction({ party: actor, agreement, reasonHash: hash, milestone }),
    () => sdk.buildOpenDisputeEscrowInstruction({ programId, party: b(actor), agreement: b(agreement), reasonHash: hash, milestone: b(milestone) })],
  ["open_dispute after the review", () => scripts.openDisputeInstruction({ party: actor, agreement, reasonHash: hash, milestone, evidence: proof, coreProof }),
    () => sdk.buildOpenDisputeEscrowInstruction({ programId, party: b(actor), agreement: b(agreement), reasonHash: hash, milestone: b(milestone), evidence: b(proof), coreProof: b(coreProof) })],
  ["reject_milestone after the review", () => scripts.rejectMilestoneInstruction({ signerKey: actor, agreement, milestone, submission: 2, evidence: proof, coreProof }),
    () => sdk.buildRejectMilestoneEscrowInstruction({ programId, signer: b(actor), agreement: b(agreement), milestone: b(milestone), submission: 2, evidence: b(proof), coreProof: b(coreProof) })],
  ["accept_terms on a schedule", () => scripts.acceptTermsInstruction({ signerKey: actor, agreement, deliveryDeadline: 100n, amount: 5n, termsHash: hash, milestoneCount: 3 }),
    () => sdk.buildAcceptTermsEscrowInstruction({ programId, signer: b(actor), agreement: b(agreement), deliveryDeadline: 100n, amountBaseUnits: 5n, termsHash: hash, milestoneCount: 3 })],
  ["initialize_agreement", () => scripts.initializeAgreementInstruction({ creator: actor, mint, agreementId: 7n, counterparty: other, agreementType: "MilestoneContract", amount: 5n, termsHash: hash }),
    () => sdk.buildInitializeEscrowInstruction({ programId, cluster: "localnet", creator: b(actor), mint: b(mint), agreementId: 7n, counterparty: b(other), agreementType: "MilestoneContract", amountBaseUnits: 5n, termsHash: hash })],
  ["split_dispute", () => scripts.splitDisputeInstruction({ buyer: actor, seller: other, ...custody, buyerTokenAccount: tokens, sellerTokenAccount: proof, buyerAmount: 4n, sellerAmount: 6n }),
    () => sdk.buildSplitDisputeEscrowInstruction({ programId, buyer: b(actor), seller: b(other), ...custodyB, buyerTokenAccount: b(tokens), sellerTokenAccount: b(proof), buyerAmountBaseUnits: 4n, sellerAmountBaseUnits: 6n })],
  ["select_counterparty", () => scripts.selectCounterpartyInstruction({ creator: actor, agreement, counterparty: other }),
    () => sdk.buildSelectCounterpartyEscrowInstruction({ programId, creator: b(actor), agreement: b(agreement), counterparty: b(other) })],
  ["create_milestone", () => scripts.createMilestoneInstruction({ creator: actor, agreement, milestone: scripts.deriveMilestone(agreement, 1)[0], amount: 5n, termsHash: hash, deliveryDeadline: 9n }),
    () => sdk.buildCreateMilestoneEscrowInstruction({ programId, creator: b(actor), agreement: b(agreement), milestoneIndex: 1, amountBaseUnits: 5n, termsHash: hash, deliveryDeadline: 9n })],
  ["submit_milestone", () => scripts.submitMilestoneInstruction({ signerKey: actor, agreement, milestone, evidence: proof, coreProof }),
    () => sdk.buildSubmitMilestoneEscrowInstruction({ programId, signer: b(actor), agreement: b(agreement), milestone: b(milestone), evidence: b(proof), coreProof: b(coreProof) })],
  ["reject_milestone", () => scripts.rejectMilestoneInstruction({ signerKey: actor, agreement, milestone, submission: 2 }),
    () => sdk.buildRejectMilestoneEscrowInstruction({ programId, signer: b(actor), agreement: b(agreement), milestone: b(milestone), submission: 2 })],
  ["approve_milestone", () => scripts.approveMilestoneInstruction({ signerKey: actor, agreement, milestone, submission: 2, amount: 5n, recipient: other, termsHash: hash, ...citation }),
    () => sdk.buildApproveMilestoneEscrowInstruction({ programId, signer: b(actor), agreement: b(agreement), milestone: b(milestone), submission: 2, amountBaseUnits: 5n, recipient: b(other), termsHash: hash, ...citationB })],
  ["approve_settlement", () => scripts.approveSettlementInstruction({ buyer: actor, agreement, amount: 5n, recipient: other, termsHash: hash }),
    () => sdk.buildApproveSettlementEscrowInstruction({ programId, buyer: b(actor), agreement: b(agreement), amountBaseUnits: 5n, recipient: b(other), termsHash: hash })],
  ["propose_terms", () => scripts.proposeTermsInstruction({ buyer: actor, agreement, deliveryDeadline: 100n, graceSeconds: 5n, reviewSeconds: 259_200n, settlementPolicy: "ReleaseAfterReview", redelivery: { seconds: 604_800, count: 2 } }),
    () => sdk.buildProposeTermsEscrowInstruction({ programId, buyer: b(actor), agreement: b(agreement), deliveryDeadline: 100n, graceSeconds: 5n, reviewSeconds: 259_200n, settlementPolicy: "ReleaseAfterReview", redelivery: { seconds: 604_800, count: 2 } })],
  ["accept_terms", () => scripts.acceptTermsInstruction({ signerKey: actor, agreement, deliveryDeadline: 100n, amount: 5n, termsHash: hash }),
    () => sdk.buildAcceptTermsEscrowInstruction({ programId, signer: b(actor), agreement: b(agreement), deliveryDeadline: 100n, amountBaseUnits: 5n, termsHash: hash })],
  ["propose_extension", () => scripts.proposeExtensionInstruction({ signerKey: actor, agreement, graceSeconds: 8n }),
    () => sdk.buildProposeExtensionEscrowInstruction({ programId, signer: b(actor), agreement: b(agreement), graceSeconds: 8n })],
  ["accept_extension", () => scripts.acceptExtensionInstruction({ signerKey: actor, agreement, expectedVersion: 1, graceSeconds: 8n }),
    () => sdk.buildAcceptExtensionEscrowInstruction({ programId, signer: b(actor), agreement: b(agreement), expectedVersion: 1, graceSeconds: 8n })],
  ["accept_terms with a release", () => scripts.acceptTermsInstruction({ signerKey: actor, agreement, deliveryDeadline: 100n, reviewSeconds: 7n, settlementPolicy: "ReleaseAfterReview", redelivery: { seconds: 604_800, count: 2 }, amount: 5n, termsHash: hash }),
    () => sdk.buildAcceptTermsEscrowInstruction({ programId, signer: b(actor), agreement: b(agreement), deliveryDeadline: 100n, reviewSeconds: 7n, settlementPolicy: "ReleaseAfterReview", redelivery: { seconds: 604_800, count: 2 }, amountBaseUnits: 5n, termsHash: hash })],
  ["release_agreement", () => scripts.releaseAgreementInstruction({ caller: actor, ...custody, evidence: proof, coreProof, sellerTokenAccount: tokens }),
    () => sdk.buildReleaseAgreementEscrowInstruction({ programId, caller: b(actor), ...custodyB, evidence: b(proof), coreProof: b(coreProof), sellerTokenAccount: b(tokens) })],
  ["release_milestone", () => scripts.releaseMilestoneInstruction({ caller: actor, ...custody, milestone, evidence: proof, coreProof, sellerTokenAccount: tokens }),
    () => sdk.buildReleaseMilestoneEscrowInstruction({ programId, caller: b(actor), ...custodyB, milestone: b(milestone), evidence: b(proof), coreProof: b(coreProof), sellerTokenAccount: b(tokens) })],
  ["expire_agreement", () => scripts.expireAgreementInstruction({ caller: actor, ...custody, buyerTokenAccount: tokens }),
    () => sdk.buildExpireAgreementEscrowInstruction({ programId, caller: b(actor), ...custodyB, buyerTokenAccount: b(tokens) })],
  ["expire_milestone", () => scripts.expireMilestoneInstruction({ caller: actor, ...custody, milestone, buyerTokenAccount: tokens }),
    () => sdk.buildExpireMilestoneEscrowInstruction({ programId, caller: b(actor), ...custodyB, milestone: b(milestone), buyerTokenAccount: b(tokens) })],
];

for (const [name, expected, actual] of cases) {
  test(`${name}: SDK and script builders agree`, () => {
    const want = expected();
    const got = actual();
    assert.equal(Buffer.from(got.data).toString("hex"), Buffer.from(want.data).toString("hex"));
    assert.deepEqual(
      got.accounts.map((account) => [account.address, account.isSigner, account.isWritable]),
      want.keys.map((account: any) => [account.pubkey.toBase58(), account.isSigner, account.isWritable]),
    );
  });
}
