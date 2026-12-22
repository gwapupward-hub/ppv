# LB-03: SBPF v3 compatibility and toolchain qualification

2026-12-22. Branch `claude/lockbox-lb03-sbpfv3`. Verdict and acceptance matrix:
[consolidated report](consolidated-report.md). Local validators and throwaway keys
only; public clusters were read, never written. **This is not a deployment
readiness claim.**

## Finding

Devnet has refused SBPF v0, v1 and v2 programs for deployments **and upgrades**
since slot 528,768,000 (2026-12-02). Every PPV build so far is v0, including the
LB-01/LB-02 candidate, so none could be deployed.

The same source and `Cargo.lock` build as SBPF v3 with a newer builder. No program
line, dependency, account layout, discriminator or IDL byte changed.

| Question | Evidence |
| --- | --- |
| Is SIMD-0500 active on devnet? | Yes. Gate `B8JJXCy5amZyWG9r7EnUYLwzXSXTxG7GZ1qZ1qggo83g` read at finalized commitment. The SIMD document still says "Idea"; the gate decides. |
| What enforces it? | Agave v4.5.2, `programs/bpf_loader/src/lib.rs`: deploy, upgrade and finalize. Buffer writes still succeed. |
| Do deployed v0 programs still run? | Yes. Execution is unaffected, so all three devnet programs keep working. |
| Mainnet? | **Not verified.** Mainnet RPC is not reachable from this session. |

## Compatibility matrix

| Builder | Format | New deployment or upgrade, gate active | Execution |
| --- | --- | --- | --- |
| Solana 1.18.17, platform-tools v1.41 (previous pin) | v0 | refused | works |
| cargo-build-sbf 4.6.0, platform-tools v1.42.1, `--arch v3` | v3 | accepted (Core only) | not regression tested |
| **cargo-build-sbf 4.6.0, platform-tools v1.58, `--arch v3` (pinned)** | v3 | accepted | full regression |

| Anchor CLI | Result |
| --- | --- |
| **0.30.1 (kept)** | works; same binaries as calling the builder directly |
| 0.30.3 | same binaries, but its IDL build fails on a pinned nightly |
| 0.31, 0.32, 1.x | not tested; a framework migration is a separate decision |

platform-tools v1.42.1 is the oldest version seen to produce loadable v3 here. It
is a lower bound, not a supported choice.

## Pins

`scripts/toolchain.env` is the only place versions are set.

| Tool | Version |
| --- | --- |
| Anchor CLI and `anchor-lang` | 0.30.1, unchanged |
| Agave CLI and validator | 4.5.2, checksum pinned |
| cargo-build-sbf | 4.6.0, installed with `--locked` |
| platform-tools | v1.58 (rustc 1.95.0-dev `1e20dd0d5`), checksum pinned |
| Host Rust, IDL nightly | 1.85.1, nightly-2024-06-15, unchanged |

The platform-tools and Agave checksums were computed from the official downloads;
upstream signatures were not checked.

## Artifacts at `ec8e1e8`

| Program | Bytes | Was (v0) | Binary SHA-256 | IDL |
| --- | --- | --- | --- | --- |
| `ppv_core` | 190,288 | 246,640 | `8690515ec7bf9d7014f5902092dc669d091f5a1a6ef6df56011266c09e4a1ae5` | unchanged |
| `ppv_commerce` | 215,160 | 300,416 | `84994967a83dbe4a2cbbc0a2a6e11063e56b5d62407fd848579356f893664092` | unchanged |
| `ppv_escrow` | 597,136 | 789,536 | `d1cbce5cb9348b87de9d4e7a373d886df4667b4e23fad1c84e4ea36a235c3833` | unchanged |

Clean builds at three different paths gave these exact bytes, all on one machine.
Bound to commit, compiler and lockfile in
[evidence/build-environment.json](evidence/build-environment.json).

Read from the binaries by `scripts/check-sbpf.mjs`: `e_flags` 3, read-only data at
0, code at `0x100000000`, no dynamic segment, 12 known syscalls and no others.
The builder prints "Invalid syscall code 131074" for Core and Escrow. That is a
false alarm: it matches bytes outside the code segment.

## Upgrade rehearsal

`scripts/rehearse-sbpfv3-upgrade.sh` loads devnet's exact binaries and all 93 real
PPV accounts on a local validator, creates more state with the old programs,
upgrades, and uses that state through the new ones. Two runs, 34 checks each, pass:
all three programs, and Escrow alone (the likely case, as only it changed).

* The 93 real accounts stay byte-identical, decode with the new IDL, and
  agreement addresses re-derive.
