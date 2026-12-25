# Operation FINALITY: consolidated report, LB-01 to LB-05

> **Record of 2026-12-23, amendment A6.** The current candidate is that of LB-06:
> [final seal](lb06-final-seal.md), [remediation](lb06-remediation-report.md),
> [blockers](blocker-register.md). Hashes, counts and open decisions below are A6's.

2026-12-23. One report for FINALITY, FORTRESS and LOCKBOX. Nothing was merged,
deployed, upgraded, signed on a public cluster, transferred or activated. No pull
request. Public clusters were read only. The protocol is under a
[feature freeze](../audit/feature-freeze.md).

## Bottom line

* **The five approved decisions are built**: a dispute division both parties sign, a
  72-hour emergency stop for new deposits, a limit on redeliveries, a 72-hour minimum
  review, and USDC as the only listed token.
* **The candidate can go to an external auditor.** None is engaged. The independent AI
  reviewer said **go, with conditions**, for that step only: not for deployment or real
  money. Its condition on you is to decide FD-LB-24 and FD-LB-25.
* **A dispute can still lock money for good** if one side refuses every way out. Ending
  that needs a resolver, which stays deferred until legal review.
* **Nothing is fixed on chain.** Devnet's Escrow still has OF-ESC-01 and RR13-001.
* **PF-05: not ready.**

## Candidate

Commit for the auditor: `30e7707303b532d597e9ac3a77a751a425d746aa` on
`claude/lockbox-lb05-preaudit`. Program source is unchanged since `dc908edd9a7f82c330d870c94beca707f53328a0`;
later commits up to that one changed the SDK, a script and tests. Everything after it is
documents and evidence only.

| Program | Bytes | Binary SHA-256 | IDL SHA-256 |
| --- | --- | --- | --- |
| `ppv_escrow` | 791,648 | `4ebb77a695dcbdd7f05334446d40e5521d577c8db2f5cdaca42383beb76879f7` | `4682ad4215935dccffc608b2d1b1810250dc9cb10d71a1346afa8d63e158d06c` |
| `ppv_core` | 190,288 | `8690515ec7bf9d7014f5902092dc669d091f5a1a6ef6df56011266c09e4a1ae5` | `e645f974739868f8c793b29ab1be9bd654bfe4fc1d95b0e35895cd51018c093f` |
| `ppv_commerce` | 215,160 | `84994967a83dbe4a2cbbc0a2a6e11063e56b5d62407fd848579356f893664092` | `bd0523c1c8b14be040970cf462e6903420ae4a74c2bbb07aebb106e7be081d4b` |
| Escrow recovery build | 768,352 | `9e61b0207cf09d010a9f6bb83526d41b345eed14bc8862b2960ba0c47f24c812` | not separate |

Core and Commerce are unchanged since LB-03, so only Escrow needs an upgrade.

## Acceptance matrix

Every PASS is local or GitHub-hosted evidence, never evidence from a public cluster.

| Gate | Status | Note |
| --- | --- | --- |
| **LB-05** division both parties sign (FD-LB-02) | PASS | both signatures, exact sum, both sides get something |
| **LB-05** redelivery window and limit (FD-LB-18) | PARTIAL | works as approved and qualified, not activated; late rejections await FD-LB-24 to 26 |
| **LB-05** ingress-only pause (FD-LB-03) | PASS | in source; no key named, no account on any cluster |
| **LB-05** 72-hour minimum review (FD-LB-15) | PASS | enforced by the program before any automatic payment; not for milestone contracts without one (FD-LB-26) |
| **LB-05** listed tokens (FD-LB-19) | PARTIAL | an SDK rule and list; no web screen uses it yet, and other software can bypass it |
| **LB-05** external audit package, A6, feature freeze | PASS | prepared; A6 not accepted |
| **LB-05** legal-review brief | PASS | written by engineers; the review itself is BLOCKED below |
| **LB-05** commission text | BLOCKED | never received; built from your approvals, as you chose |
| **LB-01, 02, 04A** buyer approval, deadlines, release after review | PASS | requalified |
| **LB-04B** dispute and abandonment | PARTIAL | division built; no resolver, no fallback |
| **LB-04C** indexer versions, replay, checkpoints | PASS | requalified |
| **LB-04D** SDK, scripts, receipts, GwapScore events | PASS | custody script on localnet: 11 scenarios, 62 refusals; it still refuses devnet |
| **LB-04D** GwapSpot web app | PARTIAL | reads LB-04 state; not merged, knows nothing of LB-05 and has no Escrow transaction screens |
| Hosted CI on the exact commit | PASS | `30e7707`: [all 14 jobs](evidence/lb05-hosted.txt) |
| Independent build | PASS | same Escrow bytes on GitHub's machine, mine and in the reviewer's rebuild |
| F1 | PASS | 163 on a validator and 52 in process |
| PR and release invariant tiers | PASS | 3,763 and 17,910 operations; no floor lowered |
| Removed guards | PASS | 120 of 120 guards, 10 of 10 host, 4 of 4 property; clean controls pass. The randomized suite noticed 40 of the 74 it was run against: it is a second net, not the first |
| Commerce C01 to C04 | PASS | same Core and Commerce bytes |
| Upgrade rehearsal | PASS | from devnet's exact bytes and 93 real accounts, 35 checks each for candidate and recovery build |
| **LB-04F** multisig, 48 and 72 hour lock, pause committee, recovery | PASS | rehearsed locally with devnet's exact Squads program |
| **LB-04F** governance actually in place | FAIL | Escrow is 2 of 3, shared signer, no time lock |
| **LB-04E** RR13-002 | PARTIAL | tooling only; your acceptance pending |
| **LB-04E, 04H** SkillSpector and skills | PARTIAL | packaged, not published; your review pending |
| Commerce to Escrow binding (FT-FD04) | FAIL | approved in FORTRESS, not built; the two must stay unlinked |
| Amendments A1 to A6 | PASS | prepared; none accepted; original target untouched |
| LOCK-FD06 to 14 texts | BLOCKED | not available here |
| Independent evaluation (VERDICT) | PARTIAL | one AI reviewer that implemented nothing: GO WITH CONTROLS at `30e7707`, for audit only. Not an external audit |
| External audit, legal review | BLOCKED | not engaged |
| Mainnet feature gates | BLOCKED | RPC not reachable from here |
| Ownership of `9D2J…` | BLOCKED | your confirmation |

