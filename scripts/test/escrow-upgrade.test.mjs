import assert from "node:assert/strict";
import { createHash, generateKeyPairSync, sign } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

import { ESCROW_CUSTODY_GOVERNANCE, ESCROW_PERMANENT_ID, UPGRADEABLE_LOADER_ID } from "../lib/identity.mjs";
import { decodeBase58, encodeBase58 } from "../lib/pubkey.mjs";
import {
  MAX_GROWTH_THROUGH_MULTISIG,
  checkBuffer,
  checkGrowth,
  checkProgram,
  upgradeApprovalMessage,
  verifyUpgrade,
  verifyUpgradeApprovals,
} from "../verify-escrow-upgrade.mjs";
import { releaseMessage } from "../verify-devnet-release-approval.mjs";
import { REPO, elfFixture } from "./helpers.mjs";

const hex = (bytes) => createHash("sha256").update(bytes).digest("hex");
const VAULT = ESCROW_CUSTODY_GOVERNANCE.vault;
const binary = elfFixture();
const idl = Buffer.from("{}");
const identity = {
  commit: "a".repeat(40),
  binarySha256: hex(binary),
  idlSha256: hex(idl),
  currentBinarySha256: "b".repeat(64),
};

/** Ephemeral test identities; no real member key exists here. */
function member() {
  const { publicKey, privateKey } = generateKeyPairSync("ed25519");
  const key = encodeBase58(publicKey.export({ type: "spki", format: "der" }).subarray(-32));
  const approve = (message) => ({ key, signature: sign(null, Buffer.from(message), privateKey).toString("base64") });
  return { key, approve };
}
const [a, b, outsider] = [member(), member(), member()];
const members = [a.key, b.key];
const message = upgradeApprovalMessage(identity);

test("two distinct members over the exact identity are accepted", () => {
  verifyUpgradeApprovals(identity, [a.approve(message), b.approve(message)], members);
});

test("approvals are refused when single, duplicated, foreign or over other bytes", () => {
  const refused = (approvals, id = identity) =>
    assert.throws(() => verifyUpgradeApprovals(id, approvals, members));
  refused([a.approve(message)]);
  refused([a.approve(message), a.approve(message)]);
  refused([a.approve(message), outsider.approve(message)]);
  refused([a.approve(message), b.approve(message)], { ...identity, binarySha256: "c".repeat(64) });
  refused([a.approve(message), b.approve(message)], { ...identity, commit: "d".repeat(40) });
  refused([a.approve(message), b.approve(message)], { ...identity, currentBinarySha256: "e".repeat(64) });
});

test("an initial-deployment approval cannot be replayed as an upgrade approval", () => {
  const initial = releaseMessage({ program: "ppv_escrow", programId: ESCROW_PERMANENT_ID, commit: identity.commit });
  assert.throws(() => verifyUpgradeApprovals(identity, [a.approve(initial), b.approve(initial)], members), /invalid/);
});

function bufferAccount({ authority = VAULT, bytes = binary, owner = UPGRADEABLE_LOADER_ID, tag = 1 } = {}) {
  const header = Buffer.alloc(37);
  header.writeUInt32LE(tag, 0);
  header[4] = 1;
  Buffer.from(decodeBase58(authority)).copy(header, 5);
  return { owner, data: [Buffer.concat([header, bytes]).toString("base64"), "base64"] };
}
const expectedBuffer = { binarySha256: identity.binarySha256, binaryLength: binary.length };

test("a buffer must hold the candidate bytes under the custody vault", () => {
  checkBuffer(bufferAccount(), expectedBuffer);
  for (const account of [
    null,
    bufferAccount({ authority: a.key }),
    bufferAccount({ bytes: Buffer.from("other-bytes-here") }),
    bufferAccount({ bytes: Buffer.concat([binary, Buffer.from([1])]) }),
    bufferAccount({ owner: a.key }),
    bufferAccount({ tag: 3 }),
  ]) {
    assert.throws(() => checkBuffer(account, expectedBuffer));
  }
});

