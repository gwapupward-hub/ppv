# SBPF versions and deployability

Checked 2026-12-22. Recheck activation on the target cluster before relying on it.

## Two different questions

| Question | Answer |
| --- | --- |
| Does a deployed v0 program still run? | Yes. SIMD-0500 does not touch execution. |
| Can v0, v1 or v2 bytes be deployed or upgraded to? | Not where SIMD-0500 is active. Only v3. |

Writing, extending and closing buffers still works, so a wrong artifact is found only at the deploy or upgrade instruction, after the fee and any multisig approvals.

## Check the cluster, not the document

- Gate: `B8JJXCy5amZyWG9r7EnUYLwzXSXTxG7GZ1qZ1qggo83g`. `solana feature status <gate> -u <cluster>`.
- Devnet: active since slot 528768000 (epoch 1224). The SIMD file still says "Idea": activation evidence is the gate account, not the proposal status.
- Mainnet: not checked here. Do not assume either way.

## Build and prove it

1. `anchor build -- --arch v3 --tools-version <pinned>`, or `cargo-build-sbf --arch v3 --tools-version <pinned>`. Extra arguments reach cargo-build-sbf after `--`.
2. Read the binary: `e_flags` (u32 at offset 48) is 3, no dynamic segment, a read-only segment at 0 and code at 0x100000000, and only known syscalls. In v3 a syscall is `call` with src 0 and a murmur3 hash.
3. Scan calls in the code segment only. cargo-build-sbf 4.6.0 can print "Invalid syscall code" for bytes that are not calls.
4. Two clean builds at different paths, compared by hash. Record compiler, platform-tools, builder and source commit with the hash.
5. Load it on a local validator with the gate active, then repeat with the gate off as a control.

A clean compile is not deployability, and deployability is not readiness.

## Known-good and known-bad combinations (tested on one Anchor 0.30.1 workspace)

| Combination | Result |
| --- | --- |
| Anchor 0.30.1, cargo-build-sbf 4.6.0, platform-tools v1.58, Agave 4.5.2 | v3, no source or lockfile change |
| platform-tools v1.42 with `--arch v3` | v3 and loads; not regression tested |
| Solana 1.18.17 with its own builder | v0 only |
| Anchor CLI 0.30.3 with RUSTUP_TOOLCHAIN set | IDL build fails |

Set `[toolchain] solana_version` in Anchor.toml to the installed CLI, or Anchor tries to switch it.

## Upgrades and rollback

- SIMD-0433, where active, makes an upgrade resize ProgramData to the new binary. The buffer must hold the extra rent.
- **That resize is capped at 10,240 bytes when a multisig runs the upgrade**, because the loader is then called from another program. A larger step fails with "Failed to reallocate account data" at execution, after the votes and the time lock. Run `solana program extend` first: it needs no authority, leaves the running bytes alone, and moves the recorded deployment slot.
- SIMD-0685 removes ExtendProgram. It was inactive on devnet on 2026-12-22, but a new local validator turns it on, so rehearse with the cluster's gates (`--deactivate-feature`). Once it is active on the cluster, a multisig upgrade can grow a program by at most 10,240 bytes at a time.
- Released v0 bytes cannot be redeployed. A rollback is a v3 rebuild of the old source: new bytes, new hash, new approval. Decide this before upgrading.
- Upgrade one program at a time in a rehearsal too: a v3 program and its v0 neighbours will run together.
- Rehearse with the cluster's exact binaries and accounts, loaded locally under a throwaway authority.
