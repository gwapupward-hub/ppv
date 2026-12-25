import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  ESCROW_AGREEMENT_ACCOUNT_DISCRIMINATOR,
  ESCROW_AGREEMENT_ACCOUNT_SIZE,
  PROOF_ACCOUNT_DISCRIMINATOR,
  PROOF_ACCOUNT_SIZE,
  AGREEMENT_TERMS_ACCOUNT_DISCRIMINATOR,
  AGREEMENT_TERMS_ACCOUNT_SIZE,
  SETTLEMENT_POLICIES,
  WHOLE_AGREEMENT,
  decodeAgreementTermsAccount,
  decodeEscrowAgreementAccount,
  decodeBase58,
  decodeProofAccount,
  type EscrowAgreementAccount,
  type ProofAccount,
} from "../src/index.js";
import { addressFromByte, hexFromByte } from "./helpers/escrow-events.js";

const pubkey = (value: string) => Buffer.from(decodeBase58(value));
const u32 = (value: number) => {
  const out = Buffer.alloc(4);
  out.writeUInt32LE(value);
  return out;
};
const u64 = (value: bigint) => {
  const out = Buffer.alloc(8);
  out.writeBigUInt64LE(value);
  return out;
};
const i64 = (value: number) => {
  const out = Buffer.alloc(8);
  out.writeBigInt64LE(BigInt(value));
  return out;
};

/** Mirrors `Agreement` in programs/ppv_escrow/src/state/agreement.rs. */
function encodeAgreementAccount(account: EscrowAgreementAccount): Uint8Array {
  return Uint8Array.from(
    Buffer.concat([
      Buffer.from(ESCROW_AGREEMENT_ACCOUNT_DISCRIMINATOR),
      Buffer.from([account.schemaVersion, account.bump, account.vaultAuthorityBump, account.vaultBump]),
      pubkey(account.creator),
      pubkey(account.counterparty),
      u64(account.agreementId),
      Buffer.from([0]), // AgreementType::Escrow
      pubkey(account.mint),
      pubkey(account.vault),
      u64(account.amount),
      Buffer.from(account.termsHash, "hex"),
      Buffer.from([3]), // AgreementState::Settled
      i64(account.createdAt),
      i64(account.fundedAt),
      i64(account.completedAt),
      i64(account.settledAt),
      (() => {
        const out = Buffer.alloc(4);
        out.writeUInt32LE(account.proofCount);
        return out;
      })(),
      pubkey(account.settlementProof),
      pubkey(account.disputeOpenedBy),
      i64(account.stateChangedAt),
      u32(account.milestoneCount),
      u32(account.milestonesSettled),
      u64(account.milestoneTotal),
      u64(account.settledTotal),
      pubkey(account.approvedEvidence),
      u64(account.expiredTotal),
    ]),
  );
}

const FIXTURE: EscrowAgreementAccount = {
  schemaVersion: 1,
  bump: 254,
  vaultAuthorityBump: 253,
  vaultBump: 252,
  creator: addressFromByte(1),
  counterparty: addressFromByte(2),
  agreementId: 42n,
  agreementType: "Escrow",
  mint: addressFromByte(3),
  vault: addressFromByte(4),
  amount: 100_000_000n,
  termsHash: hexFromByte(7, 32),
  state: "Settled",
  createdAt: 1_700_000_000,
  fundedAt: 1_700_000_100,
  completedAt: 1_700_000_200,
  settledAt: 1_700_000_300,
  proofCount: 2,
  settlementProof: addressFromByte(8),
  disputeOpenedBy: addressFromByte(0),
  stateChangedAt: 0,
  milestoneCount: 0,
  milestonesSettled: 0,
  milestoneTotal: 0n,
  settledTotal: 100_000_000n,
  approvedEvidence: addressFromByte(8),
  expiredTotal: 0n,
};

