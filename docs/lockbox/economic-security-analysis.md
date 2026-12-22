# Escrow economic security analysis (LB-02C, LB-04A, LB-04B)

Tests: `tests/svm/conditional.ts` (release), `tests/svm/standoffs.ts` (what stays
locked after five years), `tests/maep.ts` (expiry), and randomized properties in
`tests/svm/conditional.invariant.ts` (S1 to S5) and
`tests/invariants/maep.invariant.ts` (E1 to E5). "Residual" means the program behaves
as designed and the outcome can still hurt someone.

| Threat | Control | Outcome |
| --- | --- | --- |
| Buyer silent after delivery, release agreed | release after the review | Closed: any wallet pays the seller |
| Buyer silent, no release agreed | none | **Residual, unbounded lock** |
| False delivery, buyer watching | reject or dispute within the review | Not paid. **Residual:** a dispute locks the funds |
| False delivery, buyer silent, release agreed | 72-hour minimum, evidence named on chain | **Residual: the seller is paid.** This is what the buyer agreed to |
| Empty or borrowed delivery claim | own, fresh, unrejected evidence, bound to tranche and submission | Closed |
| Delivery in the last second | inclusive boundary; the full review still runs | Not an advantage |
| Grace exploitation | grace fixed or extended by both | Seller can use the whole grace; the buyer accepted it |
| Deadline or policy manipulation | immutable; only grace can grow, both sign, while open | Not possible unilaterally |
| Clock drift | cluster time | Do not rely on seconds |
| Dispute after missing the deadline | refused, or does not hold expired tranches | Closed |
| Dispute before any delivery, release agreed | refused | Closed |
| Same, no release agreed | none | **Residual:** the seller can remove the buyer's expiry |
| Dispute after the review ended | refused for the buyer | Closed |
| Strategic dispute in time | stops the release | **Residual:** locks until one side concedes |
| One tranche disputed | others already due or approved are paid | **Residual:** tranches under review or undelivered are held |
| Tranche rejected, seller leaves | none | **Residual:** locked; an automatic refund would let a buyer keep good work free |
| Evidence withdrawn or rejected in time | release refused; the buyer may still reject or dispute, even after the review | **Residual:** locks if neither party acts further |
| Dispute over dead evidence, timed to hold other tranches | tranches already due or approved are still paid | **Residual:** undelivered tranches are held, as in any dispute |
| Rejected tranche delivered again years later | full new review | **Residual:** no deadline on resubmission, so the buyer must keep watching |
| Token issuer freezes the vault | none possible in the program | **Residual:** locked until the issuer thaws it. If the buyer controls the token, this is a way to avoid paying |
| Buyer adds tranches after the seller signed | acceptance names the number of tranches | Closed |
| Party settles to another account the seller owns | seller still owns the funds | Nuisance; the canonical rule covers only release and expiry |
| Approval racing release, release racing expiry | disjoint states | Exactly one succeeds |
| Payout to an account the recipient cannot use | associated account required unless the recipient calls | Closed |
| Keeper outage | permissionless, no expiry of the right | Closed: still payable after five years |
| Congestion at the delivery deadline | evidence and delivery in one transaction; early delivery; agreed grace | **Residual:** a delivery that lands late is refused |
| Congestion at the review deadline | review of at least 72 hours | **Residual:** an objection that lands late is too late |
| Buyer spamming evidence to disturb the seller's proof index | atomic evidence and delivery, retry | Costs the spammer about 0.004 SOL each; nuisance |

No party can take funds it was not authorized to receive in any case the suites
exercise. With a release agreed, silence and absence always resolve. **Disputes do
not**: a locked balance is leverage for whoever needs it less. The
[dispute policy proposal](dispute-policy-proposal.md) bounds them and needs separate
approval.

Release moves the burden from the seller to the buyer. A buyer who agrees to it must
watch the agreement, or pay for whatever was delivered. Clients must say so before
the buyer signs, and should notify on `DeliveryRecorded`.

## Exposure until decided

No real-value custody. If a pilot is ever authorized, cap value per agreement and
tell both parties that disputed funds can stay locked.
