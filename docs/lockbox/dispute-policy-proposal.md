# Dispute and abandonment policy (LB-04B, LB-05)

**Status.** Part 1, the division both parties sign, is approved (FD-LB-02,
2026-12-23) and built. Part 2, a named resolver, and part 3, its fallback, are
**deferred**: legal review first, then a separate founder authorization. Neither
exists in the program. [arbiter-policy.md](../arbiter-policy.md) keeps arbitration
closed.

## What the candidate does

Tested against the real program in `tests/svm/standoffs.ts`, each case left for five
years, and `tests/svm/closure.ts`.

| Standoff | Ends without the missing party? | Who can end it |
| --- | --- | --- |
| Buyer silent, release agreed | yes, seller paid | any wallet |
| Seller never delivers | yes, buyer refunded | any wallet |
| Tranche rejected within the review, seller leaves | yes, buyer refunded after the window | any wallet |
| No keeper running | yes, whenever someone submits | any wallet |
| Tranche already approved | yes, it is paid even during a dispute | either party |
| Buyer silent, no release agreed | **no** | buyer approves, or seller refunds |
| **Any dispute opened in time, one side gone or refusing** | **no** | either side by conceding everything, or both by signing a split |
| Evidence rejected in time, or withdrawn, and nothing more done | **no** | buyer rejects the tranche, disputes or approves; seller refunds |
| Tranche rejected after the review, evidence withdrawn by the seller | yes, buyer refunded after the window (LB-06) | any wallet |
| Tranche rejected after the review, evidence standing, seller gone or unwilling | **no** | the seller; or both, by a division |
| Vault frozen by the token's issuer | **no** | nobody but the issuer |

Nobody can take the other side's money in any of these. The harm is a lock, and a lock
is leverage for whoever minds it less.

## 1. Division both parties sign: built

* `split_dispute(buyer_amount, seller_amount)`, only while `Disputed`.
* The buyer and the seller of that agreement sign the same transaction. Both amounts
  are above zero and add up to exactly what the vault still owes.
* Each share goes to an account its owner holds. The agreement ends, once.
* No new authority. No fee. PPV signs nothing.

Differences from the proposal, on purpose:

* **It needs no acceptance before funding.** Both signatures on exact amounts are the
  consent, so older agreements can use it too.
* It names no dispute number, because an agreement can be disputed only once.
* If a tranche is paid between signing and landing, the split fails and must be signed
  again. It never divides a different amount.
* **It divides everything left, including approved tranches not yet paid.** The seller
  signs that away knowingly only if the client shows it. Pay those first
  ([client rule 7](maep-specification.md#rules-for-every-client)).

It does not help when one side is gone or refuses.

## 2. Named resolver: deferred

| Rule | Reason |
| --- | --- |
| A key named in the terms and signed by both before funding | nobody is imposed |
| Not the buyer, the seller, or any PPV upgrade, custody, treasury or fee-payer key | independence, and no key with two roles |
| Can only divide the disputed remainder between that buyer and that seller | cannot pay itself or anyone else |
| Only for this agreement, only while disputed, only for 14 days, once | narrow and expiring |
| Cannot touch approved, released or expired amounts, change terms, or pause anything | existing guarantees hold |
| Replaced only by both parties signing | no unilateral swap |
| Fees are agreed and paid outside the escrow | a resolver paid from the pot has an interest in it |

Residual risk: a dishonest or compromised resolver can misjudge the whole disputed
amount of every agreement that names it, and one colluding with a party looks the same
as a mistaken one. Cap value per agreement and per resolver.

## 3. Fallback when the resolver does not act: deferred with it

Computed in `tests/invariants/dispute-policy.test.ts`, as a share of the disputed
amount. The gain is what a dishonest party keeps when the resolver is absent.

| Fallback | Always ends | Dishonest buyer keeps | Dishonest seller keeps |
| --- | --- | --- | --- |
| None | no | 0 (locked) | 0 (locked) |
| Refund the buyer | yes | 100% | 0 |
| Pay the seller | yes | 0 | 100% |
| Even split | yes | 50% | 50% |

**Recommendation if a resolver is ever approved:** the even split only, required, and
chosen by the parties before funding. The terms account has 22 spare bytes, too few for
a resolver key, so new agreements would need a larger account, an amendment, mutants and
external review.

Questions for counsel are in the [legal-review brief](../legal/escrow-legal-review-brief.md).