test("the account discriminator is the anchor derivation", () => {
  assert.deepEqual(
    Buffer.from(ESCROW_AGREEMENT_ACCOUNT_DISCRIMINATOR),
    createHash("sha256").update("account:EscrowAgreement").digest().subarray(0, 8),
  );

  // Not `account:Agreement` — that prefix belongs to ppv_commerce, which held
  // the name first and holds a permanent identity.
  assert.notDeepEqual(
    Buffer.from(ESCROW_AGREEMENT_ACCOUNT_DISCRIMINATOR),
    createHash("sha256").update("account:Agreement").digest().subarray(0, 8),
  );
});

test("an agreement account round-trips at the size the program allocates", () => {
  const encoded = encodeAgreementAccount(FIXTURE);
  // 8 + Agreement::INIT_SPACE, pinned at 278 in the Rust unit tests.
  assert.equal(encoded.length, ESCROW_AGREEMENT_ACCOUNT_SIZE);
  assert.equal(ESCROW_AGREEMENT_ACCOUNT_SIZE, 8 + 354);
  assert.deepEqual(decodeEscrowAgreementAccount(encoded), FIXTURE);
});

test("another program's account is refused rather than reinterpreted", () => {
  const foreign = encodeAgreementAccount(FIXTURE);
  foreign.set(createHash("sha256").update("account:Proof").digest().subarray(0, 8), 0);
  assert.throws(
    () => decodeEscrowAgreementAccount(foreign),
    /not a ppv_escrow EscrowAgreement account/,
  );

  // And a ppv_commerce agreement, which used to reach the body of this decoder
  // because the two names produced the same eight bytes.
  const commerce = encodeAgreementAccount(FIXTURE);
  commerce.set(createHash("sha256").update("account:Agreement").digest().subarray(0, 8), 0);
  assert.throws(
    () => decodeEscrowAgreementAccount(commerce),
    /not a ppv_escrow EscrowAgreement account/,
  );
});

test("a truncated or over-long account is refused", () => {
  const encoded = encodeAgreementAccount(FIXTURE);
  assert.throws(() => decodeEscrowAgreementAccount(encoded.subarray(0, encoded.length - 1)), /truncated/);
  assert.throws(() => decodeEscrowAgreementAccount(Uint8Array.from([...encoded, 0])), /trailing bytes/);
});

function encodeProofAccount(account: ProofAccount): Uint8Array {
  return Uint8Array.from(
    Buffer.concat([
      Buffer.from(PROOF_ACCOUNT_DISCRIMINATOR),
      Buffer.from([account.schemaVersion, account.bump]),
      pubkey(account.agreement),
      pubkey(account.coreProof),
      pubkey(account.submitter),
      u32(account.proofIndex),
      Buffer.from([0]), // ProofStatus::Submitted
      i64(account.createdAt),
      i64(account.decidedAt),
      pubkey(account.decidedBy),
      u32(account.deliveredMilestone),
      u32(account.deliveredSubmission),
      Buffer.alloc(24),
    ]),
  );
}

const PROOF_FIXTURE_ACCOUNT: ProofAccount = {
  schemaVersion: 1,
  bump: 250,
  agreement: addressFromByte(5),
  coreProof: addressFromByte(9),
  submitter: addressFromByte(2),
  proofIndex: 0,
  status: "Submitted",
  createdAt: 1_700_000_150,
  decidedAt: 0,
  decidedBy: addressFromByte(0),
  deliveredMilestone: WHOLE_AGREEMENT,
  deliveredSubmission: 1,
};

test("a proof account round-trips at the size the program allocates", () => {
  const encoded = encodeProofAccount(PROOF_FIXTURE_ACCOUNT);
  // 8 + Proof::INIT_SPACE, pinned at 183 in the Rust unit tests. It was 215
  // while this account kept its own copy of the content and metadata hashes;
  // those moved to the ppv_core record the account now points at.
  assert.equal(encoded.length, PROOF_ACCOUNT_SIZE);
  assert.equal(PROOF_ACCOUNT_SIZE, 8 + 183);
  assert.deepEqual(decodeProofAccount(encoded), PROOF_FIXTURE_ACCOUNT);
});

