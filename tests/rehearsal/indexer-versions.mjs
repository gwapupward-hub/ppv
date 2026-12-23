/**
 * One agreement whose history a real validator holds in three transaction
 * formats: legacy, version 0 through a lookup table, and version 1.
 *
 * Shows both halves of the compatibility claim. A client that says it reads
 * version 0 is refused the version 1 transactions, and the indexer replays all
 * of them.
 *
 *   npm run build && node tests/rehearsal/indexer-versions.mjs [http://127.0.0.1:8899]
 */
import assert from "node:assert/strict";

import {
  AccountRole,
  address,
  appendTransactionMessageInstructions,
  createKeyPairSignerFromBytes,
  createTransactionMessage,
  getBase64EncodedWireTransaction,
  setTransactionMessageComputeUnitLimit,
  setTransactionMessageFeePayerSigner,
  setTransactionMessageLifetimeUsingBlockhash,
  setTransactionMessageLoadedAccountsDataSizeLimit,
  signTransactionMessageWithSigners,
} from "@solana/kit";
import { createMint } from "@solana/spl-token";
import {
  AddressLookupTableProgram,
  Connection,
  Keypair,
  Transaction,
  TransactionMessage,
  VersionedTransaction,
} from "@solana/web3.js";

import { httpChainSource, replayAgreement } from "@gwap/ppv-indexer";
import {
  ESCROW_PROGRAM_ID,
  acceptTermsInstruction,
  cancelInstruction,
  deriveAgreement,
  initializeAgreementInstruction,
  proposeTermsInstruction,
} from "../../scripts/lib/escrow-instructions.mjs";
import { rpc } from "../../scripts/lib/rpc.mjs";

const endpoint = process.argv[2] ?? "http://127.0.0.1:8899";
assert.ok(["127.0.0.1", "localhost"].includes(new URL(endpoint).hostname), "local validators only");
const connection = new Connection(endpoint, "confirmed");
const client = rpc(endpoint);
const buyer = Keypair.generate();
const seller = Keypair.generate();

