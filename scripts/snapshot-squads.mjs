#!/usr/bin/env node
/**
 * Read-only copy of the Squads v4 program devnet runs, and of the two accounts
 * creating a multisig needs, for tests/rehearsal/governance.ts.
 *
 *   node scripts/snapshot-squads.mjs <output-dir>
 */
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import * as multisig from "@sqds/multisig";
import web3 from "@solana/web3.js";

import { sbpfVersion } from "./check-sbpf.mjs";

const [output] = process.argv.slice(2);
if (!output) {
  console.error("usage: snapshot-squads.mjs <output-dir>");
  process.exit(2);
}
async function read(key) {
  const response = await fetch("https://api.devnet.solana.com", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "getAccountInfo",
      params: [key.toBase58(), { encoding: "base64", commitment: "finalized" }],
    }),
  });
  const { result, error } = await response.json();
  if (error || !result.value) throw new Error(`${key.toBase58()}: ${error?.message ?? "no such account"}`);
  const { lamports, owner, data } = result.value;
  return { slot: result.context.slot, lamports, owner, data: Buffer.from(data[0], "base64") };
}

const program = await read(multisig.PROGRAM_ID);
const programDataAddress = new web3.PublicKey(program.data.subarray(4, 36));
const programData = await read(programDataAddress);
const elf = programData.data.subarray(45);
const [configAddress] = multisig.getProgramConfigPda({});
const configAccount = await read(configAddress);
const [config] = multisig.accounts.ProgramConfig.fromAccountInfo({ data: configAccount.data });
const treasury = await read(config.treasury);

mkdirSync(output, { recursive: true });
writeFileSync(join(output, "squads.so"), elf);
writeFileSync(
  join(output, "accounts.json"),
  JSON.stringify(
    [[configAddress, configAccount], [config.treasury, treasury]].map(([key, { lamports, owner, data }]) => ({
      pubkey: key.toBase58(), lamports, owner, data: data.toString("base64"),
    })),
  ),
);
const summary = {
  program: multisig.PROGRAM_ID.toBase58(),
  programData: programDataAddress.toBase58(),
  slot: programData.slot,
  deploymentSlot: Number(programData.data.readBigUInt64LE(4)),
  upgradeAuthority: programData.data[12] ? new web3.PublicKey(programData.data.subarray(13, 45)).toBase58() : null,
  length: elf.length,
  sha256: createHash("sha256").update(elf).digest("hex"),
  sbpfVersion: sbpfVersion(elf),
};
writeFileSync(join(output, "snapshot.json"), `${JSON.stringify(summary, null, 2)}\n`);
console.log(JSON.stringify(summary, null, 2));
