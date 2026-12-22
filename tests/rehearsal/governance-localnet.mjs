/**
 * The Escrow upgrade as devnet would run it: from devnet's exact bytes, through
 * the real Squads program, on a full validator. tests/rehearsal/governance.ts
 * waits out real time locks; this one shows the loader accepting a program that
 * has to grow when the upgrade is called by a multisig, and what makes it work.
 *
 * Started by scripts/rehearse-governance.sh. Loopback only, throwaway keys.
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";

import * as multisig from "@sqds/multisig";
import web3 from "@solana/web3.js";

const { Connection, Keypair, PublicKey, SystemProgram, SYSVAR_CLOCK_PUBKEY, SYSVAR_RENT_PUBKEY, TransactionInstruction, TransactionMessage, Transaction } = web3;
const [mode, work, programId, candidatePath, squadsDir, recoveryPath] = process.argv.slice(2);
const LOADER = new PublicKey("BPFLoaderUpgradeab1e11111111111111111111111");
const load = (path) => Keypair.fromSecretKey(Uint8Array.from(JSON.parse(readFileSync(path, "utf8"))));

if (mode === "prepare") {
  // The vault has to be known before the validator starts, to own the program.
  const createKey = Keypair.generate();
  const payer = Keypair.generate();
  writeFileSync(`${work}/create-key.json`, JSON.stringify([...createKey.secretKey]));
  writeFileSync(`${work}/payer.json`, JSON.stringify([...payer.secretKey]));
  const [multisigPda] = multisig.getMultisigPda({ createKey: createKey.publicKey });
  for (const { pubkey, lamports, owner, data } of JSON.parse(readFileSync(`${squadsDir}/accounts.json`, "utf8"))) {
    const space = Buffer.from(data, "base64").length;
    writeFileSync(`${work}/accounts/${pubkey}.json`, JSON.stringify({ pubkey, account: { lamports, data: [data, "base64"], owner, executable: false, rentEpoch: 0, space } }));
  }
  console.log(payer.publicKey.toBase58(), multisig.getVaultPda({ multisigPda, index: 0 })[0].toBase58());
  process.exit(0);
}

const url = "http://127.0.0.1:8899";
const connection = new Connection(url, "confirmed");
const payer = load(`${work}/payer.json`);
const createKey = load(`${work}/create-key.json`);
const program = new PublicKey(programId);
const [multisigPda] = multisig.getMultisigPda({ createKey: createKey.publicKey });
const [vault] = multisig.getVaultPda({ multisigPda, index: 0 });
const [programData] = PublicKey.findProgramAddressSync([program.toBuffer()], LOADER);
const members = Array.from({ length: 5 }, () => Keypair.generate());
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const send = (instructions, signers = []) =>
  web3.sendAndConfirmTransaction(connection, new Transaction().add(...instructions), [payer, ...signers], { commitment: "confirmed" });
const onChain = async () => (await connection.getAccountInfo(programData)).data;
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const config = multisig.accounts.ProgramConfig.fromAccountInfo(await connection.getAccountInfo(multisig.getProgramConfigPda({})[0]))[0];
await send(members.map((m) => SystemProgram.transfer({ fromPubkey: payer.publicKey, toPubkey: m.publicKey, lamports: 1e9 })));
await send(
  [
    multisig.instructions.multisigCreateV2({
      treasury: config.treasury,
      creator: payer.publicKey,
      multisigPda,
      configAuthority: null,
      threshold: 3,
      members: members.map((m) => ({ key: m.publicKey, permissions: multisig.types.Permissions.all() })),
      timeLock: 5,
      createKey: createKey.publicKey,
      rentCollector: null,
    }),
  ],
  [createKey],
);
const before = await onChain();
assert.ok(new PublicKey(before.subarray(13, 45)).equals(vault), "the multisig vault holds the upgrade authority");
const candidate = readFileSync(candidatePath);
console.log(`  devnet's bytes ${sha(before.subarray(45))}, ${before.length - 45} long; candidate ${candidate.length}`);

const cli = (...args) => JSON.parse(execFileSync("solana", ["-u", url, "-k", `${work}/payer.json`, "--output", "json", ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] }));
const deploySlot = (data) => data.readBigUInt64LE(4);

const meta = (pubkey, isWritable, isSigner = false) => ({ pubkey, isWritable, isSigner });
function upgradeTo(path) {
  const buffer = new PublicKey(cli("program", "write-buffer", "--use-rpc", path).buffer);
  cli("program", "set-buffer-authority", buffer.toBase58(), "--new-buffer-authority", vault.toBase58());
  return new TransactionInstruction({
    programId: LOADER,
    keys: [
      meta(programData, true), meta(program, true), meta(buffer, true), meta(vault, true),
      meta(SYSVAR_RENT_PUBKEY, false), meta(SYSVAR_CLOCK_PUBKEY, false), meta(vault, false, true),
    ],
    data: Buffer.from([3, 0, 0, 0]),
  });
}
let next = 1n;
async function govern(instructions) {
  const transactionIndex = next++;
  await send(
    [
      multisig.instructions.vaultTransactionCreate({
        multisigPda, transactionIndex, creator: members[0].publicKey, vaultIndex: 0, ephemeralSigners: 0,
        transactionMessage: new TransactionMessage({ payerKey: vault, recentBlockhash: SystemProgram.programId.toBase58(), instructions }),
      }),
      multisig.instructions.proposalCreate({ multisigPda, transactionIndex, creator: members[0].publicKey }),
    ],
    [members[0]],
  );
  for (const member of members.slice(0, 3)) {
    await send([multisig.instructions.proposalApprove({ multisigPda, transactionIndex, member: member.publicKey })], [member]);
  }
  await pause(9_000);
  await execute(transactionIndex);
}
async function execute(transactionIndex) {
  const { instruction } = await multisig.instructions.vaultTransactionExecute({ connection, multisigPda, transactionIndex, member: members[0].publicKey });
  await send([web3.ComputeBudgetProgram.setComputeUnitLimit({ units: 1_400_000 }), instruction], [members[0]]);
}

// What the signers would meet after the whole time lock, had nobody extended.
const growth = candidate.length - (before.length - 45);
assert.ok(growth > 10_240, "this candidate no longer needs the extension; the runbook and this rehearsal should change");
await assert.rejects(govern([upgradeTo(candidatePath)]), /realloc limited to 10240 in inner instructions|Failed to reallocate/);
assert.equal(sha(await onChain()), sha(before), "the failed attempt changed nothing");
console.log(`  refused: growing ${growth} bytes inside the multisig's call`);

// Extending needs no authority, only rent, and leaves the running bytes alone.
execFileSync("solana", ["-u", url, "-k", `${work}/payer.json`, "program", "extend", programId, String(growth)], { stdio: "ignore" });
await pause(2_000);
const extended = await onChain();
assert.equal(sha(extended.subarray(45, before.length)), sha(before.subarray(45)));
assert.equal(extended.length, before.length + growth);
assert.ok(deploySlot(extended) > deploySlot(before), "extending moves the recorded deployment slot");
console.log("  extended by an account with no authority; the running bytes are unchanged");

await execute(1n);
const after = await onChain();
assert.equal(sha(after.subarray(45, 45 + candidate.length)), sha(candidate));
assert.ok(new PublicKey(after.subarray(13, 45)).equals(vault), "authority unchanged");
assert.equal(after.length, 45 + candidate.length);
console.log("  the same approved proposal executes once the program is extended");

// The incident path from there: smaller, so nothing to extend.
const recovery = readFileSync(recoveryPath);
await govern([upgradeTo(recoveryPath)]);
const recovered = await onChain();
assert.equal(sha(recovered.subarray(45, 45 + recovery.length)), sha(recovery));
assert.equal(recovered.length, 45 + recovery.length);
console.log("GOVERNANCE_LOCALNET_PASSED (candidate, then recovery build)");
process.exit(0);
