"use strict";

/**
 * Agave reports a transaction "finalized" from its commitment cache, but serves
 * "confirmed" reads from a bank that another thread advances later. On a busy
 * local validator a test can therefore read the state from before its own
 * confirmed transaction (Agave v4.5.2, rpc/src/rpc.rs, get_transaction_status).
 *
 * This waits until confirmed reads have reached the slot of the confirmation.
 * It compares slots only. It never looks at, or retries on, account contents, so
 * a transaction with the wrong effect still fails its assertion.
 *
 * Second race, same cause: given only `commitment`, Anchor takes the blockhash at
 * the connection's "processed" level but simulates at `commitment`, so a lagging
 * confirmed bank answers "Blockhash not found". Both now use `commitment`.
 */
const { AnchorProvider } = require("@coral-xyz/anchor");
const { Connection } = require("@solana/web3.js");

const LIMIT_MS = 30_000;
const confirmTransaction = Connection.prototype.confirmTransaction;

Connection.prototype.confirmTransaction = async function (...args) {
  const result = await confirmTransaction.apply(this, args);
  const started = Date.now();
  while ((await this.getSlot("confirmed")) < result.context.slot) {
    if (Date.now() - started > LIMIT_MS) {
      throw new Error(`confirmed reads never reached slot ${result.context.slot}`);
    }
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  return result;
};

const sendAndConfirm = AnchorProvider.prototype.sendAndConfirm;

AnchorProvider.prototype.sendAndConfirm = function (tx, signers, opts) {
  const aligned = opts?.commitment && !opts.preflightCommitment
    ? { ...opts, preflightCommitment: opts.commitment }
    : opts;
  return sendAndConfirm.call(this, tx, signers, aligned);
};
