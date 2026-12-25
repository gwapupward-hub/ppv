#!/usr/bin/env node
/**
 * Read-only checks around a ppv_escrow devnet upgrade.
 *
 * This verifies; it never deploys, signs or submits. The upgrade itself is a
 * Squads transaction from the custody vault (docs/ppv-escrow-upgrade-runbook.md).
 * Every check fails closed: a missing input or an unreadable account is a
 * refusal, never a skip.
 *
 *   pre-upgrade   the candidate is approved, the chain still holds the recorded
 *                 release under the custody vault, and (if given) the buffer
 *                 holds exactly the candidate bytes
 *   post-upgrade  the chain holds exactly the approved bytes, under the same
 *                 authority, at a newer slot
 */
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

import { checkSbpf } from "./check-sbpf.mjs";
import { ESCROW_CUSTODY_GOVERNANCE, ESCROW_PERMANENT_ID, UPGRADEABLE_LOADER_ID } from "./lib/identity.mjs";
import { encodeBase58 } from "./lib/pubkey.mjs";
import { DEVNET_GENESIS, readDeployedProgram, rpc } from "./lib/rpc.mjs";
import { verifySignature } from "./verify-devnet-release-approval.mjs";

export const UPGRADE_MODES = Object.freeze(["pre-upgrade", "post-upgrade"]);
const BUFFER_HEADER_LEN = 37;
/**
 * How far an account may grow inside another program's call. The custody vault
 * upgrades through Squads, so this caps the loader's own resizing (SIMD-0433):
 * a larger step fails at execution, after the votes and the whole time lock.
 */
export const MAX_GROWTH_THROUGH_MULTISIG = 10_240;
const SHA256 = /^[0-9a-f]{64}$/;

const fail = (message) => {
  throw new Error(message);
};
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");

/**
 * A version of its own, so an initial-deployment approval can never be replayed
 * as an upgrade approval, and so approvers commit to the exact bytes being
 * replaced as well as the bytes replacing them.
 */
export function upgradeApprovalMessage({ commit, binarySha256, idlSha256, currentBinarySha256 }) {
  return (
    "PPV_ESCROW_UPGRADE_V1\n" +
    "program=ppv_escrow\n" +
    `program_id=${ESCROW_PERMANENT_ID}\n` +
    `commit=${commit}\n` +
    `binary_sha256=${binarySha256}\n` +
    `idl_sha256=${idlSha256}\n` +
    `replaces_binary_sha256=${currentBinarySha256}\n` +
    "cluster=devnet"
  );
}

export function checkIdentity(identity) {
  if (!/^[0-9a-f]{40}$/.test(identity.commit ?? "")) fail("commit must be an exact lowercase 40-character SHA.");
  for (const name of ["binarySha256", "idlSha256", "currentBinarySha256"]) {
    if (!SHA256.test(identity[name] ?? "")) fail(`${name} must be a lowercase 64-character SHA-256.`);
  }
  if (identity.binarySha256 === identity.currentBinarySha256) {
    fail("The candidate binary is identical to the released one; there is nothing to upgrade.");
  }
}

export function verifyUpgradeApprovals(identity, approvals, members = ESCROW_CUSTODY_GOVERNANCE.members) {
  checkIdentity(identity);
  if (!Array.isArray(approvals) || approvals.length !== 2) fail("Exactly two approvals are required.");
  const [first, second] = approvals;
  if (first?.key === second?.key) fail("Approvals must come from two distinct custody members.");
  const message = upgradeApprovalMessage(identity);
  for (const [index, approval] of approvals.entries()) {
    if (!approval?.key || !approval?.signature) fail(`Approval ${index + 1} is incomplete.`);
    if (!members.includes(approval.key)) fail(`Approver ${index + 1} is not a custody member.`);
    if (!verifySignature(approval.key, approval.signature, message)) {
      fail(`Approver ${index + 1} signature is invalid.`);
    }
  }
}

/** UpgradeableLoaderState::Buffer is a u32 tag 1, an Option<Pubkey>, then the bytes. */
export function decodeBuffer(data) {
  if (data.length < BUFFER_HEADER_LEN || data.readUInt32LE(0) !== 1) fail("Account is not a loader buffer.");
  if (data[4] !== 1) fail("Buffer has no authority.");
  return { authority: encodeBase58(data.subarray(5, BUFFER_HEADER_LEN)), bytes: data.subarray(BUFFER_HEADER_LEN) };
}

export function checkBuffer(account, { binarySha256, binaryLength }) {
  if (!account) fail("Buffer account does not exist.");
  if (account.owner !== UPGRADEABLE_LOADER_ID) fail("Buffer is not owned by the upgradeable loader.");
  const { authority, bytes } = decodeBuffer(Buffer.from(account.data[0], "base64"));
  if (authority !== ESCROW_CUSTODY_GOVERNANCE.vault) fail(`Buffer authority is ${authority}, not the custody vault.`);
  if (bytes.length < binaryLength) fail("Buffer is shorter than the candidate binary.");
  if (bytes.subarray(binaryLength).some((byte) => byte !== 0)) fail("Buffer has non-zero bytes after the binary.");
  if (sha256(bytes.subarray(0, binaryLength)) !== binarySha256) fail("Buffer bytes do not match the candidate binary.");
}

