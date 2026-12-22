#!/usr/bin/env node
/**
 * Read-only copy of what devnet runs today, for the local upgrade rehearsal:
 * each program's exact bytes and every account it owns, at finalized commitment.
 *
 *   node scripts/snapshot-devnet.mjs <output-dir>
 */
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { sbpfVersion } from "./check-sbpf.mjs";
import { PERMANENT_PROGRAM_IDS } from "./lib/identity.mjs";
import { DEVNET_GENESIS } from "./lib/rpc.mjs";

const [output] = process.argv.slice(2);
if (!output) {
  console.error("usage: snapshot-devnet.mjs <output-dir>");
  process.exit(2);
}
async function read(method, params = []) {
  const response = await fetch("https://api.devnet.solana.com", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
  const { result, error } = await response.json();
  if (error) throw new Error(`${method}: ${error.message}`);
  return result;
}
if ((await read("getGenesisHash")) !== DEVNET_GENESIS) throw new Error("not devnet");

mkdirSync(join(output, "accounts"), { recursive: true });
const summary = {};
for (const [name, id] of Object.entries(PERMANENT_PROGRAM_IDS)) {
  const config = { encoding: "base64", commitment: "finalized" };
  const parsed = await read("getAccountInfo", [id, { ...config, encoding: "jsonParsed" }]);
  const { context, value } = await read("getAccountInfo", [parsed.value.data.parsed.info.programData, config]);
  const programData = Buffer.from(value.data[0], "base64");
  const elf = programData.subarray(45);
  writeFileSync(join(output, `${name}-devnet.so`), elf);
  const accounts = await read("getProgramAccounts", [id, config]);
  for (const { pubkey, account } of accounts) {
    const space = Buffer.from(account.data[0], "base64").length;
    const entry = { lamports: account.lamports, data: account.data, owner: account.owner, executable: false, rentEpoch: 0, space };
    writeFileSync(join(output, "accounts", `${pubkey}.json`), JSON.stringify({ pubkey, account: entry }));
  }
  summary[name] = {
    slot: context.slot,
    deploymentSlot: Number(programData.readBigUInt64LE(4)),
    length: elf.length,
    sha256: createHash("sha256").update(elf).digest("hex"),
    sbpfVersion: sbpfVersion(elf),
    accounts: accounts.length,
  };
}
writeFileSync(join(output, "snapshot.json"), `${JSON.stringify(summary, null, 2)}\n`);
console.log(JSON.stringify(summary, null, 2));
