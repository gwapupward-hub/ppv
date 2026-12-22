# Operation FINALITY: consolidated LB-01 and LB-02 report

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
* **PF-05: not ready.**

## Acceptance matrix

| Gate | Status | Note |
| --- | --- | --- |
| Baselines, ancestry and artifact integrity | PASS | 5fc82e8 is an ancestor; e70a732 and `main` share `af96838`; original manifest, A1 and prototype patch unchanged; e70a732 referenced, not merged |
| Reconciled decision register | PARTIAL | LOCK-FD06 to 14 texts not available |
| **LB-01** buyer-authorized settlement (D1 to D5) | PASS | in source; local evidence only |
| RR13-001 and prior guarantees preserved | PARTIAL | proof-lifecycle and protocol suites pass; release tiers still running |
| **LB-02A** MAEP | PASS | implemented; review period records only |
| **LB-02B** permissionless expiry | PASS | keeper designed, not built |
| **LB-02C** threat model and adversarial tests | PARTIAL | congestion not simulated |
| Bounded resolution for buyer silence | PARTIAL | options qualified; no decision, nothing implemented; funds can lock indefinitely |
| **LB-02D** governance | FAIL | Escrow is 2 of 3, shared signer, no time lock |
| **LB-02E** upgrade security | PARTIAL | procedure written; verifier never run on GitHub and does not enforce the target |
| Emergency ingress pause | BLOCKED | needs a new authority |
| Deterministic, randomized and invariant suites | PARTIAL | all pass so far; release tiers still running |
| Mutation qualification | PARTIAL | new guards 45 of 45 and host 10 of 10 caught; property mutants still running |
| Deadline boundary and concurrency tests | PASS | exact boundary in Rust tests; races on a local validator |
| SDK and IDL compatibility | PARTIAL | SDK, indexer, scripts done; web app and devnet custody script not |
| Commerce localnet C01 to C04 | PASS | web `2c78155` against the candidate |
| Reproducible build | PASS | two clean builds identical; Core and Commerce equal the deployed binaries; one machine |
| Hosted CI on the candidate | BLOCKED | workflows trigger only on `main` and `feat/**` |
| Amendments A2 and A3 | PASS | proposed, not a re-freeze |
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
| later commits | one SDK reporting fix, documents, evidence; no program change |

Two clean builds at `a7eea7e`, at the CI runner's paths, are identical:

| Program | Bytes | Binary SHA-256 | IDL SHA-256 |
| --- | --- | --- | --- |
| `ppv_escrow` | 789,536 | `5f06ca6406e6605f048b2c69e61c92fffe8a0c767d95fe6867fe0dd75005125f` | `626b3d2155770e7da4cdbd2c3bda13ab0bd93186148afdddb4473d31f4043365` |
| `ppv_core` | 246,640 | `91f95db4…`, same as deployed | `e645f974…`, same as deployed |
| `ppv_commerce` | 300,416 | `c59e208c…`, same as deployed | `bd0523c1…`, same as deployed |

The Escrow upgrade would need `solana program extend` by 201,800 bytes.

## Test and mutation evidence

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
| Release invariant tier, property mutants | **pending** |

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
| Amendments | [A2](../security/rr13/20-amendment-A2.md), [A3](../security/rr13/21-amendment-A3.md) |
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
8. **GitHub reports 16 open dependency vulnerabilities** on `main` (5 high); the
   alerts could not be read from this session.

## Founder decisions

FD-LB-01 to FD-LB-10, in the [register](founder-decision-register.md#open-decisions).

## Independent review readiness

**PARTIAL.** A reviewer has the source commit, specification, threat analysis,
tests, mutation runner and amendments. Settle FD-LB-01, 02 and 05 first: each
changes the program, and reviewing before them likely means reviewing twice.

## PF-05 recommendation

**Not ready. Do not upgrade or activate Escrow.** Order: decide buyer silence and
dispute resolution; implement; update the web app and custody script; engage an
external reviewer; put the custody set, time lock and CI in place; then ask for
a devnet upgrade.