test("terms written before a release policy existed decode as Manual", () => {
  const encode = (policy: number, redelivery = { seconds: 0, count: 0 }) =>
    Uint8Array.from(
      Buffer.concat([
        Buffer.from(AGREEMENT_TERMS_ACCOUNT_DISCRIMINATOR),
        Buffer.from([1, 254]),
        pubkey(addressFromByte(5)),
        u32(1),
        u32(1),
        ...[1_800_000_000, 60, 259_200, 0, 1_700_000_000].map(i64),
        Buffer.from([policy]), // the first byte that used to be reserved
        i64(redelivery.seconds), // and the next nine
        Buffer.from([redelivery.count]),
        Buffer.alloc(22),
      ]),
    );
  assert.equal(encode(0).length, AGREEMENT_TERMS_ACCOUNT_SIZE);
  SETTLEMENT_POLICIES.forEach((policy, index) => {
    assert.equal(decodeAgreementTermsAccount(encode(index)).settlementPolicy, policy);
  });
  assert.throws(() => decodeAgreementTermsAccount(encode(2)), /unknown settlement policy/);
  assert.deepEqual(decodeAgreementTermsAccount(encode(0)).redelivery, { seconds: 0, count: 0 });
  const limit = { seconds: 604_800, count: 2 };
  assert.deepEqual(decodeAgreementTermsAccount(encode(1, limit)).redelivery, limit);
});

test("an undecided proof reports no decision rather than a stale one", () => {
  const decoded = decodeProofAccount(encodeProofAccount(PROOF_FIXTURE_ACCOUNT));
  assert.equal(decoded.status, "Submitted");
  assert.equal(decoded.decidedAt, 0);
  assert.equal(decoded.decidedBy, addressFromByte(0), "the default address means nobody");
});

test("an agreement account is not decoded as a proof", () => {
  assert.throws(
    () => decodeProofAccount(encodeAgreementAccount(FIXTURE)),
    /not a ppv_escrow Proof account/,
  );
});

/**
 * Why the strict trailing-bytes check is correct *here* and was a bug in
 * `ppv_commerce`.
 *
 * Borsh encodes `Option::None` as one tag byte, while Anchor's `INIT_SPACE`
 * reserves room for the tag *and* the payload. An account with an `Option`
 * field is therefore shorter on the wire than the space it occupies, and its
 * tail is never written — so a decoder requiring nothing to remain rejects
 * every account that is not fully populated. That is exactly what made every
 * pending Commerce agreement undecodable until Sprint 2 fixed it.
 *
 * No `ppv_escrow` account has an `Option` field. Every one of them is fixed
 * width, borsh fills the allocation exactly, and `remaining !== 0` is the right
 * check. This test pins the premise rather than the conclusion: add an `Option`
 * to an escrow account and it fails here, before the decoder starts refusing
 * real accounts on chain.
 */
test("no ppv_escrow account has an Option field, which is what makes the strict decoder correct", () => {
  const root = fileURLToPath(new URL("../../programs/ppv_escrow/src/state/", import.meta.url));
  const accounts = ["agreement.rs", "milestone.rs", "proof.rs", "terms.rs"];

  for (const file of accounts) {
    const source = readFileSync(join(root, file), "utf8");
    // The `#[account]` struct only — helper types and test fixtures below it
    // are free to use anything.
    const struct = source.match(/#\[account\]\s*#\[derive\(InitSpace\)\]\s*pub struct \w+ \{([\s\S]*?)\n\}/);
    assert.ok(struct, `${file} declares no #[account] struct`);
    const fields = struct[1] ?? "";
    assert.ok(
      !/\bOption</.test(fields),
      `${file} has an Option field: the SDK's strict trailing-bytes check will ` +
        `reject every account whose Option is None, exactly as it did for ppv_commerce`,
    );
  }

  // And the decoders really are strict, so the premise above is load-bearing.
  const decoder = readFileSync(
    fileURLToPath(new URL("../src/escrow/accounts.ts", import.meta.url)),
    "utf8",
  );
  assert.match(decoder, /reader\.remaining !== 0/);
});
