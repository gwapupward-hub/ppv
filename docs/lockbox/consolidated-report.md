# Operation FINALITY: consolidated LB-01, LB-02 and LB-03 report

2026-12-22. One report for FINALITY, FORTRESS A2 and LOCKBOX. Nothing was merged,
deployed, upgraded, signed on a public cluster, transferred or activated. No pull
request. Public clusters were read only.

## Bottom line

* **OF-ESC-01 and OF-ESC-02 are fixed in source, not on chain.** Both stay open
  until reviewed and deployed.
* **MAEP and permissionless expiry are implemented.** Funds for work never
  marked delivered, and not disputed before the deadline, return to the buyer
  without PPV's help. A false delivery claim blocks that.
* **Delivered work with a silent buyer can still lock funds indefinitely.** That
  needs a founder decision.
* **Devnet refuses every PPV binary built before LB-03** (SBPF v0). The same
  source now builds as SBPF v3, and the upgrade was rehearsed locally. An upgrade
  can no longer be rolled back to the released bytes.
* **PF-05: not ready.**

## Acceptance matrix

| Gate | Status | Note |
| --- | --- | --- |
| Baselines, ancestry and artifact integrity | PASS | 5fc82e8 is an ancestor; e70a732 and `main` share `af96838`; original manifest, A1 and prototype patch unchanged; e70a732 referenced, not merged |
| Reconciled decision register | PARTIAL | LOCK-FD06 to 14 texts not available |
| **LB-01** buyer-authorized settlement (D1 to D5) | PASS | in source; local evidence only |
| RR13-001 and prior guarantees preserved | PASS | proof-lifecycle and protocol suites pass at the release tier; local evidence only |
| **LB-02A** MAEP | PASS | implemented; review period records only |
| **LB-02B** permissionless expiry | PASS | keeper designed, not built |
| **LB-02C** threat model and adversarial tests | PARTIAL | congestion not simulated |
| Bounded resolution for buyer silence | PARTIAL | options qualified; no decision, nothing implemented; funds can lock indefinitely |
| **LB-02D** governance | FAIL | Escrow is 2 of 3, shared signer, no time lock |
| **LB-02E** upgrade security | PARTIAL | procedure written; verifier never run on GitHub and does not enforce the target |
| Emergency ingress pause | BLOCKED | needs a new authority |
| Deterministic, randomized and invariant suites | PASS | release tier assembled from seed-and-suite runs, not one uninterrupted run |
| Mutation qualification | PASS | new guards 45 of 45, host 10 of 10, property 4 of 4 caught |
| Deadline boundary and concurrency tests | PASS | exact boundary in Rust tests; races on a local validator |
| SDK and IDL compatibility | PARTIAL | SDK, indexer, scripts done; web app and devnet custody script not |
| Commerce localnet C01 to C04 | PASS | web `2c78155` against the candidate |
| Reproducible build | PASS | SBPF v3: clean builds at three paths identical, one machine |
| **LB-03A** SIMD-0500 on devnet | PASS | gate read on chain, enforcement read in Agave source; mainnet not checked |
| **LB-03B** toolchain pins and v3 binaries | PASS | source, lockfile and IDLs unchanged |
| **LB-03C** deployment and upgrade rehearsal | PASS | local, from devnet's exact bytes and accounts; Squads path not rehearsed |
| **LB-03D** regression on the v3 toolchain | PASS | F1 162/162, both invariant tiers, 59 mutants caught, Commerce C01 to C04; one release seed failed once on a test read race, fixed, whole tier rerun |
| **LB-03E** CI checks and amendment A4 | PARTIAL | written and tested locally; never run on GitHub |
| **LB-03F** skill updates and SkillSpector | PARTIAL | prepared; plugin updates not installed; human review pending |
| Hosted CI on the candidate | BLOCKED | workflows trigger only on `main` and `feat/**` |
| Amendments A2, A3 and A4 | PASS | proposed, not a re-freeze |
| Internal independent review (VERDICT) | PARTIAL | one AI reviewer in this session, twice, by reading; found real defects, now fixed. Not an external audit |
| External security review, legal | BLOCKED | not engaged |
| Ownership of `9D2J…` | BLOCKED | founder confirmation |
| Dependency security (RR13-002) | BLOCKED | advisory data not readable from this session |

