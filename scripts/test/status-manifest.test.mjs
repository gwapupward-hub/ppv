import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

import { DEVNET_DEPLOYED_PROGRAMS, PERMANENT_PROGRAM_IDS } from "../lib/identity.mjs";
import { REPO } from "./helpers.mjs";

const read = (...path) => readFileSync(join(REPO, ...path), "utf8");
const manifest = JSON.parse(read("docs", "finality", "status-manifest.json"));
const entries = Object.entries(manifest.programs);

test("the status manifest names exactly the deployed programs and their permanent ids", () => {
  assert.deepEqual(entries.map(([name]) => name).sort(), [...DEVNET_DEPLOYED_PROGRAMS].sort());
  for (const [name, program] of entries) {
    assert.equal(program.programId, PERMANENT_PROGRAM_IDS[name]);
  }
});

test("every manifest fact matches its committed deployment evidence", () => {
  const fields = [
    "programId", "releaseCommit", "deploymentSlot", "programDataAddress", "binaryHash",
    "idlHash", "upgradeAuthority", "upgradeAuthorityThreshold", "upgradeAuthorityMembers",
  ];
  for (const [name, program] of entries) {
    const evidence = JSON.parse(read(program.evidence));
    assert.equal(evidence.program, name);
    for (const field of fields) assert.deepEqual(program[field], evidence[field], `${name}.${field}`);
  }
});

test("the manifest keeps mainnet and custody closed and counts shared signers", () => {
  assert.equal(manifest.mainnetAuthorized, false);
  assert.equal(manifest.custodyGate, "CLOSED");
  const { ppv_core: core, ppv_escrow: escrow } = manifest.programs;
  const shared = core.upgradeAuthorityMembers.filter((m) => escrow.upgradeAuthorityMembers.includes(m));
  assert.deepEqual(manifest.sharedGovernanceSigners, shared.sort());
  assert.equal(shared.length, 1);
});

test("an open P0 blocker keeps custody closed and is recorded where the gate is read", () => {
  const open = manifest.releaseBlockers.filter((blocker) => blocker.severity === "P0" && blocker.status === "OPEN");
  assert.ok(open.some((blocker) => blocker.id === "OF-ESC-01"), "OF-ESC-01 is closed only with a reviewed fix");
  assert.equal(manifest.custodyGate, "CLOSED");
  for (const path of [["docs", "deployment-gates.md"], ["docs", "security", "rr13", "finding-register.md"]]) {
    for (const blocker of open) assert.ok(read(...path).includes(blocker.id), `${path.join("/")} omits ${blocker.id}`);
  }
});

test("status documents do not describe a deployed program as undeployed", () => {
  const stale = [
    /local validator only/i,
    /is the only deployed program/i,
    /has not been deployed/i,
    /build-only placeholder/i,
    /deliberately absent\s+from `\[programs\.devnet\]`/i,
  ];
  for (const path of [["README.md"], ["docs", "phase-status.md"]]) {
    const text = read(...path);
    for (const pattern of stale) assert.doesNotMatch(text, pattern, path.join("/"));
  }
});
