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
    () => sdk.buildFundEscrowInstruction({ programId, buyer: b(actor), ...custodyB, funderTokenAccount: b(tokens) })],
  ["fund without terms", () => scripts.fundInstruction({ buyer: actor, ...custody, funderTokenAccount: tokens, terms: null }),
    () => sdk.buildFundEscrowInstruction({ programId, buyer: b(actor), ...custodyB, funderTokenAccount: b(tokens), terms: null })],
  ["mark_completed", () => scripts.markCompletedInstruction({ seller: actor, agreement }),
    () => sdk.buildMarkCompletedEscrowInstruction({ programId, seller: b(actor), agreement: b(agreement) })],
  ["open_dispute", () => scripts.openDisputeInstruction({ party: actor, agreement, reasonHash: hash }),
    () => sdk.buildOpenDisputeEscrowInstruction({ programId, party: b(actor), agreement: b(agreement), reasonHash: hash })],
  ["select_counterparty", () => scripts.selectCounterpartyInstruction({ creator: actor, agreement, counterparty: other }),
    () => sdk.buildSelectCounterpartyEscrowInstruction({ programId, creator: b(actor), agreement: b(agreement), counterparty: b(other) })],
  ["create_milestone", () => scripts.createMilestoneInstruction({ creator: actor, agreement, milestone: scripts.deriveMilestone(agreement, 1)[0], amount: 5n, termsHash: hash, deliveryDeadline: 9n }),
    () => sdk.buildCreateMilestoneEscrowInstruction({ programId, creator: b(actor), agreement: b(agreement), milestoneIndex: 1, amountBaseUnits: 5n, termsHash: hash, deliveryDeadline: 9n })],
  ["submit_milestone", () => scripts.updateMilestoneInstruction({ name: "submit_milestone", signerKey: actor, agreement, milestone }),
    () => sdk.buildUpdateMilestoneEscrowInstruction({ programId, action: "submit_milestone", signer: b(actor), agreement: b(agreement), milestone: b(milestone) })],
  ["reject_milestone", () => scripts.updateMilestoneInstruction({ name: "reject_milestone", signerKey: actor, agreement, milestone, submission: 2 }),
    () => sdk.buildUpdateMilestoneEscrowInstruction({ programId, action: "reject_milestone", signer: b(actor), agreement: b(agreement), milestone: b(milestone), submission: 2 })],
  ["approve_milestone", () => scripts.approveMilestoneInstruction({ signerKey: actor, agreement, milestone, submission: 2, amount: 5n, recipient: other, termsHash: hash, ...citation }),
    () => sdk.buildApproveMilestoneEscrowInstruction({ programId, signer: b(actor), agreement: b(agreement), milestone: b(milestone), submission: 2, amountBaseUnits: 5n, recipient: b(other), termsHash: hash, ...citationB })],
  ["approve_settlement", () => scripts.approveSettlementInstruction({ buyer: actor, agreement, amount: 5n, recipient: other, termsHash: hash }),
    () => sdk.buildApproveSettlementEscrowInstruction({ programId, buyer: b(actor), agreement: b(agreement), amountBaseUnits: 5n, recipient: b(other), termsHash: hash })],
  ["propose_terms", () => scripts.proposeTermsInstruction({ buyer: actor, agreement, deliveryDeadline: 100n, graceSeconds: 5n, reviewSeconds: 7n }),
    () => sdk.buildProposeTermsEscrowInstruction({ programId, buyer: b(actor), agreement: b(agreement), deliveryDeadline: 100n, graceSeconds: 5n, reviewSeconds: 7n })],
  ["accept_terms", () => scripts.acceptTermsInstruction({ signerKey: actor, agreement, deliveryDeadline: 100n, amount: 5n, termsHash: hash }),
    () => sdk.buildAcceptTermsEscrowInstruction({ programId, signer: b(actor), agreement: b(agreement), deliveryDeadline: 100n, amountBaseUnits: 5n, termsHash: hash })],
  ["propose_extension", () => scripts.proposeExtensionInstruction({ signerKey: actor, agreement, graceSeconds: 8n }),
    () => sdk.buildProposeExtensionEscrowInstruction({ programId, signer: b(actor), agreement: b(agreement), graceSeconds: 8n })],
  ["accept_extension", () => scripts.acceptExtensionInstruction({ signerKey: actor, agreement, expectedVersion: 1, graceSeconds: 8n }),
    () => sdk.buildAcceptExtensionEscrowInstruction({ programId, signer: b(actor), agreement: b(agreement), expectedVersion: 1, graceSeconds: 8n })],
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
