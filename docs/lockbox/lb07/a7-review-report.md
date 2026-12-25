# Amendment A7: separate review, and preparation for an independent one

**This was an AI review. It is not an independent external audit and must not be described as
one.** The reviewer was a second AI session with its own empty context. It got the commit, the
binaries and seven claims to attack, none of the author's conclusions. It worked read-only on
a clone. It shares the author's tools and very likely the author's blind spots.

**Result: no way was found to pay the wrong party, pay twice, or take money without the
required consent. Two of seven claims fail as worded, and eight findings are open.** The
reviewer read all non-test source of Escrow and Core. Every proof was then repeated here on
the published binary (`d2eaa915…`): 11 of 11.

Nothing was fixed: the freeze holds. A7 (`53d6e7a`, source `8ced9dc`) is unchanged.

## Findings

Paths under `programs/ppv_escrow/src/`. Severity is the reviewer's; I agree with each unless noted.

| Id | Severity | Finding | Known before? | Smallest fix |
| --- | --- | --- | --- | --- |
| **R1** | **Medium** | A buyer can block the seller's delivery, then collect the refund as "undelivered". Both share one evidence counter, so a buyer's evidence landing first makes the seller's delivery fail (5 of 5). If the seller sends evidence first, the buyer rejects it | yes, rated "nuisance". **That rating was wrong** | separate counters, or evidence can be refused only once it carries a delivery |
| **R2** | **High impact, by design** | A hostile seller can cancel the refund clock at will: junk evidence, delivery and dispute in one transaction. Under `Manual` it can dispute with nothing delivered | the lock, yes; this form, no | refuse disputes over undelivered work; the rest needs a rule for refusals ([options](dispute-recovery-options.md)) |
| **R3** | **Medium** | The last allowed delivery, rejected late, leaves a tranche nobody can finish on its own | no | let the buyer approve what it rejected late |
| R4 | Low | A late rejection that leaves out the withdrawn evidence burns the refund for good; only a client can prevent it | yes, as a client rule | require the evidence once the review has ended |
| R5 | Low | The `MilestoneRejected` event does not say the rejection was late, so an event-only notifier can show a false deadline | no | add it to the event |
| R6 | Low | `settled_total` also counts money returned to the buyer by a refund or a concession | no | count it as returned, or document it |
| R7 | Info | Accepting and funding do not repeat the 72-hour check. Matters only for terms written by a build before A7; none is known to be deployed | no | none needed |
| R8 | Info | `refund` also returns approved, unpaid tranches | for divisions only | tell the seller (UP-9) |

**R1 in practice.** Proved: the ordering and its result. Not proved: that a buyer can win that
race on a real network again and again. It costs the buyer about 0.002 SOL a time. A seller
who delivers early, or sends versions for several counters at once, can still get through.
Under `Manual` the seller can also dispute. With a release agreed it cannot, because nothing
was delivered. Near a deadline the whole payment is at stake.

## Claims

| Claim | Verdict |
| --- | --- |
| a. A late rejection counts as in time only with the seller's own withdrawal | holds, with R4 |
| b. A seller cannot postpone the refund beyond the agreed redeliveries | **fails as worded**: a dispute postpones it for good (R2). True for deliveries and withdrawals |
| c. Every milestone contract has a review of at least 72 hours | holds for terms proposed under A7 (R7) |
| d. A late rejection keeps both parties' rights | never pays the wrong party: holds. Rights kept: **fails in part** (R3) |
| e. Expiry and release pay a fixed recipient, once, and never overlap | holds |
| f. Approved money is never refunded automatically | holds |
| g. The pause stops only new business; a division needs both and the exact sum | holds |

Claims b and d also correct my own LB-06 wording.

## Tests that prove less than they suggest

* `standoffs.ts` treats any error as "locked". For single payments most of its calls fail
  because there is no milestone account. The conclusion is right, the proof thin.
* `closure.ts` D25 says the seller keeps every way to answer, but never with the count used up.
* The randomized model never has the buyer submit evidence, so it could not find R1. It
  treats R3 as normal.

## What an external auditor should get

The [LB-06 package](../../audit/README.md) stands, hashed. Add this report and ask for, in order:

1. Disputes as a way to hold money (R2).
2. The shared evidence counter under real transaction ordering (R1).
3. Lateness, redelivery count and dispute combined (R3, R4).
4. The one payout function and the accounts of all nine paying instructions.
5. The hand-read Core record and every optional account.
6. The upgrade authority of *Core*: a malicious Core could forge a withdrawal.

**Recommendation: do not pay for an audit of A7 as it stands.** Decide R1, R3, R4 and R5
first (FD-LB-38). They are small, and fixing them later means paying for a second look.

## Limits

* The reviewer did not read Commerce, the indexer, most of the SDK or most RR-13 documents.
* No validator, no mutation, no coverage-guided fuzzing, no formal verification.
* The reviewer did not rebuild the binary. That its bytes come from this source is inherited
  from LB-06, where two machines built the same bytes.
* Finding nothing more is not evidence that nothing is there.

| Kind | What |
| --- | --- |
| Verified in LB-07 | the [proofs](tests/review-findings.ts), 11 of 11, run twice by different sessions; the reviewer's 5,199 randomized actions on two new seeds and its rerun of `maep.ts` (42) are its own report |
| Inherited | the 128 removed guards, hosted run, rehearsals, reproducible build |
| Unresolved | R1 to R8 |