/** `deployed` is readDeployedProgram() without a binaryLength: the whole ELF area. */
export function checkProgram(deployed, { expectedSha256, expectedLength, minSlotExclusive }) {
  if (!deployed.exists || !deployed.executable) fail("ppv_escrow is not an executable program on this cluster.");
  if (deployed.upgradeAuthority !== ESCROW_CUSTODY_GOVERNANCE.vault) {
    fail(`Upgrade authority is ${deployed.upgradeAuthority ?? "none"}, not the custody vault.`);
  }
  const elf = deployed.deployedBinary;
  if (!elf || elf.length < expectedLength) fail("ProgramData is shorter than the expected binary.");
  if (elf.subarray(expectedLength).some((byte) => byte !== 0)) fail("ProgramData has non-zero bytes after the binary.");
  if (sha256(elf.subarray(0, expectedLength)) !== expectedSha256) fail("On-chain binary does not match.");
  if (minSlotExclusive !== undefined && !(deployed.lastDeploySlot > minSlotExclusive)) {
    fail(`Program was last deployed at slot ${deployed.lastDeploySlot}; the upgrade has not happened.`);
  }
}

/** Refuses once there is a buffer to propose; before that it only reports. */
export function checkGrowth(bytes, { proposing }) {
  const extendFirst = bytes > MAX_GROWTH_THROUGH_MULTISIG;
  if (extendFirst && proposing) {
    fail(
      `ProgramData must grow by ${bytes} bytes, and an upgrade through the multisig can add only ` +
        `${MAX_GROWTH_THROUGH_MULTISIG}. Extend the program first (runbook step 2).`,
    );
  }
  return extendFirst;
}

export async function verifyUpgrade({ mode, identity, approvals, binary, idl, record, client, buffer }) {
  if (!UPGRADE_MODES.includes(mode)) fail(`mode must be one of ${UPGRADE_MODES.join(", ")}.`);
  if (sha256(binary) !== identity.binarySha256) fail("Built binary does not match the approved binary hash.");
  // Devnet refuses anything but SBPF v3 (SIMD-0500), after the votes and the fee.
  checkSbpf(binary);
  if (sha256(idl) !== identity.idlSha256) fail("Built IDL does not match the approved IDL hash.");
  if (record.program !== "ppv_escrow" || record.programId !== ESCROW_PERMANENT_ID) {
    fail("Release record is not for ppv_escrow.");
  }
  if (record.onChainBinaryHash !== `sha256:${identity.currentBinarySha256}`) {
    fail("Release record does not hold the binary the approvals say is being replaced.");
  }
  verifyUpgradeApprovals(identity, approvals);

  const genesis = await client.genesisHash();
  if (genesis !== DEVNET_GENESIS) fail(`Cluster genesis ${genesis} is not devnet.`);
  const deployed = await readDeployedProgram(client, ESCROW_PERMANENT_ID);
  const report = { mode, cluster: "devnet", ...identity, lastDeploySlot: deployed.lastDeploySlot };

  if (mode === "post-upgrade") {
    checkProgram(deployed, {
      expectedSha256: identity.binarySha256,
      expectedLength: binary.length,
      minSlotExclusive: record.lastDeploySlot,
    });
    return report;
  }

  checkProgram(deployed, { expectedSha256: identity.currentBinarySha256, expectedLength: record.binaryLength });
  // SIMD-0433, active on devnet: the upgrade itself resizes ProgramData to the
  // new binary, up or down. Growth is paid from the buffer's lamports.
  report.programDataResizeBytes = binary.length - deployed.deployedBinary.length;
  report.extendFirst = checkGrowth(report.programDataResizeBytes, { proposing: Boolean(buffer) });
  if (buffer) {
    checkBuffer(await client.accountInfo(buffer), { binarySha256: identity.binarySha256, binaryLength: binary.length });
    report.buffer = buffer;
  }
  return report;
}

async function main(env) {
  const need = (name) => env[name] || fail(`${name} is required.`);
  const candidate = need("PPV_CANDIDATE_DIR");
  const commit = need("PPV_RELEASE_COMMIT");
  const head = execFileSync("git", ["-C", candidate, "rev-parse", "--verify", "HEAD"], { encoding: "utf8" }).trim();
  if (head !== commit) fail("PPV_RELEASE_COMMIT is not the checked-out candidate commit.");

  const report = await verifyUpgrade({
    mode: need("PPV_UPGRADE_MODE"),
    identity: {
      commit,
      binarySha256: need("PPV_BINARY_SHA256"),
      idlSha256: need("PPV_IDL_SHA256"),
      currentBinarySha256: need("PPV_CURRENT_BINARY_SHA256"),
    },
    approvals: [1, 2].map((n) => ({
      key: need(`PPV_UPGRADE_APPROVER_${n}`),
      signature: need(`PPV_UPGRADE_SIGNATURE_${n}`),
    })),
    binary: readFileSync(`${candidate}/target/deploy/ppv_escrow.so`),
    idl: readFileSync(`${candidate}/target/idl/ppv_escrow.json`),
    record: JSON.parse(readFileSync(need("PPV_RELEASE_RECORD"), "utf8")),
    client: rpc("https://api.devnet.solana.com"),
    buffer: env.PPV_UPGRADE_BUFFER || null,
  });
  console.log(JSON.stringify(report, null, 2));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.env).catch((error) => {
    console.error(`REFUSED: ${error.message}`);
    process.exitCode = 1;
  });
}
