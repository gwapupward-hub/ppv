# Amendment A8: remediation design (CR-04)

**Design only. No program source was changed, nothing was prototyped, and A8 is not
authorized.** Paths are under `programs/ppv_escrow/src/` at `53d6e7a`. Proofs P1 to P8 are in
[`review-findings.ts`](../lb07/tests/review-findings.ts), repeated on 2026-12-24.

| Finding | Recommended change | Closes it? |
| --- | --- | --- |
| [1. R1](#1-buyer-blocks-a-delivery-r1) | own evidence counter for the buyer; no refusal of evidence before it carries a delivery | yes, by design; must be tested |
| [2. R2](#2-seller-stops-the-refund-with-junk-and-a-dispute-r2) | no dispute over undelivered work; the seller waits for the buyer's answer or the end of the review | **only in part** |
| [3. R3](#3-dead-tranche-r3) | buyer may approve what it rejected late; one extra delivery after a late rejection | yes |
| [4. LOCK-FD11](#4-buyer-silence-lock-fd11) | ready to require release after review; decide after counsel | yes, if chosen |
| [5. FD-LB-24](#5-fd-lb-24-controls-r3-r4-r5) | require the evidence after the review; a separate event | yes |
| [6. FD-LB-27](#6-single-payments-fd-lb-27) | offer only milestone contracts to new users; later, refuse single payments | yes, if chosen |
| [7. R6 to R8](#7-smaller-items-r6-r7-r8) | count returned money correctly; document the rest | yes |

**No existing account has to be migrated.** `AgreementTerms` has 22 spare bytes: 4 for the
buyer's counter and 1 for the binding flag leave 17. Agreements and milestones do not change
size. Version 1 agreements, which have no terms account, keep today's rules in every case.

## 1. Buyer blocks a delivery (R1)

* **Cause.** One counter, `proof_count`, numbers everyone's evidence. The seller's transaction names the
  next number; if the buyer's evidence lands first, that address is taken. Separately, evidence
  the seller sent early can be rejected before it is delivered.
* **Where.** `instructions/submit_proof.rs:54`; `state/proof.rs:135`, `:247`; collected through `expire.rs`.
* **Reproduced.** P1: 5 of 5 deliveries fail with `ConstraintSeeds`, then 100 percent goes to the buyer. P1b: five
  blocks fit in one transaction. Not shown: winning that race again and again on a real network.

| Option | Effect | Trade-off |
| --- | --- | --- |
| **a. Buyer's evidence gets its own counter and address** | the buyer cannot touch the seller's numbers | the counter lives in the terms account; new seed for buyer evidence |
| **b. Seller's evidence cannot be rejected before it is bound to a delivery** | sending evidence early is safe | the buyer refuses it after delivery instead; loses nothing |
| c. The client chooses a random number | also ends the race | numbers are no longer dense; indexers must change |
| d. The buyer cannot send evidence before a delivery | simplest | takes a legitimate right away |

**Recommend a and b together.** Trap found while designing: the matching Core record is named from the agreement
and the *number*, and from the sender. A buyer who used shared number 3 before A8 would collide
with its own old record at new number 3, for good. The buyer's new counter therefore needs its
**own domain name** in `core_proof_id`.

*Compatibility:* the seller's addresses do not change; clients that show buyer evidence need the new
seed. *Tests:* P1 and P1b inverted; both sides sending in every order; an old and a new buyer
record on one agreement; randomized model in which the buyer sends evidence. *Removed guards:* the
buyer's seed, its domain, rule b. *Left over:* congestion and censorship near a deadline; clients
should advise delivering a day early.

## 2. Seller stops the refund with junk and a dispute (R2)

* **Cause.** The program cannot judge content, so any evidence counts, and a dispute stops every clock. Under `Manual`
  no delivery is needed at all, because the delivery check runs only for release agreements.
* **Where.** `instructions/open_dispute.rs:41`, `:111`; `state/agreement.rs:318`, `:463`.
* **Reproduced.** P2: delivery and dispute in one transaction, buyer gets `BadState`, no expiry after five years. P2b: nothing delivered.

| Option | Effect | Trade-off |
| --- | --- | --- |
| **a. Disputes need a delivery under both policies** | closes P2b, for both sides | before a delivery, the buyer has expiry and the seller has refund, so no right is lost |
| **b. The seller may dispute only after a rejection or after the review has ended** | the one-transaction form is gone: the buyer always gets its review, and a seller who then disappears loses the tranche | a seller waits at least 72 hours; nothing is owed before then anyway |
| c. The refund continues during a dispute | ends the obstruction | **a dishonest buyer rejects everything and always wins.** Rejected |
| d. A deposit for disputing | pressure | punishes honest people; legal risk. Rejected for now |

**Recommend a and b.** *Say plainly:* a determined seller can still deliver junk, wait for the rejection and
dispute. That part is a refusal, not a bug, and only a [dispute rule](dispute-recovery.md) shortens it.

*Compatibility:* accepted `Manual` agreements lose early disputes when A8 is installed, so check for
open ones first; none exists outside devnet tests. *Tests:* P2, P2b inverted; seller at the last second
of the review, one second after, and after a rejection; buyer unaffected; [FD-LB-24 matrix](../lb07/tests/late-rejection.ts) unchanged.
*Removed guards:* one per condition and per policy.

## 3. Dead tranche (R3)

* **Cause.** A late rejection returns the tranche to `Pending`. Approval needs `Submitted`, delivery needs a
  redelivery left, expiry refuses late rejections. With the count used up, all three are shut.
* **Where.** `state/milestone.rs:80`, `:175`, `:197`; `state/terms.rs:73`.
* **Reproduced.** P3, P3b, under both policies.

| Option | Effect | Trade-off |
| --- | --- | --- |
| **a. The buyer may approve the last delivery while it stands rejected late** | the buyer can change its mind | the approval must name that delivery, as now |
| **b. A late rejection does not use up the count: one more delivery is allowed** | the seller can act alone; with a release agreed, silence then ends in payment | more rounds, but only if the buyer keeps rejecting late |
| c. Refuse late rejections when no redelivery is left | smallest change | with a release agreed and refused evidence, the seller stays stuck |
| d. Let it expire | ends it | contradicts FD-LB-24: a silent buyer could start a clock years later |

**Recommend a and b.** Together each side regains one step of its own. *Compatibility:* a tranche already
dead becomes usable. *Tests:* P3, P3b inverted; approval refused after an in-time rejection, for an
older delivery, and in a dispute; exactly one extra delivery. *Removed guards:* the late mark, the
delivery number, the limit of one.

## 4. Buyer silence (LOCK-FD11)

* **Cause.** The end of a review pays the seller only under `ReleaseAfterReview`. Under `Manual` nothing follows. The
  founder approved release as a choice (FD-LB-01); FD11 as ratified has no such condition.
* **Where.** `state/terms.rs:134`, `:157`; `instructions/release.rs:66`, `:192`.
* **Reproduced.** `standoffs.ts`, 11 of 11.

| Option | Effect | Trade-off |
| --- | --- | --- |
| a. The app preselects release after review | bounded for our users | other clients can still choose `Manual` |
| **b. New agreements must use release after review**; the review may be up to 365 days | silence always ends. A careful buyer picks a long review | the buyer who misses it pays for poor work; may be unfair to consumers |
| c. Silence returns the money | ends it | rewards ignoring finished work. Rejected |

Option b is a single check in `propose_terms`. `Manual` agreements already accepted would continue.
**Recommend a now, b only if counsel confirms silence may count, for consumers too** (FD-LB-45). *Tests:* new
`Manual` refused, old one finishes, 72 hours and 365 days exact. *Removed guard:* the check.

## 5. FD-LB-24 controls (R3, R4, R5)

| Limit | Where | Change |
| --- | --- | --- |
| "Every way to answer" is untrue once the count is used up | see 3 | 3a, 3b |
| Leaving out the withdrawn evidence burns the refund, silently (R4, P4) | `instructions/delivery.rs:89` | after the review, a rejection **must** bring the delivery's evidence; without it, an error instead of a loss |
| The event does not say "late" (R5) | `events/milestone.rs` | a **second** event, `RejectionTiming` (late, delivery number, withdrawn). Adding a field to the existing event would break current clients: `sdk/src/escrow/events.ts:782` refuses extra bytes |
| The mark disappears at the next delivery | `state/milestone.rs`, `record_submitted` | documented; the event keeps the history |
| Without the seller, the tranche stays locked | by design | [dispute rule](dispute-recovery.md) |

*Compatibility:* an old client that omits the evidence gets an error after the review. *Tests:* P4 inverted; wrong,
missing and unrelated evidence; event under old and new SDK. *Removed guards:* the requirement, each
event field. *Decision:* FD-LB-47.

## 6. Single payments (FD-LB-27)

* **Cause.** Rejection, redelivery and expiry after delivery exist only for tranches.
* **Where.** `state/agreement.rs:293`; `state/terms.rs:45` (a limit is refused for single payments).

| Option | Effect | Trade-off |
| --- | --- | --- |
| a. Disclose only (approved today) | nothing changes | relies on people reading |
| **b. Our app creates only one-milestone contracts** | every user of our app has the refund step | none in the program |
| c. The program refuses new single payments and bounties | also covers other clients; **less code to audit in use** | one more account; bounties need a design of their own |
| d. Build rejection for single payments | full feature | repeats the tranche logic in custody code. Rejected |

**Recommend b now, c for A8** (FD-LB-57). *Compatibility:* existing single payments finish under today's rules.
*Tests:* new ones refused, old ones finish by every path. *Removed guard:* the check. The [disclosures](../lb07/fd-lb-27-user-protection.md)
stay: a seller's dispute still stops the refund.

## 7. Smaller items (R6, R7, R8)

| Item | Where | Change | Compatibility and tests |
| --- | --- | --- | --- |
| R6 `settled_total` counts returned money | `state/agreement.rs:140`; `refund.rs:80`; `resolve_dispute.rs` | book it under `expired_total`, as a division already does. The sum, and so what is owed, stays the same | old finished accounts keep old figures; indexers must know the version. Conservation test per path; guard per booking |
| R7 72 hours not repeated | `state/terms.rs:168`, `:198` | none needed: no older terms account is known. Before any upgrade, look for one | the read-only check is the test |
| R8 refund returns approved tranches | `refund.rs:57` | none: only the seller can do it, to itself. The app must list them (UP-9) | documented |

## If authorized: scope and gates

1. **Core of A8:** 1a, 1b, 2a, 2b, 3a, 3b, R4, R5, R6. **Only if decided:** 4b, 6c, the [binding](commerce-escrow-binding-spec.md),
   [partial concession](dispute-recovery.md#recommendation).
2. Write each inverted proof first and see it fail on A7.
3. One removed guard per new condition; all must be caught. A7's 128 stay.
4. Randomized model: the buyer sends evidence, both sides race, extra delivery, new dispute rule.
5. The changes meet in one place, a late rejection during a dispute with the count used up. Test all combinations of 2, 3 and 5 there.
6. Existing accounts of every kind made on A7 finish on A8. Upgrade, recovery and multisig rehearsals.
7. New size, two independent builds, new amendment, freeze, a fresh separate review. Then outside audit.

Everything here is reasoning until step 2. A design that looks closed is not a tested one.

| Kind | What |
| --- | --- |
| Verified in LB-08 | causes and locations, read again; all proofs on the A7 binary; spare bytes; the decoder's refusal of extra bytes |
| Assumption | that the changes behave as described; that no accepted agreement outside tests is affected |
| Unresolved | FD-LB-38, 45, 46, 47, 48, 57 |