test("an upgrade the multisig could not execute is refused before anyone votes", () => {
  // tests/rehearsal/governance-localnet.mjs shows the loader refusing it.
  assert.equal(checkGrowth(MAX_GROWTH_THROUGH_MULTISIG, { proposing: true }), false);
  assert.equal(checkGrowth(-50_000, { proposing: true }), false);
  assert.throws(() => checkGrowth(MAX_GROWTH_THROUGH_MULTISIG + 1, { proposing: true }), /Extend the program first/);
  assert.equal(checkGrowth(81_472, { proposing: false }), true, "reported while there is still time to act");
});

const deployed = (over = {}) => ({
  exists: true,
  executable: true,
  upgradeAuthority: VAULT,
  lastDeploySlot: 10,
  deployedBinary: binary,
  ...over,
});

test("the deployed program check refuses wrong authority, bytes or slot", () => {
  const expected = { expectedSha256: identity.binarySha256, expectedLength: binary.length, minSlotExclusive: 9 };
  checkProgram(deployed(), expected);
  assert.throws(() => checkProgram(deployed({ upgradeAuthority: null }), expected), /authority/i);
  assert.throws(() => checkProgram(deployed({ upgradeAuthority: a.key }), expected), /authority/i);
  assert.throws(() => checkProgram(deployed({ deployedBinary: Buffer.from("something-else!") }), expected));
  assert.throws(() => checkProgram(deployed({ lastDeploySlot: 9 }), expected), /not happened/);
  assert.throws(() => checkProgram({ exists: false }, expected));
});

test("verification refuses a non-devnet cluster and an unknown mode", async () => {
  const record = {
    program: "ppv_escrow",
    programId: ESCROW_PERMANENT_ID,
    onChainBinaryHash: `sha256:${identity.currentBinarySha256}`,
  };
  const approvals = [a.approve(message), b.approve(message)];
  const client = { genesisHash: async () => "mainnet", accountInfo: async () => null };
  const run = (over) => verifyUpgrade({ mode: "pre-upgrade", identity, approvals, binary, idl, record, client, ...over });
  await assert.rejects(run({ mode: "execute" }), /mode must be/);
  await assert.rejects(run({ binary: Buffer.from("x") }), /Built binary/);
  // The approved bytes themselves are refused if devnet could not load them.
  const v0 = elfFixture({ version: 0 });
  await assert.rejects(run({ binary: v0, identity: { ...identity, binarySha256: hex(v0) } }), /SBPF v0/);
  // These approvers are test keys, not custody members, so the real list refuses them.
  await assert.rejects(run({}), /not a custody member/);
});

const workflow = readFileSync(join(REPO, ".github", "workflows", "verify-escrow-upgrade.yml"), "utf8");

test("the upgrade workflow is manual, verification-only and holds no secret", () => {
  const triggers = workflow.slice(workflow.indexOf("\non:"), workflow.indexOf("\npermissions:"));
  assert.match(triggers, /workflow_dispatch:/);
  assert.doesNotMatch(triggers, /\n {2}(push|pull_request|schedule|release|repository_dispatch):/);
  assert.match(workflow, /default: pre-upgrade/);
  assert.match(workflow, /^permissions:\n {2}contents: read$/m);
  assert.doesNotMatch(workflow.replace(/^\s*#.*$/gm, ""), /secrets\.|keypair|environment:/i);
  assert.doesNotMatch(workflow, /solana\s+program|solana\s+transfer|anchor\s+(deploy|upgrade|keys)|write-buffer/);
});

test("inputs never reach a shell line, and the candidate is bound to a commit on main", () => {
  for (const line of workflow.split("\n")) {
    if (!line.includes("${{ inputs.")) continue;
    assert.match(line, /^\s+(PPV_[A-Z0-9_]+|name|path): /, `input interpolated into: ${line.trim()}`);
  }
  assert.match(workflow, /refs\/heads\/main/);
  assert.match(workflow, /git merge-base --is-ancestor "\$\{PPV_RELEASE_COMMIT\}" HEAD/);
  assert.match(workflow, /--live-squads/);
});

test("the library never sends a transaction", () => {
  const source = readFileSync(join(REPO, "scripts", "verify-escrow-upgrade.mjs"), "utf8");
  assert.doesNotMatch(source, /sendTransaction|@solana\/web3\.js|Keypair/);
});
