# Qualification history (LB-02, SBPF v0)

Kept from the LB-03 edition of the [consolidated report](consolidated-report.md).
These results are for superseded builds and support no claim about the current
candidate. LB-03's are in [lb03-sbpfv3-qualification.md](lb03-sbpfv3-qualification.md).

Superseded SBPF v0 builds at `a7eea7e`, kept because the results below name them:

| Program | Bytes | Binary SHA-256 | IDL SHA-256 |
| --- | --- | --- | --- |
| `ppv_escrow` | 789,536 | `5f06ca6406e6605f048b2c69e61c92fffe8a0c767d95fe6867fe0dd75005125f` | `626b3d2155770e7da4cdbd2c3bda13ab0bd93186148afdddb4473d31f4043365` |
| `ppv_core` | 246,640 | `91f95db4…`, same as deployed | `e645f974…`, same as deployed |
| `ppv_commerce` | 300,416 | `c59e208c…`, same as deployed | `bd0523c1…`, same as deployed |

No `solana program extend` is needed: devnet resizes the program on upgrade.

## Test and mutation evidence (SBPF v0 build)

The v3 toolchain was qualified again from the start; see the
[LB-03 report](lb03-sbpfv3-qualification.md#regression-at-the-v3-toolchain).

| Check at `a7eea7e` | Result |
| --- | --- |
| Main validator suite | 162 pass |
| Protocol invariants, 3 seeds | pass, 3,763 operations |
| Authorization, 3 seeds | pass, 2,113 actions |
| MAEP, 3 seeds | pass, 977 actions |
| Proof lifecycle, 3 seeds | pass, 2,128 actions |
| New guard mutants | 45 of 45 caught, clean baseline |
| Commerce localnet C01 to C04 | pass |
| F1 gate | pass |
| `npm test` (with the later SDK fix) | 177, 50, 867 (1 skip), 4 pass |
| Rust host tests, fmt | pass |
| Host mutants, at `b8d4a97` | 10 of 10 caught |
| PR invariant tier, at `c3960a5` | pass, 3 seeds |
| PR invariant tier, final gate script `0cf9496` | pass, 3 seeds, 3,763 operations |
| Release invariant tier | pass on all 5 seeds and all 4 suites, 17,910 protocol operations (floor 12,000) |
| Property mutants, at `d14f1ca` | 4 of 4 caught, clean rerun green |

The release tier was run in parts. Every suite passed at `0cf9496` on every seed,
except proof-lifecycle and the protocol suite on seed 20260916. After the generator
fix `7ee4fd2`, proof-lifecycle passed on all five seeds and the protocol suite on
20260916. One of those runs (20260914) first died in the deploy tool before any test
and was rerun. Details: [evidence/release-tier.txt](evidence/release-tier.txt).

### Failures found while qualifying

1. **PR invariant tier, seed 20260914, failed at `a7eea7e`.** Every invariant
   held on all three seeds. The MAEP suite missed one coverage floor: on that seed
   alone it never paid out a milestone. My earlier run passed because it added up
   three seeds; the gate checks each one. Fixed in `c3960a5` by generating more
   full milestone paths and 64 sequences instead of 40. No floor was lowered.
2. **Release tier, seed 20260915, failed at `c3960a5`** the same way: the
   authorization suite never offered the wrong evidence at payout. Replaying the
   generator showed this was no unlucky seed: about 40% of arbitrary seeds missed a
   floor. After `953efb3` it is about 1%, and none of the five gate seeds. No
   invariant was violated and no floor was lowered.
3. **Both older mutation scripts refused to run.** Four of 14 patterns named code
   that changed with buyer approval and expiry. Fixed in `b8d4a97`; each still
   removes the same guard.

4. **The property mutation script's clean rerun failed** with "Blockhash not
   found", though its mutants were caught. My new randomized suites had joined
   its run and exhausted the single validator. It is pinned again to the protocol
   suite, the only one it matched on `main`.

5. **Release tier, seed 20260912, failed at `953efb3`** when a legal `cancel` came
   back "Blockhash not found" with an empty log. It never reached the program: the
   seed's validator was already spent by my new suites. The gate now gives every
   suite its own validator. No retry was added, and seeds, sequences and floors are
   unchanged.

6. **Release tier, seed 20260916, failed at `0cf9496`:** the proof-lifecycle suite
   never paid a tranche on cited evidence. Same cause as 1 and 2. Replayed over
   2,000 seeds, it missed a floor on 17% before the fix and 2% after, none of them
   gate seeds. No floor was lowered.

7. **This candidate cannot be deployed to devnet as built.** It targets SBPF v0,
   which devnet has refused for deployments and upgrades since 2026-12-02
   (SIMD-0500). Fixed by LB-03.

Program source is identical at `a7eea7e` and every later commit on the branch.

All local, on ephemeral validators and identities. Raw summaries:
[evidence/](evidence/). Added since the baseline: `tests/authorization.ts`,
`tests/maep.ts`, two randomized suites, `tests/harness/`. No coverage floor was
lowered. Existing tests were changed where the approved rules require it
(approval before settle, terms before funding).
