# Escrow economic security analysis (LB-02C, LB-04 to LB-06)

Tests: `tests/svm/conditional.ts` (release), `tests/svm/standoffs.ts` (what stays
locked after five years), `tests/maep.ts` (expiry), `tests/svm/closure.ts` (split,
redelivery, pause), and randomized properties in
`tests/svm/conditional.invariant.ts` (S1 to S6) and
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
| Strategic dispute in time | stops the release | **Residual:** locks until one side concedes or both sign a split |
| One side forces a split | both sign the exact amounts; the sum must equal what is left | Not possible |
| A split signed, then a tranche paid before it lands | exact sum | The split fails; sign again |
| A split that swallows approved, unpaid money | none in the program | **Residual:** the seller signs it away. Clients must pay approved tranches first |
| One tranche disputed | others already due or approved are paid | **Residual:** tranches under review or undelivered are held |
| Tranche rejected within the review, seller leaves | returns to the buyer after the agreed window | Closed |
| Buyer rejects good work and waits | the seller has at least 72 hours to deliver again or dispute | **Residual: a seller that misses the window is not paid.** The founder accepted this |
| Buyer stays silent for years, then rejects | a rejection after the agreed review never returns the money | Closed. Found by the reviewer, fixed. **Residual, accepted (FD-LB-24):** if the seller is gone or unwilling, it stays locked |
| Seller withdraws its evidence, in the review, in its last seconds or years after | a rejection that shows the withdrawal starts the refund clock | Closed in LB-06 (FD-LB-25). **Residual:** the seller can still answer by a dispute, as after any rejection; a buyer whose client leaves the evidence out rejects late |
| Seller delivers and withdraws again and again | one window per rejection, a fixed number of redeliveries | Bounded: at most `count` more rounds, then the refund. The buyer can answer each at once |
| Tranche terms with a review too short to use | 72-hour minimum for every milestone contract | Closed in LB-06 (FD-LB-26) |
| Single payment (no tranches): seller delivers, then withdraws its evidence | it cannot be released; the buyer may dispute at any time | **Residual:** no refund clock exists after delivery of a single payment, so it ends only by agreement |
| Dispute over an old, late-rejected tranche | allowed at any time | **Residual, accepted (FD-LB-24):** either party can hold every tranche that has not lapsed or fallen due |
| Buyer rejects again and again | each rejection starts a full window; the count is agreed | The last answer is a dispute, which holds the money |
| Evidence withdrawn or rejected in time | release refused; the buyer may still reject or dispute, even after the review | **Residual:** locks if neither party acts further |
| Dispute over dead evidence, timed to hold other tranches | tranches already due or approved are still paid | **Residual:** undelivered tranches are held, as in any dispute |
| Rejected tranche delivered again years later | refused after the window | Closed |
| Pause key stolen | blocks new business only, at most half the time, or uses the pause up so it is missing when needed | No funds at risk; the upgrade authority replaces the key, but its time lock applies |
| Token issuer freezes the vault | none possible in the program | **Residual:** locked until the issuer thaws it. PPV clients open and fund only listed tokens (USDC); its issuer still can |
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
not** unless one side concedes or both sign a split. A party that refuses both can hold
the money for good, and a locked balance is leverage for whoever needs it less. Only a
[resolver](dispute-policy-proposal.md) bounds that, and it is deferred.

Release moves the burden from the seller to the buyer. A buyer who agrees to it must
watch the agreement, or pay for whatever was delivered. Clients must say so before
the buyer signs, and should notify on `DeliveryRecorded`.

## Exposure until decided

No real-value custody. If a pilot is ever authorized, cap value per agreement and
tell both parties that disputed funds can stay locked.
