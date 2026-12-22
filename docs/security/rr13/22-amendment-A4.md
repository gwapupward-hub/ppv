# RR-13 amendment A4: SBPF v3 toolchain and artifacts (LB-03)

**Status: PROPOSED, 2026-12-22. Not a re-freeze. Not independently audited.**

## Preserved

Frozen target `e574c69570979081e34e0358673c62f87ba9220d`, `MANIFEST.sha256`,
`MANIFEST-A1.sha256` and `MANIFEST-A3.sha256` are unchanged. A3 describes the
source tree at `a7eea7e` and later documents; it is not expected to match this branch.

## Change (invalidating: compiled artifacts)

Program source, manifests of the programs and `Cargo.lock` are identical to
`a7eea7e`. Everything compiled from them is new.

| Item | Before | After |
| --- | --- | --- |
| Program format | SBPF v0 | SBPF v3 |
| Compiler | rustc 1.75, platform-tools v1.41 | rustc 1.95, platform-tools v1.58 |
| Builder | cargo-build-sbf from Solana 1.18.17 | cargo-build-sbf 4.6.0 |
| Local validator and CLI | 1.18.17 | 4.5.2 |
| `ppv_escrow` binary | `5f06ca64…` | `d1cbce5c…` |
| IDLs | | byte-identical |

Any conclusion a reviewer drew from v0 bytecode, compute use or binary size does
not carry over. Conclusions from source do, subject to A2 and A3 being unreviewed.

## What a reviewer should challenge

1. A compiler 20 releases newer produces the custody program. The evidence is
   behavioural (regression, mutation, rehearsal), not a bytecode comparison.
2. `scripts/check-sbpf.mjs` and its syscall allowlist are new and gate releases.
3. `scripts/toolchain.env` now decides what every release is built with.
4. Rollback to the released bytes is no longer possible on devnet.
5. Test helpers now take chain time from the Clock sysvar.
6. `tests/harness/confirmed-reads.cjs` changes how every validator test confirms a
   transaction. It must never be able to hide a wrong balance.

## Inventory

`MANIFEST-A4.sha256`: the paths of `MANIFEST-A3.sha256` plus the new build,
check and rehearsal files, as they are with this amendment. Not an attestation.

Evidence: [LB-03 report](../../lockbox/lb03-sbpfv3-qualification.md).
