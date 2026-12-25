# FD-LB-24: control verification matrix

**Result: all six controls exist, but in one case the rights they promise are gone.** After
the last agreed delivery is rejected late, that tranche can never be delivered, approved or
refunded again. Three controls are also worded too generously. Returned as FD-LB-30.

The rule: a tranche the buyer rejects after the review has ended starts no refund clock.

Verified on 2026-12-24 against the exact published A7 binary (`d2eaa915…`), in process.
Paths are under `programs/ppv_escrow/src/` at `53d6e7a`.

## The six controls, as recorded

| # | Control as recorded in LB-06 | Where | Existing tests | Removed guards that tests catch (inherited, LB-06) | New check | Verdict |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | It applies only if the buyer let the whole review pass, which is now 72 hours or more | `state/terms.rs:23`, `:168`; `instructions/delivery.rs:77` | `closure.ts` D25, D27 | D25a, D25b, D27a, D27b | in time at the last second, late one second after | **Holds** |
| 2 | It does not apply when the seller withdrew the evidence (FD-LB-25) | `instructions/delivery.rs:81`; `state/proof.rs:232` | `closure.ts` D26 | D25f, D26a to e | refunded after the window | **Holds**, if the buyer's client shows the withdrawn evidence |
| 3 | The rejection is marked on chain (`rejectedLate`), so clients and the indexer can show it | `state/milestone.rs:237`; `sdk/src/escrow/accounts.ts:199` | `closure.ts` D25 | D25a, D25e | the mark is on the account, not in the event | **Partly** (a) |
| 4 | The seller keeps every way to answer, without a time limit: deliver again within the agreed count, dispute, or refund | `state/milestone.rs:197`, `:207` | `closure.ts` D25 | D25d | five years later: delivered, approved, paid | **Fails once the count is used up** (b), (e) |
| 5 | Either party may dispute, and both may sign a division. Approved tranches and those already due stay payable | `state/agreement.rs:318`, `:332`, `:463`, `:517` | `closure.ts` D1 to D8, D25; `conditional.ts` C25; `authorization.ts` G11 | D1 to D8, D16, D18 | both openers, both ways to concede, division; approved, expired and due tranches still paid | **Holds** |
| 6 | Users must be told: client rule 6 and the legal brief | `maep-specification.md`, rule 6; legal brief | none possible | none | no client has Escrow screens | **Written only** (c) |

## Rights after a late rejection

| Right | Buyer | Seller | Checked |
| --- | --- | --- | --- |
| Dispute | yes | yes | both, under both policies |
| Refund | **no way to force one** | may give everything unpaid back | both |
| Settlement | may concede everything through a dispute; **can no longer approve this tranche** unless it is delivered again | deliver again, then ordinary approval | both |
| Division | needs both signatures | needs both signatures | both |
| Other tranches | an approved one is paid; an overdue one expires; one due for release is released | same | both |

With a release agreed, a late rejection is possible only if the buyer refused the evidence
in time. Otherwise the rejection itself is refused and the seller can be paid.

## Discrepancies for founder review

* **(a) The mark is easy to miss.** `MilestoneRejected` does not carry it, the indexer never
  reads it, and it is erased by the next delivery. A client must read the account.
  *Proposed wording:* "marked on the milestone account until the next delivery".
  Adding it to the event changes the program, so it is not done.
* **(b) "Every way to answer" has limits.** Once the agreed count is used up (a count of
  zero is allowed) the seller cannot deliver again. And `refund` returns *everything*
  unpaid, an approved tranche included; there is no refund of one tranche.
* **(c) Nothing shows the warning yet.** It has to exist before any public use.
* **(d) A lock remains.** If the seller is gone or refuses, the tranche stays locked. The
  buyer alone has no way out, five years later included, and the tranche stays a valid
  reason to dispute, which holds tranches not yet approved or due. This was disclosed in LB-06.

* **(e) A dead tranche. New in LB-07, found by the [separate review](a7-review-report.md) (R3).**
  If no redelivery is left, the seller cannot deliver, the buyer can no longer approve even if
  it changes its mind, and nothing expires. Only exits for the *whole contract* remain: a
  full refund, or a dispute ended by a full concession or a division. The specification says
  a late rejection "gives the seller unlimited time to deliver again or dispute", which is
  untrue here. The specification is hashed by A7, so it was not corrected.
  *Proposed fix:* let the buyer approve a tranche it rejected late.

**Do dispute, refund and settlement rights survive?** Dispute: yes. Refund: the seller's
voluntary one, yes; the buyer's own, no, by design. Settlement of that tranche: yes while a
redelivery is left, **no afterwards**. Nobody gets the other side's money in any case.

## Evidence

| Kind | What |
| --- | --- |
| Verified in LB-07 | [`tests/late-rejection.ts`](tests/late-rejection.ts), written for this, 22 of 22; the reviewer's R3 proof, repeated by hand; `closure`, `conditional`, `standoffs`, `authorization` rerun, 118 of 118. [Log](../evidence/lb07-checks.txt) |
| Inherited from LB-06 | the removed-guard results and the randomized suites |
| Assumption | clients present withdrawn evidence, as client rule 6 says |
| Unresolved | (a) to (e) |
