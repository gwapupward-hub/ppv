# FD-LB-27: user protection requirements

**Requirements only. Nothing here is built or authorized to be built.** Public availability
of any Escrow screen is blocked until every "must" is met and counsel has approved the text.

## The limitation

In a single payment (no milestones), nothing returns the money after the seller marks it
delivered. There is no rejection and no refund clock.

| After delivery | What happens |
| --- | --- |
| Buyer is satisfied | approves; the seller is paid |
| Buyer says nothing, release agreed | the seller is paid after the review |
| Buyer says nothing, no release agreed | the money stays locked until someone acts |
| Buyer is not satisfied | can only dispute; that ends only if one side gives up everything or both sign a division |
| Seller withdraws its evidence | it can no longer be released, but the buyer still gets no refund on its own |

A milestone contract with **one** milestone covers the same deal and adds what is missing:
the buyer can reject within the review, and if the seller does not answer in the agreed
window the money returns.

**It protects against a seller who disappears, not against one who fights.** The seller can
open a dispute, even in the same transaction as the delivery, and that stops the refund clock
([R2](a7-review-report.md), proved on A7). The recommendation must never be shown without
this sentence.

## Requirements

| Id | Requirement | Accepted when |
| --- | --- | --- |
| UP-1 | **Must** offer "with refund option" (one milestone) as the preselected choice | a new user who changes nothing gets a milestone contract |
| UP-2 | **Must** show the disclosure below before the buyer funds a single payment, on the same screen as the amount | funding is impossible until it is acknowledged; the box is never pre-ticked |
| UP-3 | **Must** show the matching disclosure to the seller before it accepts | same |
| UP-4 | **Must** show the buyer's last second to object, in local time and UTC, and warn before it passes | shown on the agreement and sent on delivery |
| UP-5 | **Must** say, for a milestone contract, that rejecting *late* loses the refund clock (FD-LB-24) | shown at funding, on delivery, and on the reject screen |
| UP-6 | **Must** read `rejectedLate` from the milestone account and explain it to both sides | the state is never shown as an ordinary rejection |
| UP-7 | **Must** always attach the delivery's evidence and Core record to a rejection after the review | a withdrawn delivery rejected late still refunds |
| UP-8 | **Must** say before any dispute that it can lock the money for good | acknowledged by the party opening it |
| UP-9 | **Must** list approved but unpaid tranches before a seller refunds or anyone signs a division | both can give approved money away |
| UP-10 | **Must not** use "guaranteed", "insured" or "automatic refund" anywhere, nor "protected" for a single payment | text review |
| UP-13 | **Must** state, next to the one-milestone recommendation, that a dispute by the seller stops the refund | text review |
| UP-11 | **Should** store which version of the text each party acknowledged | retrievable per agreement |
| UP-12 | **Must** be usable by keyboard and screen reader, and in plain language | accessibility check |

UP-1 changes a default, not a rule: the program accepts both kinds from any client, so
other software can skip all of this.

## Draft text (engineering draft, not legal advice)

> **Buyer, single payment.** Once the seller marks this as delivered, you cannot get your
> money back on your own. You can approve it or open a dispute. A dispute ends only if you
> or the seller gives up the whole amount, or you both agree on a split. If neither happens, the
> money stays locked, possibly forever. *Want a refund option? Choose "with refund
> option".*

If release after review was chosen, add: *If you do not answer within {review}, the seller
is paid, even if the work is poor.*

> **Buyer, with refund option.** You have until {time} to reject. If you reject in time
> and the seller neither delivers again nor opens a dispute within {window}, anyone can
> return this money to you. **If the seller opens a dispute, there is no automatic refund.** If you reject after {time}, that no longer applies, unless the seller withdrew its evidence.

> **Seller, single payment.** If the buyer never answers and you did not agree on release
> after review, the money can stay locked.

## Basis

Verified: the behaviour, in the reviewer's proofs, `tests/svm/standoffs.ts` and `tests/maep.ts`; the web app has no
Escrow transaction screens at `518d425`. Assumption: users read a warning shown at the right
moment. Unresolved: counsel's view of the text and of UP-1 (legal brief, questions 4 to 7).
