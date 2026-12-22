# Operation FINALITY: consolidated report, LB-01 to LB-04

2026-12-22. One report for FINALITY, FORTRESS and LOCKBOX. Nothing was merged,
deployed, upgraded, signed on a public cluster, transferred or activated. No pull
request. Public clusters were read only.

## Bottom line

* **A silent buyer no longer locks the money, if both parties agreed to a release**
  before funding. Any wallet can then pay the seller after a review of at least 72
  hours. Without that agreement, silence still locks it.
* **Disputes still can.** A proposal is ready; it needs your separate approval.
* **The planned multisig upgrade would have failed after its full waiting period.**
  Found by rehearsing the real path. The fix is one extra step before proposing.
* **An independent AI read of the new custody code found two gaps**, now fixed. It is
  not an external audit.
* **Nothing is fixed on chain.** Devnet's Escrow still has OF-ESC-01 and RR13-001.
* **PF-05: not ready.**

## Candidate

Program source at `efa7c72605b8da3ac4a18c74edf5d453b804aa44` on
`claude/lockbox-lb04-closure`. Later commits change documents and evidence only.

| Program | Bytes | Binary SHA-256 | IDL SHA-256 |
| --- | --- | --- | --- |
| `ppv_escrow` | 672,696 | `6b33950612db0a36e01bbfd65cffa8b85c0c72009522afd0d917f8fa9b7bf576` | `37e99133cf6854672fa365697428d64ee5cb4a2733d997b3c7ba72200fa512b7` |
| `ppv_core` | 190,288 | `8690515ec7bf9d7014f5902092dc669d091f5a1a6ef6df56011266c09e4a1ae5` | `e645f974739868f8c793b29ab1be9bd654bfe4fc1d95b0e35895cd51018c093f` |
| `ppv_commerce` | 215,160 | `84994967a83dbe4a2cbbc0a2a6e11063e56b5d62407fd848579356f893664092` | `bd0523c1c8b14be040970cf462e6903420ae4a74c2bbb07aebb106e7be081d4b` |
| Escrow recovery build | 648,704 | `270eb3dde1dc8541a5ea68e5c1e4620f97652eca9b021995dc80d510dc9387f7` | not separate |

Core and Commerce are unchanged from LB-03, so only Escrow needs an upgrade.

## Acceptance matrix

Every PASS is local or GitHub-hosted evidence, never evidence from a public cluster.

| Gate | Status | Note |
| --- | --- | --- |
| **LB-04A** conditional settlement | PASS | in source; opt-in, both sign, evidence-bound, fixed payee and amount, once |
| **LB-04B** dispute and abandonment cases | PARTIAL | every listed case tested; mutual split, resolver and fallback exist only as a model and a proposal |
| **LB-04C** indexer versions, replay, checkpoints | PASS | failure reproduced and fixed on a real validator |
| **LB-04D** SDK, scripts, receipts, GwapScore events | PASS | custody script run on localnet: 10 scenarios, 56 refusals; it still refuses devnet |
| **LB-04D** GwapSpot web app | PARTIAL | read model patched and tested, not merged; it has no Escrow transaction screens. Escrow stays read-only |
| **LB-04E** hosted CI on the isolated branch | PASS | [all 14 jobs](evidence/lb04-hosted.txt) at the candidate commit |
| **LB-04E** independent build | PASS | GitHub's machine and mine produced identical binaries and IDLs |
| **LB-04E** RR13-002 | PARTIAL | classified as tooling only; your acceptance pending; GitHub's own alert list not readable here |
| **LB-04E** SkillSpector 2.14.0 | PARTIAL | proposed skills SAFE; this repository's skill CAUTION, needs a person |
| **LB-04F** multisig, 48 and 72 hour lock, execution path | PASS | rehearsed locally with the exact Squads program from devnet |
| **LB-04F** governance actually in place | FAIL | Escrow is 2 of 3, shared signer, no time lock |
| **LB-04F** recovery build, fix-forward, incidents | PASS | rehearsed locally |
| **LB-04F** ingress-only pause | PARTIAL | designed; not built, needs a new authority |
| **LB-04F** devnet feature gates | PASS | read on chain, finalized |
| Mainnet feature gates | BLOCKED | RPC not reachable from here |
| **LB-04G** F1 | PASS | 163 on a validator and 52 in process |
| **LB-04G** PR and release invariant tiers | PASS | 3,763 and 17,910 operations; no floor lowered |
| **LB-04G** custody, authorization, proof, MAEP, release properties | PASS | part of both tiers, every seed |
| **LB-04G** concurrency | PASS | races on a local validator; exact-second boundaries in process |
| **LB-04G** mutants | PASS | 82 of 82 guards, 10 of 10 host, 4 of 4 property; clean controls pass |
| **LB-04G** Commerce C01 to C04 | PASS | run before the last Escrow fix, against the same Core and Commerce bytes |
| **LB-04G** upgrade rehearsal | PASS | from devnet's exact bytes and 93 real accounts, 35 checks each for candidate and recovery build |
| **LB-04H** skills | PARTIAL | corrected and packaged; not published; your review pending |
| Amendments A1 to A5 | PASS | prepared; none accepted; original target untouched |
| Decision register | BLOCKED | LOCK-FD06 to 14 texts missing; everything else mapped |
| Independent evaluation (VERDICT) | PARTIAL | one AI reviewer that implemented nothing. Not an external audit |
| External security audit, legal review | BLOCKED | not engaged |
| Ownership of `9D2J…` | BLOCKED | your confirmation |

