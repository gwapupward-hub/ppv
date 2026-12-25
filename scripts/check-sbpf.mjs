#!/usr/bin/env node
/**
 * Reads built programs and refuses anything a cluster with SIMD-0500 active
 * would not accept. A build flag states an intention; these are the bytes.
 *
 *   node scripts/check-sbpf.mjs <program.so>...
 *
 * Checks the ELF identity, SBPF v3 in e_flags, the two-segment v3 layout, that
 * no dynamic relocations remain, and that every syscall is one PPV is known to
 * use. The last also covers SIMD-0706, which will refuse unknown syscalls.
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { pathToFileURL } from "node:url";

import { REQUIRED_TOOLCHAIN, V0_RELEASE_TOOLCHAIN } from "./lib/identity.mjs";

export const REQUIRED_SBPF_VERSION = 3;
const EM_BPF = 247;
const ET_DYN = 3;
const PT_LOAD = 1;
const PF_X = 1;
const PF_R = 4;
const CODE_ADDRESS = 0x100000000n;
const INSTRUCTION = 8;

/** Every syscall the three programs call today. An addition is a review item. */
export const ALLOWED_SYSCALLS = Object.freeze([
  "abort",
  "sol_create_program_address",
  "sol_get_clock_sysvar",
  "sol_get_rent_sysvar",
  "sol_invoke_signed_rust",
  "sol_log_",
  "sol_log_pubkey",
  "sol_memcpy_",
  "sol_memmove_",
  "sol_memset_",
  "sol_sha256",
  "sol_try_find_program_address",
]);

const fail = (message) => {
  throw new Error(message);
};

/** 32-bit murmur3, seed 0: how SBPF v3 names a syscall in a call instruction. */
export function murmur3(text) {
  const bytes = Buffer.from(text);
  const mix = (k) => Math.imul(((k = Math.imul(k, 0xcc9e2d51)) << 15) | (k >>> 17), 0x1b873593);
  let h = 0;
  let i = 0;
  for (; i + 4 <= bytes.length; i += 4) {
    h ^= mix(bytes.readInt32LE(i));
    h = (Math.imul((h << 13) | (h >>> 19), 5) + 0xe6546b64) | 0;
  }
  if (i < bytes.length) h ^= mix(bytes.readUIntLE(i, bytes.length - i) | 0);
  h ^= bytes.length;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

/** The version a loader reads: e_flags, for an SBPF ELF of any version. */
export function sbpfVersion(elf) {
  if (elf.length < 64 || elf.readUInt32BE(0) !== 0x7f454c46) fail("not an ELF file");
  if (elf[4] !== 2 || elf[5] !== 1) fail("not a 64-bit little-endian ELF");
  if (elf.readUInt16LE(18) !== EM_BPF) fail(`e_machine is ${elf.readUInt16LE(18)}, not ${EM_BPF}`);
  return elf.readUInt32LE(48);
}

/**
 * The toolchain to record for a binary, read from the binary: evidence recovery
 * also describes releases built before SBPF v3, and must not credit them to
 * today's compiler.
 */
export function toolchainOf(elf) {
  const version = sbpfVersion(elf);
  if (version === 0) return V0_RELEASE_TOOLCHAIN;
  if (version !== REQUIRED_SBPF_VERSION) fail(`no recorded toolchain produces SBPF v${version}`);
  const { anchor, solana, cargoBuildSbf, platformTools, rustHost, rustSbf, sbpf } = REQUIRED_TOOLCHAIN;
  return { anchor, solana, cargoBuildSbf, platformTools, rustHost, rustSbf, sbpf };
}

export function checkSbpf(elf) {
  const version = sbpfVersion(elf);
  if (version !== REQUIRED_SBPF_VERSION) {
    fail(`SBPF v${version}; clusters with SIMD-0500 active accept only v${REQUIRED_SBPF_VERSION} for a deployment or upgrade`);
  }
  if (elf.readUInt16LE(16) !== ET_DYN) fail("not a shared object");

  const table = Number(elf.readBigUInt64LE(32));
  const count = elf.readUInt16LE(56);
  if (table + count * 56 > elf.length) fail("program header table is out of bounds");
  const load = [];
  for (let i = 0; i < count; i += 1) {
    const at = table + i * 56;
    if (elf.readUInt32LE(at) !== PT_LOAD) {
      if (elf.readUInt32LE(at) === 2) fail("has a dynamic segment; SBPF v3 has no load-time relocations");
      continue;
    }
    load.push({
      flags: elf.readUInt32LE(at + 4),
      offset: Number(elf.readBigUInt64LE(at + 8)),
      address: elf.readBigUInt64LE(at + 16),
      size: Number(elf.readBigUInt64LE(at + 32)),
    });
  }
  const [rodata, text] = load;
  if (load.length !== 2 || rodata.flags !== PF_R || rodata.address !== 0n || text.flags !== PF_X || text.address !== CODE_ADDRESS) {
    fail("segments are not the SBPF v3 layout of read-only data then code");
  }
  if (text.offset + text.size > elf.length || text.size === 0 || text.size % INSTRUCTION !== 0) fail("code segment is malformed");
  const entry = elf.readBigUInt64LE(24);
  if (entry < CODE_ADDRESS || entry >= CODE_ADDRESS + BigInt(text.size)) fail("entry point is outside the code segment");

  const names = new Map(ALLOWED_SYSCALLS.map((name) => [murmur3(name), name]));
  const syscalls = new Map();
  for (let at = text.offset; at < text.offset + text.size; at += INSTRUCTION) {
    if (elf[at] === 0x18) at += INSTRUCTION; // lddw spans two slots
    else if (elf[at] === 0x85 && elf[at + 1] >> 4 === 0) {
      const hash = elf.readUInt32LE(at + 4);
      const name = names.get(hash) ?? fail(`calls a syscall outside the allowlist: 0x${hash.toString(16)}`);
      syscalls.set(name, (syscalls.get(name) ?? 0) + 1);
    }
  }
  return { sbpfVersion: version, syscalls: [...syscalls.keys()].sort() };
}

function main(paths) {
  if (paths.length === 0) fail("usage: check-sbpf.mjs <program.so>...");
  let refused = false;
  for (const path of paths) {
    try {
      const elf = readFileSync(path);
      const { sbpfVersion: version } = checkSbpf(elf);
      console.log(`${basename(path)}: SBPF v${version}, ${elf.length} bytes, sha256 ${createHash("sha256").update(elf).digest("hex")}`);
    } catch (error) {
      refused = true;
      console.error(`REFUSED ${path}: ${error.message}`);
    }
  }
  if (refused) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    main(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
