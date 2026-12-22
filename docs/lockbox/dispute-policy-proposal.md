# Dispute and abandonment policy (LB-04B)

**Status: proposal. Nothing here is implemented or activated.** A resolver is a
new authority over custody and a fallback is a new way to pay out, so both need
separate founder approval (FD-LB-02).
[arbiter-policy.md](../arbiter-policy.md) keeps arbitration closed until then.

## What the candidate does today

Tested against the real program in `tests/svm/standoffs.ts`, each case left for
five years.

| Standoff | Ends without the missing party? | Who can end it |
| --- | --- | --- |
| Buyer silent, release agreed | yes, seller paid | any wallet |
| Seller never delivers | yes, buyer refunded | any wallet |
| No keeper running | yes, whenever someone submits | any wallet |
| Buyer silent, no release agreed | **no** | buyer approves, or seller refunds |
| Buyer disputes in time and leaves | **no** | seller, by giving it all back |
| False delivery, disputed in time | **no** | either side, only by giving it all to the other |
| Seller disputes early, no release agreed | **no** | same |
| One tranche disputed, another never delivered | **no**, both are held | same |
| Tranche rejected, seller leaves before resubmitting | **no** | nobody but the seller |
| Evidence rejected in time, or withdrawn, and nothing more done | **no** | buyer rejects the tranche, disputes or approves; seller refunds |
| Vault frozen by the token's issuer | **no** | nobody but the issuer |
| Tranche already approved | not part of the dispute | paid as usual |

Nobody can take the other side's money in any of these. The harm is a lock, and a
lock is leverage for whoever minds it less. Paying the buyer automatically after a
rejection would let a buyer keep good work for free, which is why the candidate
does not.

**For now:** use the release option, so silence is not in this table, and do not
hold real value.

## Proposal

Three additions, in this order. Each applies only to agreements whose two parties
accepted it before funding.

### 1. Mutual split

Both parties sign one exact division of the disputed remainder. No new authority,
and it resolves the cases where people still talk. Bound to agreement, dispute,
both amounts and their sum. Recommended even if 2 and 3 are refused.

### 2. Named resolver

| Rule | Reason |
| --- | --- |
| A key named in the terms and signed by both before funding | nobody is imposed |
| Not the buyer, the seller, or any PPV upgrade, custody, treasury or fee-payer key | independence, and no key with two roles |
| Can only divide the disputed remainder between that buyer and that seller | cannot pay itself or anyone else |
| Only for this agreement, only while disputed, only for 14 days, once | narrow and expiring |
| Cannot touch approved, released or expired amounts, change terms, or pause anything | existing guarantees hold |
| Replaced only by both parties signing | no unilateral swap |
| Fees are agreed and paid outside the escrow | a resolver paid from the pot has an interest in it |

### 3. Fallback when the resolver does not act

Chosen by the parties at creation, with no default. An agreement that names a
resolver must name one; otherwise an absent resolver locks the money again.

Computed in `tests/invariants/dispute-policy.test.ts`, as a share of the disputed
amount. The gain is what a dishonest party keeps when the resolver is absent.

| Fallback | Always ends | Dishonest buyer keeps | Dishonest seller keeps |
| --- | --- | --- | --- |
| None | no | 0 (locked) | 0 (locked) |
| Refund the buyer | yes | 100% | 0 |
| Pay the seller | yes | 0 | 100% |
| Even split | yes | 50% | 50% |

**Recommendation:** offer the even split only. It halves the worst case and gives
neither side a reason to hope the resolver stays away. It is wrong for one of them
every time, so it is a backstop, not a judgement.

With all three, a disputed amount is free at most 14 days after the dispute. An
undisputed one is free after deadline, grace and review.

## Residual risk if approved

* A dishonest or compromised resolver can misjudge the whole disputed amount of
  every agreement that names it. The program can limit where the money goes, not
  whether the decision is fair. Cap value per agreement and per resolver.
* A resolver colluding with one party is indistinguishable from a mistaken one.
* A party who loses its key cannot sign a split; only 2 and 3 help it.
* Congestion can delay a decision past 14 days. The fallback then applies.
* Running resolution for others may carry legal duties. That needs legal advice,
  not engineering.

## If approved

The terms account has 31 reserved bytes: room for the fallback and window, not for
a 32-byte resolver key, so the account would grow for new agreements. It would need its own amendment, mutants for each rule above, and
external review. Existing agreements would be unaffected.