## Commits and candidate

| Ref | Content |
| --- | --- |
| `af96838` | `main` |
| `e574c695` | frozen RR-13 target (unchanged) |
| `5fc82e8` on `claude/nifty-wright-g2f24i` | FINALITY baseline |
| `e70a732` on `fortress/ft-00-governance` | FORTRESS decision register |
| `36c0656` on `claude/lockbox-lb01-lb02` | LB-01 and LB-02 |
| `a7eea7e` | review fixes: **candidate program source** |
| `ec8e1e8` on `claude/lockbox-lb03-sbpfv3` | SBPF v3 toolchain: **candidate binaries** |
| `94c5aa1` | test-helper fix, Escrow-only rehearsal |
| `0584007` | test read-race fix: **final test harness** |
| later commits | documents and evidence; no program change since `a7eea7e` |

The binaries to review are the SBPF v3 ones:

| Program | Bytes | Binary SHA-256 |
| --- | --- | --- |
| `ppv_escrow` | 597,136 | `d1cbce5cb9348b87de9d4e7a373d886df4667b4e23fad1c84e4ea36a235c3833` |
| `ppv_core` | 190,288 | `8690515ec7bf9d7014f5902092dc669d091f5a1a6ef6df56011266c09e4a1ae5` |
| `ppv_commerce` | 215,160 | `84994967a83dbe4a2cbbc0a2a6e11063e56b5d62407fd848579356f893664092` |

Core and Commerce source is unchanged since release, so only Escrow needs an
upgrade. Details: [LB-03 report](lb03-sbpfv3-qualification.md).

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

## Deliverables

| Item | Where |
| --- | --- |
| Decision register | [founder-decision-register.md](founder-decision-register.md) |
| MAEP specification | [maep-specification.md](maep-specification.md) |
| Economic security analysis | [economic-security-analysis.md](economic-security-analysis.md) |
| Governance qualification | [governance-qualification.md](governance-qualification.md) |
| `9D2J…` record | [devnet-program-9D2J.md](devnet-program-9D2J.md) |
| Upgrade runbook | [../ppv-escrow-upgrade-runbook.md](../ppv-escrow-upgrade-runbook.md) |
| Amendments | [A2](../security/rr13/20-amendment-A2.md), [A3](../security/rr13/21-amendment-A3.md), [A4](../security/rr13/22-amendment-A4.md) |
| SBPF v3 qualification | [lb03-sbpfv3-qualification.md](lb03-sbpfv3-qualification.md) |
| Earlier PF-00R to PF-04 results | [../finality/operation-finality-report.md](../finality/operation-finality-report.md) |

## Blockers and residual risks

1. **Funds can lock indefinitely:** silent buyer, delivery claim with nothing
   delivered, empty tranche submission, or an in-time dispute.
2. **Governance** does not meet the approved target.
3. **No external review.** Custody code changed substantially.
4. **Web app** still uses the old settlement interface.
5. **`devnet-escrow-custody.mjs`** cannot run, so no target-cluster evidence can
   be produced.
6. **Deployed devnet Escrow** still has OF-ESC-01 and RR13-001.
7. **Unfunded v1 agreements** could no longer be funded after an upgrade.
8. **No rollback** to the released Escrow bytes on devnet, and mainnet's SBPF rule
   is unverified.
9. **The indexer cannot read v1 transactions**, so one could stop history replay.
10. **GitHub reports 16 open dependency vulnerabilities** on `main` (5 high); the
   alerts could not be read from this session.

## Founder decisions

FD-LB-01 to FD-LB-14, in the [register](founder-decision-register.md#open-decisions).

## Independent review readiness

**PARTIAL.** A reviewer has the source commit, specification, threat analysis,
tests, mutation runner and amendments. Settle FD-LB-01, 02 and 05 first: each
changes the program, and reviewing before them likely means reviewing twice.

## PF-05 recommendation

**Not ready. Do not upgrade or activate Escrow.** Order: decide buyer silence and
dispute resolution; implement and requalify; update the web app and custody script; engage an
external reviewer; put the custody set, time lock and CI in place; then ask for
a devnet upgrade.
