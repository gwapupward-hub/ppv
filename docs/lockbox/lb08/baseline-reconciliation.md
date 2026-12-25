# Baseline reconciliation (CR-01)

**A7 is intact. No unexplained discrepancy was found, so the work went on.** Three
statements in earlier documents turned out to be wrong or incomplete; they are listed below.

## Amendment A7

| Check, 2026-12-24 | Result |
| --- | --- |
| `MANIFEST-A7.sha256`, all 205 entries | match, before and after LB-08 |
| Programs, SDK, indexer, scripts, tests and lock files against `53d6e7a` | identical |
| `ppv_escrow.so`, `ppv_core.so`, `ppv_commerce.so` | the published hashes (`d2eaa915…`, `8690515e…`, `84994967…`) |
| Commits since `53d6e7a` | documents only |
| Hosted checks on the LB-07 commit | host tests and independent build passed; the full matrix was not run, by design |

## The ten LB-07 deliverables

| Deliverable | State |
| --- | --- |
| Founder register | in force until LB-08; [succeeded](founder-decision-register.md). Six proposal numbers clash with new decisions; mapped there |
| FD-LB-24 matrix | confirmed: its 22 tests pass again |
| FD-LB-27 user protection | confirmed; UP-1 to UP-13 stand |
| A7 review report | confirmed: its 11 proofs reproduce again |
| Commerce acceptance | confirmed; CA-1 reproduced again by a second route |
| Binding proposal | **corrected**, below |
| Dispute options | extended in [dispute recovery](dispute-recovery.md) |
| Governance blueprint | extended in [governance framework](governance-framework.md) |
| Audit and legal shortlist | extended in [external assurance](external-assurance.md) |
| Gate register and next-sprint decisions | [updated](custody-activation-gates.md) |

## The eight findings

Reproduced on 2026-12-24 on the exact A7 binary by [`review-findings.ts`](../lb07/tests/review-findings.ts).
Full text is in the [LB-07 report](../lb07/a7-review-report.md); fixes are in the [A8 design](a8-remediation-design.md).

| Id | Severity | Finding | Proof |
| --- | --- | --- | --- |
| R1 | Medium | A buyer can make the seller's delivery fail near the deadline, then collect the refund as "undelivered" | P1, P1b |
| R2 | High impact, by design | A seller can stop the refund clock with junk evidence and a dispute; under `Manual` even with nothing delivered | P2, P2b |
| R3 | Medium | The last allowed delivery, rejected late, leaves a tranche nobody can finish | P3, P3b |
| R4 | Low | A late rejection that leaves out the withdrawn evidence burns the refund | P4 |
| R5 | Low | The rejection event does not say it was late | P3 |
| R6 | Low | `settled_total` also counts money returned to the buyer | P6 |
| R7 | Info | Accepting and funding do not repeat the 72-hour check | P5 |
| R8 | Info | A refund also returns approved, unpaid tranches | P7 |

## The 24 custody gates

Three pass (CG-6, 7, 21), 21 are open. LB-08 closes none and tightens one, CG-5.
See the [updated register](custody-activation-gates.md).

## What kind of evidence there is

| Kind | What |
| --- | --- |
| **Verified in LB-08** | the table for A7; 89 tests on the A7 binary (`closure`, `standoffs`, late rejection, review proofs); [Track A without Escrow](release-tracks.md#can-track-a-run-without-escrow), 5 of 5 on two sets of binaries; 26 [binding vectors](commerce-escrow-binding-spec.md) in two languages; 664 of 664 web unit tests at `518d425`; devnet account counts |
| **Inherited** | 128 removed guards, hosted matrix, randomized suites, rehearsals, reproducible build (LB-06); governance migration and Commerce acceptance C01 to C04 (LB-07) |
| **Incomplete** | no external audit; no legal advice; no signers; no mainnet check; R1's race never tried on a real network; no usage data from the app |
| **Contradicted** | the three items below |

**Contradicted statements**

1. *LB-07: a link that copies the terms hash is enough for the binding (option B).* The frozen
   [canonicalization rule](../../canonicalization-v1.md) says Escrow "must recompute and match" the
   terms hash "from every fund-moving parameter before custody can be enabled". Option B does
   not recompute anything. [The new specification](commerce-escrow-binding-spec.md) does.
2. *LB-07: the audit package goes out under confidentiality "if the repository is private".*
   It is **public**, and so is the web repository. The unfixed findings above can be read by
   anyone. No real value depends on them today (FD-LB-58).
3. *Gate F2: "No private document is stored in plaintext."* The web app keeps agreement texts
   on its server as readable text ([TA-9](release-tracks.md#track-a-acceptance-matrix)).
