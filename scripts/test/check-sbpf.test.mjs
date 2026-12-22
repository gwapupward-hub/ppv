import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import { ALLOWED_SYSCALLS, checkSbpf, murmur3, toolchainOf } from "../check-sbpf.mjs";
import { REQUIRED_TOOLCHAIN } from "../lib/identity.mjs";
import { REPO, elfFixture } from "./helpers.mjs";

const read = (...parts) => readFileSync(join(REPO, ...parts), "utf8");
const call = (name, src = 0) => {
  const code = Buffer.alloc(16);
  code[0] = 0x85;
  code[1] = src << 4;
  code.writeUInt32LE(murmur3(name), 4);
  code[8] = 0x95;
  return code;
};
const patched = (write) => {
  const elf = elfFixture();
  write(elf);
  return elf;
};

test("murmur3 matches the syscall hashes the runtime publishes", () => {
  assert.equal(murmur3("abort"), 0xb6fc1a11);
  assert.equal(murmur3("sol_log_"), 0x207559bd);
  assert.equal(murmur3("sol_memcpy_"), 0x717cc4a3);
});

test("a v3 program using known syscalls is accepted", () => {
  assert.deepEqual(checkSbpf(elfFixture({ code: call("sol_log_") })), { sbpfVersion: 3, syscalls: ["sol_log_"] });
});

test("every other SBPF version is refused, whatever the build flag said", () => {
  for (const version of [0, 1, 2, 4]) assert.throws(() => checkSbpf(elfFixture({ version })), new RegExp(`SBPF v${version}`));
});

test("a header claiming v3 over a body that is not v3 is refused", () => {
  assert.throws(() => checkSbpf(patched((e) => e.writeUInt32LE(2, 64))), /dynamic segment/);
  assert.throws(() => checkSbpf(patched((e) => e.writeUInt32LE(5, 124))), /v3 layout/);
  assert.throws(() => checkSbpf(patched((e) => e.writeBigUInt64LE(0x120n, 136))), /v3 layout/);
  assert.throws(() => checkSbpf(patched((e) => e.writeBigUInt64LE(0n, 24))), /entry point/);
  assert.throws(() => checkSbpf(patched((e) => e.writeBigUInt64LE(1n << 20n, 152))), /malformed/);
  assert.throws(() => checkSbpf(patched((e) => e.writeUInt16LE(200, 56))), /out of bounds/);
  assert.throws(() => checkSbpf(Buffer.from("not a program")), /not an ELF/);
});

test("an unlisted syscall is refused, and data that looks like one is not", () => {
  assert.throws(() => checkSbpf(elfFixture({ code: call("sol_alloc_free_") })), /outside the allowlist/);
  assert.ok(!ALLOWED_SYSCALLS.includes("sol_alloc_free_"));
  assert.doesNotThrow(() => checkSbpf(elfFixture({ code: call("anything", 1) })), "an internal call is not a syscall");
  const constant = Buffer.concat([Buffer.from([0x18, 0, 0, 0, 0, 0, 0, 0]), call("sol_alloc_free_")]);
  assert.doesNotThrow(() => checkSbpf(elfFixture({ code: constant })), "the second half of a lddw is a constant");
});

test("evidence records the toolchain the binary shows, not today's", () => {
  assert.deepEqual(toolchainOf(elfFixture({ version: 0 })), { anchor: "0.30.1", solana: "1.18.17", rustHost: "1.85.1", rustSbf: "1.75.0" });
  assert.equal(toolchainOf(elfFixture()).platformTools, REQUIRED_TOOLCHAIN.platformTools);
  assert.equal(toolchainOf(elfFixture()).sbpf, "v3");
  assert.throws(() => toolchainOf(elfFixture({ version: 2 })), /SBPF v2/);
});

test("the command fails if any one program is refused", () => {
  const dir = mkdtempSync(join(tmpdir(), "ppv-sbpf-"));
  const [good, bad] = [join(dir, "good.so"), join(dir, "bad.so")];
  writeFileSync(good, elfFixture());
  writeFileSync(bad, elfFixture({ version: 0 }));
  const run = (...args) => spawnSync("node", [join(REPO, "scripts", "check-sbpf.mjs"), ...args], { encoding: "utf8" });
  assert.equal(run(good).status, 0);
  assert.equal(run(bad, good).status, 1);
  assert.match(run(bad, good).stderr, /REFUSED .*bad\.so/);
  assert.equal(run().status, 1);
});

test("the pins are complete, and Anchor.toml agrees with them", () => {
  for (const [name, value] of Object.entries(REQUIRED_TOOLCHAIN)) assert.ok(value, `${name} is not pinned`);
  assert.match(read("Anchor.toml"), new RegExp(`solana_version = "${REQUIRED_TOOLCHAIN.solana}"`));
  assert.match(read("Anchor.toml"), new RegExp(`anchor_version = "${REQUIRED_TOOLCHAIN.anchor}"`));
  assert.match(read("rust-toolchain.toml"), new RegExp(`channel = "${REQUIRED_TOOLCHAIN.rustHost}"`));
});

test("every live gate and release workflow builds through the checked script", () => {
  const build = read("scripts", "build-programs.sh");
  assert.match(build, /anchor build -- --tools-version "\$\{PPV_PLATFORM_TOOLS\}" --arch "\$\{PPV_SBPF_ARCH\}"/);
  assert.ok(build.indexOf("check-sbpf.mjs\"") > build.indexOf("anchor build --"), "the check follows the build");
  const live = [
    ["scripts", "verify-f1.sh"],
    ["scripts", "verify-invariants.sh"],
    ["scripts", "mutation-qualify-property.sh"],
    [".github", "workflows", "deploy-devnet.yml"],
    [".github", "workflows", "diagnose-devnet-release.yml"],
    [".github", "workflows", "verify-escrow-upgrade.yml"],
  ];
  for (const path of live) {
    const code = read(...path).replace(/^\s*#.*$/gm, "").replace(/echo .*$/gm, "");
    assert.match(code, /scripts\/build-programs\.sh/, path.at(-1));
    assert.doesNotMatch(code, /\banchor build\b/, `${path.at(-1)} builds around the check`);
    assert.doesNotMatch(code, /v1\.18\.17/, `${path.at(-1)} still installs the v0 toolchain`);
  }
  for (const name of ["ci.yml", "deploy-devnet.yml", "diagnose-devnet-release.yml", "verify-escrow-upgrade.yml"]) {
    assert.match(read(".github", "workflows", name), /scripts\/install-sbf-toolchain\.sh/, name);
  }
});

test("workflows that reproduce released v0 bytes keep the toolchain that built them", () => {
  for (const name of ["escrow-provenance-closeout.yml", "recover-ppv-core-devnet-evidence.yml"]) {
    assert.match(read(".github", "workflows", name), /release\.anza\.xyz\/v1\.18\.17\/install/, name);
  }
});
