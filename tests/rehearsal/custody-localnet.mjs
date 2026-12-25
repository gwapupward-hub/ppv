/**
 * The live custody matrix, on a local validator with throwaway keys.
 *
 * The scenarios are the ones scripts/devnet-escrow-custody.mjs would run on
 * devnet, through the same hand-written instructions, confirmation logic and
 * indexer replay. Only the cluster gate is absent, and a stricter one takes its
 * place: this file talks to a loopback address or not at all.
 *
 *   npm run build && node tests/rehearsal/custody-localnet.mjs [http://127.0.0.1:8899] [summary.json]
 */
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";

import { Connection, Keypair } from "@solana/web3.js";

import { SCENARIO_COVERAGE, createContext, runScenarios } from "../../scripts/devnet-escrow-custody.mjs";
import { DEVNET_GENESIS, MAINNET_GENESIS, rpc } from "../../scripts/lib/rpc.mjs";

const endpoint = process.argv[2] ?? "http://127.0.0.1:8899";
assert.ok(["127.0.0.1", "localhost"].includes(new URL(endpoint).hostname), "local validators only");

const connection = new Connection(endpoint, "confirmed");
const client = rpc(endpoint);
assert.ok(![DEVNET_GENESIS, MAINNET_GENESIS].includes(await client.genesisHash()), "a public cluster");

const funder = Keypair.generate();
const airdrop = await connection.requestAirdrop(funder.publicKey, 10_000_000_000);
await connection.confirmTransaction(airdrop, "finalized");

const ctx = createContext({ endpoint, connection, client, funder, expiryWindowSeconds: 30n });
const reconstruction = await runScenarios(ctx);

assert.deepEqual([...ctx.completed].sort(), Object.keys(SCENARIO_COVERAGE).sort());
assert.ok(ctx.negatives.every((row) => row.result === "refused" && row.stateBefore === row.stateAfter));
const summary = {
  scenarios: Object.fromEntries(
    Object.entries(ctx.scenarios).map(([key, value]) => [key, value.finalState]),
  ),
  refusals: ctx.negatives.map((row) => [row.label, row.errorCode?.name ?? row.errorCode?.number]),
  events: Object.fromEntries(
    Object.entries(reconstruction).map(([key, value]) => [key, value.eventNames]),
  ),
  finalVaultTotal: ctx.finalVaultTotal,
};
if (process.argv[3]) writeFileSync(process.argv[3], `${JSON.stringify(summary, null, 2)}\n`);
console.log(`\nCUSTODY_LOCALNET_PASSED (${ctx.completed.size} scenarios, ${ctx.negatives.length} refusals)`);
process.exit(0);