async function landed(signature) {
  for (let i = 0; i < 100; i += 1) {
    const [status] = (await client.call("getSignatureStatuses", [[signature]])).value;
    if (status?.err) throw new Error(`${signature} failed: ${JSON.stringify(status.err)}`);
    if (status && status.confirmationStatus !== "processed") return signature;
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error(`${signature} did not land`);
}

for (const { publicKey } of [buyer, seller]) {
  await landed(await connection.requestAirdrop(publicKey, 2_000_000_000));
}

async function legacy(instructions, signer) {
  const tx = new Transaction().add(...instructions);
  tx.recentBlockhash = (await connection.getLatestBlockhash()).blockhash;
  tx.feePayer = signer.publicKey;
  tx.sign(signer);
  return landed(await connection.sendRawTransaction(tx.serialize()));
}

async function version0(instructions, signer) {
  // Every non-signing account goes behind the table, the program's event
  // authority included, so its event is only attributable through it.
  // A slot that produced a block: the lookup table program refuses a skipped one.
  const tip = await connection.getSlot("confirmed");
  const slot = (await connection.getBlocks(Math.max(0, tip - 50), tip, "confirmed")).at(-2);
  const [create, table] = AddressLookupTableProgram.createLookupTable({
    authority: signer.publicKey,
    payer: signer.publicKey,
    recentSlot: slot,
  });
  const addresses = instructions.flatMap((ix) => ix.keys.filter((key) => !key.isSigner).map((key) => key.pubkey));
  const extend = AddressLookupTableProgram.extendLookupTable({
    payer: signer.publicKey,
    authority: signer.publicKey,
    lookupTable: table,
    addresses,
  });
  await legacy([create, extend], signer);
  const extendedAt = await connection.getSlot("confirmed");
  while ((await connection.getSlot("confirmed")) <= extendedAt + 1) {
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  const message = new TransactionMessage({
    payerKey: signer.publicKey,
    recentBlockhash: (await connection.getLatestBlockhash()).blockhash,
    instructions,
  }).compileToV0Message([(await connection.getAddressLookupTable(table)).value]);
  assert.ok(message.addressTableLookups.length > 0, "the message uses the lookup table");
  const tx = new VersionedTransaction(message);
  tx.sign([signer]);
  return landed(await connection.sendRawTransaction(tx.serialize()));
}

async function version1(instructions, signer) {
  const kitSigner = await createKeyPairSignerFromBytes(signer.secretKey);
  const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash();
  let message = createTransactionMessage({ version: 1 });
  // Version 1 has no generous defaults: a message without these is refused.
  message = setTransactionMessageComputeUnitLimit(400_000, message);
  message = setTransactionMessageLoadedAccountsDataSizeLimit(8 * 1024 * 1024, message);
  message = setTransactionMessageFeePayerSigner(kitSigner, message);
  message = setTransactionMessageLifetimeUsingBlockhash(
    { blockhash, lastValidBlockHeight: BigInt(lastValidBlockHeight) },
    message,
  );
  const role = ({ isSigner, isWritable }) =>
    isSigner
      ? isWritable ? AccountRole.WRITABLE_SIGNER : AccountRole.READONLY_SIGNER
      : isWritable ? AccountRole.WRITABLE : AccountRole.READONLY;
  message = appendTransactionMessageInstructions(
    instructions.map((ix) => ({
      programAddress: address(ix.programId.toBase58()),
      accounts: ix.keys.map((key) => ({ address: address(key.pubkey.toBase58()), role: role(key) })),
      data: Uint8Array.from(ix.data),
    })),
    message,
  );
  const wire = getBase64EncodedWireTransaction(await signTransactionMessageWithSigners(message));
  // Sent like the others. `client` is for reads and refuses to submit anything.
  return landed(await connection.sendEncodedTransaction(wire, { preflightCommitment: "confirmed" }));
}

const mint = await createMint(connection, buyer, buyer.publicKey, null, 0);
const [agreement] = deriveAgreement(buyer.publicKey, 1n);
const amount = 5n;
const termsHash = Buffer.alloc(32, 7);
const deliveryDeadline = BigInt(Math.floor(Date.now() / 1000) + 3_600);

const sent = [
  ["legacy", await legacy([
    initializeAgreementInstruction({ creator: buyer.publicKey, mint, agreementId: 1n, counterparty: seller.publicKey, amount, termsHash, cluster: "localnet" }),
  ], buyer)],
  [0, await version0([proposeTermsInstruction({ buyer: buyer.publicKey, agreement, deliveryDeadline })], buyer)],
  [1, await version1([acceptTermsInstruction({ signerKey: seller.publicKey, agreement, deliveryDeadline, amount, termsHash })], seller)],
  [1, await version1([cancelInstruction({ creator: buyer.publicKey, agreement })], buyer)],
];

for (const [version, signature] of sent) {
  const ask = (maxSupportedTransactionVersion) =>
    client.call("getTransaction", [signature, { commitment: "confirmed", encoding: "json", maxSupportedTransactionVersion }]);
  assert.equal((await ask(1)).version, version);
  if (version === 1) await assert.rejects(ask(0), /Transaction version \(1\) is not supported/);
  console.log(`  ok    version ${version} landed: ${signature}`);
}

const result = await replayAgreement(httpChainSource(endpoint), agreement.toBase58(), {
  programId: ESCROW_PROGRAM_ID.toBase58(),
});
assert.equal(result.lifecycle.state, "Cancelled");
assert.deepEqual(result.events.map(({ event }) => event.name), [
  "AgreementOpened",
  "TermsProposed",
  "TermsAccepted",
  "AgreementAbandoned",
]);
console.log(`INDEXER_VERSIONS_PASSED (${result.transactionsScanned} transactions in three formats)`);
process.exit(0);
