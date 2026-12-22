import assert from "node:assert/strict";
import test from "node:test";

import { encodeBase58, type PpvEscrowEvent } from "@gwap/ppv-sdk";

import { extractEscrowEvents } from "../src/events.js";
import { ReceiptStore } from "../src/projections.js";
import { CheckpointNotFoundError, replayAgreement, signatureHistory } from "../src/replay.js";
import {
  MAX_SUPPORTED_TRANSACTION_VERSION,
  UnreadableTransactionError,
  UnsupportedTransactionVersionError,
  httpChainSource,
  type RpcTransaction,
} from "../src/rpc.js";
import {
  FIXTURE_ADDRESSES,
  InMemoryChainSource,
  LIFECYCLE_FIXTURE,
  PROGRAM_ID,
  signatureFor,
  transactionFor,
  type TransactionFixture,
} from "./helpers/chain-fixtures.js";

const AGREEMENT = FIXTURE_ADDRESSES.AGREEMENT;
const options = { programId: PROGRAM_ID };

/** Legacy, version 0 with a lookup table, version 1, and round again. */
const FORMATS: ReadonlyArray<Partial<TransactionFixture>> = [{}, { viaLookupTable: true }, { version: 1 }];

function mixedTransactions(events: readonly PpvEscrowEvent[] = LIFECYCLE_FIXTURE): RpcTransaction[] {
  return events.map((event, index) =>
    transactionFor({
      signature: signatureFor(index + 1),
      slot: 100 + index,
      events: [event],
      ...FORMATS[index % FORMATS.length],
    }),
  );
}

function chainOf(transactions: readonly RpcTransaction[]): InMemoryChainSource {
  const source = new InMemoryChainSource();
  for (const tx of transactions) source.add(tx, [AGREEMENT]);
  return source;
}

/**
 * Answers `getTransaction` as Agave does: a transaction newer than the client's
 * `maxSupportedTransactionVersion` is refused with code -32015, not returned.
 */
function agave(transactions: readonly RpcTransaction[], newest = 1) {
  return async (_url: string, init: { body: string }) => {
    const { method, params } = JSON.parse(init.body);
    let payload: object;
    if (method === "getSignaturesForAddress") {
      payload = {
        result: [...transactions]
          .reverse()
          .map((tx) => ({ signature: tx.transaction.signatures[0], slot: tx.slot, err: tx.meta?.err ?? null })),
      };
    } else {
      const tx = transactions.find((candidate) => candidate.transaction.signatures[0] === params[0]);
      const version = tx?.version ?? "legacy";
      payload =
        typeof version === "number" && version > Math.min(params[1].maxSupportedTransactionVersion, newest)
          ? { error: { code: -32015, message: `Transaction version (${version}) is not supported by the requesting client.` } }
          : { result: tx ?? null };
    }
    return { ok: true, status: 200, json: async () => ({ jsonrpc: "2.0", id: 1, ...payload }) };
  };
}

test("one history may mix legacy, version 0 and version 1 transactions", async () => {
  const transactions = mixedTransactions();
  assert.deepEqual([...new Set(transactions.map((tx) => tx.version))], ["legacy", 0, 1]);
  const { lifecycle, transactionsScanned } = await replayAgreement(
    httpChainSource("http://rpc.test", { fetchImpl: agave(transactions) }),
    AGREEMENT,
    options,
  );
  assert.equal(lifecycle.state, "Settled");
  assert.equal(transactionsScanned, 5);

  const legacy = await replayAgreement(
    chainOf(LIFECYCLE_FIXTURE.map((event, index) =>
      transactionFor({ signature: signatureFor(index + 1), slot: 100 + index, events: [event] }))),
    AGREEMENT,
    options,
  );
  assert.deepEqual(lifecycle, legacy.lifecycle, "the format a transaction came in is not part of history");
});

test("a version newer than this indexer stops the replay and names the transaction", async () => {
  const transactions = mixedTransactions();
  transactions[2] = { ...transactions[2]!, version: MAX_SUPPORTED_TRANSACTION_VERSION + 1 };
  const refused = (error: unknown) =>
    error instanceof UnsupportedTransactionVersionError && error.signature === signatureFor(3);

  // Refused by the endpoint, and refused here if an endpoint returns it anyway.
  await assert.rejects(
    replayAgreement(httpChainSource("http://rpc.test", { fetchImpl: agave(transactions) }), AGREEMENT, options),
    (error) => refused(error) && (error as UnsupportedTransactionVersionError).code === -32015,
  );
  await assert.rejects(replayAgreement(chainOf(transactions), AGREEMENT, options), refused);
});

test("a listed transaction the endpoint does not return stops the replay", async () => {
  const source = chainOf(mixedTransactions());
  const complete = source.transaction.bind(source);
  source.transaction = async (signature) =>
    signature === signatureFor(4) ? null : complete(signature);
  // The approval is an annotation-free step in the middle: skipping it would
  // still have left a creation, a funding and a settlement to report.
  await assert.rejects(
    replayAgreement(source, AGREEMENT, options),
    (error) => error instanceof UnreadableTransactionError && error.signature === signatureFor(4),
  );

  source.transaction = async () => complete(signatureFor(1));
  await assert.rejects(replayAgreement(source, AGREEMENT, options), /a different transaction/);
});