* Funded, disputed, milestone and half-signed v0 state completes on v3 with exact
  totals.
* OF-ESC-01 reproduces on the released bytes and is closed after the upgrade.
  RR13-001 stays closed.
* v0 upgrades are refused. With the gate switched off the same buffers are
  accepted, so the refusal is the gate's.
* **Rolling back to the released bytes is refused.**

Results: [evidence/sbpfv3-rehearsal.json](evidence/sbpfv3-rehearsal.json). The
local upgrade authority is a throwaway key, so the Squads path was not rehearsed.

## Regression at the v3 toolchain

All pass on the final harness or an earlier commit with identical program source.

| Check | Commit | Result |
| --- | --- | --- |
| Rust host tests, fmt; npm suites | `ec8e1e8`, HEAD | pass; 177, 50, 877 (1 skip), 4 |
| F1: deterministic validator suites (custody, MAEP, refunds, concurrency) | `0584007` | 162 of 162 |
| PR invariant tier, 3 seeds | `ec8e1e8` | pass, 3,763 operations |
| Release invariant tier, 5 seeds, 4 suites each | `0584007` | pass, 17,910 operations; floor 12,000 |
| Guard mutants | `ec8e1e8` | 45 of 45 caught; clean control passes |
| Host mutants | `94c5aa1` | 10 of 10 caught |
| Property mutants | `0584007` | 4 of 4 caught; the release tier is the clean control |
| Commerce localnet C01 to C04, web `2c78155` | `ec8e1e8` | pass |

Seeds, sequence counts and coverage minimums are unchanged, and the operation
counts equal the SBPF v0 run. Evidence:
[regression](evidence/sbpfv3-regression.txt), [mutations](evidence/sbpfv3-mutations.txt).

### Failures found

1. **F1 failed once at `ec8e1e8`: 161 passed, 1 failed.** A test helper asked the
   RPC for the time of a slot Agave had not indexed yet. The helper now reads the
   Clock sysvar, which is what the programs use. Fixed in `94c5aa1`, no retry added.
2. **A rebuilt Escrow IDL first came out as the released one.** I had shared a
   build directory with the old source. A clean build gave the expected IDL.
3. **Release seed 20260915 failed once at `ec8e1e8`** in the MAEP suite: after an
   accepted `settle`, the vault still read as full (E3). It is a test-side read
   race with Agave 4.5.2, not a program fault, on this evidence:
   * Agave takes "finalized" from one cache and serves "confirmed" reads from a
     bank that another thread advances later (`rpc/src/rpc.rs`,
     `get_transaction_status`).
   * Starving that thread gave 125 stale reads out of 406; the ones inspected came
     from a slot older than the confirmation. Waiting for the slot first gave none.
   * The same seed and actions passed three more times. All five seeds passed when
     replayed with slot recording: about 3,550 balance checks, no mismatch.
   * The original failure itself was not captured with slots, so the link to it is
     strong inference, not observation.
4. **A second race, found while testing that fix.** Anchor took the blockhash at
   "processed" but simulated at "confirmed", giving "Blockhash not found".

Both are fixed in `tests/harness/confirmed-reads.cjs`. It compares slots and aligns
commitments; it never retries on a balance or a refusal. With the thread starved,
the authorization property failed in both runs without it and passed in both with it (10 sequences,
too few for the coverage minimum, which was not claimed).

## CI and audit integrity

* All gates and release workflows build through `scripts/build-programs.sh`, which
  fails unless every binary passes `check-sbpf.mjs`. The upgrade verifier checks
  the candidate again.
* Evidence records take the toolchain from the binary, so recovering a v0 release
  is not credited to the new compiler.
* The two workflows that reproduce released v0 bytes keep Solana 1.18.17.
* The workflows were changed but **have not run on GitHub**: they trigger only on
  `main` and `feat/**`.
* Amendment: [A4](../security/rr13/22-amendment-A4.md).

## Other compatibility findings, not fixed here

* **The indexer and two scripts request transactions with
  `maxSupportedTransactionVersion: 0`.** SIMD-0385 (transaction v1) is marked
  activated. By the RPC contract, one v1 transaction touching a PPV account would
  make history replay fail at that point. Not reproduced here.
* A test fixture hard-codes the old rent rate (3,480 lamports per byte); devnet
  charges 2,575. Test only: no program or runtime script depends on it.

## Skills

* This repository's protocol skill: updated on the branch, new `references/sbpf.md`.
* The two shared plugin skills are not in this public repository. Their proposed
  versions were delivered separately and are **not installed**.
* SkillSpector: [evaluation](skillspector-evaluation.md).