Guards count as caught when their own fixed test fails. The randomized suite was also run
against the 36 conditional-settlement guards and noticed 17: it is a second net, not the
first.

## What was found on the way

1. **Multisig growth limit.** See above and
   [governance](governance-qualification.md#finding-the-upgrade-would-have-failed-after-the-full-wait).
2. **Indexer stopped at version 1 transactions.** Reproduced on a real validator: asking
   for version 0 is refused. Fixed; anything it cannot read now stops the replay instead
   of leaving a hole.
3. **F1 failed on GitHub at `5267286`.** A test expected one event in a delivery and there
   are now three. A stale expectation, not a program fault. My local runs had not
   included that suite after the change. Corrected to name all three.
4. **Review finding: dead evidence.** A delivery whose evidence was rejected or withdrawn
   could not be released, and after the review the buyer could not object either.
   Proved, fixed, five new guards.
5. **Review finding: late tranches.** A seller's acceptance signed on an unfinished
   schedule could land on a longer one. Proved, fixed, one new guard.
   The same reviewer then tried to break both fixes, including 150 random cases around
   the review deadline, and could not. It left three low or informational notes, now in
   the specification and the economic analysis.
6. **Review findings left for you:** tokens whose issuer can freeze the vault
   (FD-LB-19), and rejected tranches that can be delivered again without limit (FD-LB-18).
7. **Review findings left as designed:** settling an approved tranche without citing
   evidence clears its proof field, so an uncited payment never looks proof-backed
   (RR13-001); the approval event keeps it. A party may settle to any account the
   recipient owns.

## Where everything is

| Item | Document |
| --- | --- |
| Decisions | [founder-decision-register.md](founder-decision-register.md) |
| Protocol | [maep-specification.md](maep-specification.md) |
| Economic security | [economic-security-analysis.md](economic-security-analysis.md) |
| Dispute policy, for approval | [dispute-policy-proposal.md](dispute-policy-proposal.md) |
| Governance, pause design | [governance-qualification.md](governance-qualification.md) |
| Recovery and incidents | [recovery-package.md](recovery-package.md) |
| Upgrade | [../ppv-escrow-upgrade-runbook.md](../ppv-escrow-upgrade-runbook.md) |
| Audit amendments | [A2](../security/rr13/20-amendment-A2.md), [A3](../security/rr13/21-amendment-A3.md), [A4](../security/rr13/22-amendment-A4.md), [A5](../security/rr13/24-amendment-A5.md), all proposed |
| Dependencies | [RR13-002](../security/rr13/23-rr13-002-classification.md) |
| Skills | [skillspector-evaluation.md](skillspector-evaluation.md) |
| Web patches | [0001](../finality/patches/gwapspot-web-0001-gns-parity.patch), then [0002](patches/gwapspot-web-0002-escrow-read-model.patch) |
| Test evidence | [evidence/](evidence/), `lb04-*` |
| Earlier results | [LB-03](lb03-sbpfv3-qualification.md), [LB-02](qualification-history.md), [PF-00R to PF-04](../finality/operation-finality-report.md) |

## Remaining blockers

1. **External security audit and legal review.** Not engaged.
2. **Governance.** The real Escrow multisig is 2 of 3, shares a signer with Core and
   Commerce, and has no time lock.
3. **Disputes can lock funds** for good (FD-LB-02).
4. **No emergency stop for new deposits** during the upgrade waiting period (FD-LB-03).
5. **LOCK-FD06 to 14 texts** are not available here (FD-LB-10).
6. **SIMD-0685** will remove the step the upgrade depends on, on a date nobody here
   controls (FD-LB-17).
7. **Mainnet** SBPF rules and feature gates were not checked; its RPC is not reachable
   from here.
8. **Web app.** The patch is not in its repository. It only reads Escrow: there is no
   screen to approve, deliver or dispute.

## Independent review readiness

**Ready to prepare, not ready to start.** Source, specification, threat analysis, tests,
mutants, reproducible hashes and amendments are in place. Settle FD-LB-02, 03, 15, 18
and 19 first: each would change the custody program or what the auditor should assume.

## PF-05 recommendation

**Not ready. Do not upgrade or activate Escrow.** In order: settle those decisions;
external audit of the resulting commit; put the approved custody signers and time lock in
place; then ask for a devnet upgrade.