test("a transaction whose accounts cannot all be resolved is refused, not read as empty", () => {
  const read = (tx: RpcTransaction) => extractEscrowEvents(tx, options);
  const event = [LIFECYCLE_FIXTURE[0]!];
  const v0 = transactionFor({ signature: signatureFor(1), slot: 1, events: event, viaLookupTable: true });
  const v1 = transactionFor({ signature: signatureFor(1), slot: 1, events: event, version: 1 });
  assert.equal(read(v0).length, 1);
  assert.equal(read(v1).length, 1);

  const refuses = (tx: RpcTransaction, reason: RegExp) =>
    assert.throws(() => read(tx), (error) => error instanceof UnreadableTransactionError && reason.test(error.message));
  refuses({ ...v1, meta: null }, /no execution metadata/);
  refuses({ ...v1, meta: { ...v1.meta!, innerInstructions: null } }, /did not record its inner instructions/);
  refuses({ ...v0, meta: { ...v0.meta!, loadedAddresses: null } }, /did not resolve its lookup tables/);
  refuses({ ...v0, version: 1 }, /version 1 has no address lookup tables/);
  const inner = v1.meta!.innerInstructions![0]!;
  refuses(
    {
      ...v1,
      meta: {
        ...v1.meta!,
        innerInstructions: [{ ...inner, instructions: [{ ...inner.instructions[0]!, programIdIndex: 40 }] }],
      },
    },
    /outside its list/,
  );
  // One that failed committed nothing, so there is nothing to be unable to read.
  assert.deepEqual(read({ ...v1, version: 9, meta: { err: "x", innerInstructions: null } }), []);
});

test("a genuine event this decoder cannot name is refused, not dropped", () => {
  const tx = transactionFor({ signature: signatureFor(1), slot: 1, events: [LIFECYCLE_FIXTURE[0]!] });
  const instruction = tx.meta!.innerInstructions![0]!.instructions[0]!;
  const tag = Uint8Array.from([0xe4, 0x45, 0xa5, 0x2e, 0x51, 0xcb, 0x9a, 0x1d]);
  instruction.data = encodeBase58(Uint8Array.from([...tag, 1, 2, 3, 4, 5, 6, 7, 8, 9]));
  assert.throws(() => extractEscrowEvents(tx, options), /unknown event \(0102030405060708\)/);
});

test("a replay resumes from its checkpoint and reaches the same history", async () => {
  const transactions = mixedTransactions();
  const whole = await replayAgreement(chainOf(transactions), AGREEMENT, options);

  for (let cut = 1; cut <= transactions.length; cut += 1) {
    const { checkpoint } = await replayAgreement(chainOf(transactions.slice(0, cut)), AGREEMENT, options);
    // As a process restart would leave it: a copy from storage, not the object.
    const source = chainOf(transactions);
    const resumed = await replayAgreement(source, AGREEMENT, { ...options, checkpoint: structuredClone(checkpoint) });
    assert.deepEqual(resumed.lifecycle, whole.lifecycle);
    assert.deepEqual(resumed.checkpoint, whole.checkpoint);
    assert.equal(source.transactionCalls, transactions.length - cut, "nothing already read is read again");
  }
});

test("a failed replay yields no checkpoint and leaves the old one usable", async () => {
  const transactions = mixedTransactions();
  const { checkpoint } = await replayAgreement(chainOf(transactions.slice(0, 2)), AGREEMENT, options);
  const before = structuredClone(checkpoint);

  const broken = transactions.map((tx, index) => (index === 4 ? { ...tx, version: 7 } : tx));
  await assert.rejects(
    replayAgreement(chainOf(broken), AGREEMENT, { ...options, checkpoint }),
    UnsupportedTransactionVersionError,
  );
  assert.deepEqual(checkpoint, before, "the events read before the failure were not added to it");

  const recovered = await replayAgreement(chainOf(transactions), AGREEMENT, { ...options, checkpoint });
  assert.equal(recovered.lifecycle.state, "Settled");
});

test("a checkpoint that is not on this chain, or not this agreement's, is refused", async () => {
  const transactions = mixedTransactions();
  const { checkpoint } = await replayAgreement(chainOf(transactions.slice(0, 2)), AGREEMENT, options);
  // The second transaction was on a fork that lost.
  const forked = [transactions[0]!, ...transactions.slice(2)];
  await assert.rejects(replayAgreement(chainOf(forked), AGREEMENT, { ...options, checkpoint }), CheckpointNotFoundError);
  await assert.rejects(
    replayAgreement(chainOf(transactions), AGREEMENT, { ...options, checkpoint: { ...checkpoint, agreement: PROGRAM_ID } }),
    /different agreement/,
  );
  await assert.rejects(
    replayAgreement(chainOf(transactions), AGREEMENT, { ...options, until: signatureFor(2) }),
    /without its checkpoint/,
  );
  await assert.rejects(
    signatureHistory(chainOf(transactions), AGREEMENT, { ...options, until: signatureFor(99) }),
    CheckpointNotFoundError,
  );
});

test("events of every version converge however they are delivered", async () => {
  const { events, lifecycle } = await replayAgreement(chainOf(mixedTransactions()), AGREEMENT, options);
  const shuffled = [events[3]!, events[0]!, events[4]!, events[0]!, events[2]!, events[1]!, events[3]!];
  const store = new ReceiptStore();
  assert.equal(store.addEvents(shuffled), events.length, "duplicates add nothing");
  assert.deepEqual(store.projectAgreement(AGREEMENT), lifecycle);
});