## What was found on the way

1. **Late rejection (reviewer).** At `bc537c7` a buyer could ignore a delivery for
   years, reject it, and get the money back if the seller missed the new window. You never
   approved that. Narrowed at `dc908ed`, with fixed tests and five new guards.
2. **Four hosted jobs failed at `96e140c`.** The conditional suite did not reach every
   path it must on those seeds. No money rule failed. The generator is rebalanced and runs
   300 sequences instead of 200; 20 seeds of 20 now reach everything. No floor was lowered.
3. **Two new guard checks first looked uncaught.** One was a naming slip in the script, the
   other a field no test read. Both fixed.
4. **Extending the devnet program costs a fee, not 0.22 SOL.** The account already holds
   more than the larger size needs. My LB-04 figure was wrong.
5. **The LB-04 candidate must never be deployed.** This one would misread its terms
   accounts. None exist on devnet.
6. **An approved requirement is unbuilt.** FT-FD04 asks for an on-chain link between a
   Commerce agreement and its Escrow before real-value use (FD-LB-22).
7. **The late-rejection fix has a price (reviewer).** A late rejection leaves the tranche
   locked if the seller is gone or refuses, and a seller can cause that on purpose by
   withdrawing its evidence. No theft. Open as FD-LB-24 to 26; not changed, because it
   decides who gets the money.
8. **The audit package named the wrong commit (reviewer).** Corrected before anyone used it.

Earlier findings: [qualification-history.md](qualification-history.md).

## Where everything is

| Item | Document |
| --- | --- |
| Audit package, start here | [../audit/README.md](../audit/README.md) |
| Legal-review brief | [../legal/escrow-legal-review-brief.md](../legal/escrow-legal-review-brief.md) |
| Decisions | [founder-decision-register.md](founder-decision-register.md) |
| Protocol | [maep-specification.md](maep-specification.md) |
| Economic security | [economic-security-analysis.md](economic-security-analysis.md) |
| Dispute policy | [dispute-policy-proposal.md](dispute-policy-proposal.md) |
| Governance and pause | [governance-qualification.md](governance-qualification.md) |
| Recovery and incidents | [recovery-package.md](recovery-package.md) |
| Upgrade | [../ppv-escrow-upgrade-runbook.md](../ppv-escrow-upgrade-runbook.md) |
| Audit amendments | [A2](../security/rr13/20-amendment-A2.md), [A3](../security/rr13/21-amendment-A3.md), [A4](../security/rr13/22-amendment-A4.md), [A5](../security/rr13/24-amendment-A5.md), [A6](../security/rr13/25-amendment-A6.md), all proposed |
| Dependencies | [RR13-002](../security/rr13/23-rr13-002-classification.md) |
| Skills | [skillspector-evaluation.md](skillspector-evaluation.md) |
| Web patches | [0001](../finality/patches/gwapspot-web-0001-gns-parity.patch), then [0002](patches/gwapspot-web-0002-escrow-read-model.patch) |
| Test evidence | [evidence/](evidence/), `lb05-*` |
| Earlier results | [LB-02 and LB-04](qualification-history.md), [LB-03](lb03-sbpfv3-qualification.md), [PF-00R to PF-04](../finality/operation-finality-report.md) |

## Remaining blockers

1. **External audit and legal review.** Not engaged.
2. **Governance.** The real Escrow multisig is 2 of 3, shares a signer with Core and
   Commerce, and has no time lock. Nobody holds a pause key.
3. **Disputes can lock funds** for good until a resolver is allowed and built.
4. **Commerce and Escrow are not linked on chain** (FD-LB-22).
5. **LOCK-FD06 to 14 and the LB-05 commission text** are missing (FD-LB-10).
6. **SIMD-0685** will remove the step the upgrade depends on, on a date nobody here
   controls (FD-LB-17). Inactive on devnet on 2026-12-23.
7. **Mainnet** rules and gates were not checked.
8. **Web app.** No screen to approve, deliver, dispute, divide or check a token.

## PF-05 recommendation

**Not ready. Do not upgrade or activate Escrow.** In order: legal review, because an
answer on notice periods would change the program; external audit of the resulting commit;
the custody signers, time lock and pause key in place; then ask for a devnet upgrade.
