# Escrow economic security analysis (LB-02C)

Tests are in `tests/maep.ts` (deterministic) and `tests/invariants/maep.invariant.ts`
(randomized, E1 to E5). "Residual" means the program behaves as designed and the
outcome can still hurt someone.

| Threat | Control | Outcome |
| --- | --- | --- |
| Buyer silent after timely delivery | none moves money | **Residual, unbounded lock.** Seller can only refund or dispute |
| Fraudulent delivery claim | buyer need not approve | Nothing stolen. **Residual:** it blocks expiry, so funds lock until the seller refunds or concedes |
| Empty milestone submission | per-tranche state | **Residual:** that tranche never expires, even if rejected |
| Delivery seconds before the deadline | inclusive boundary | Counts. Buyer may still refuse to pay, leading to the lock above |
| Grace exploitation | grace fixed or mutually extended | Seller can use the whole grace; the buyer accepted it |
| Deadline manipulation | immutable; extend only, both sign, while open | Not possible unilaterally |
| Clock skew | cluster time | Validators set `unix_timestamp`; it can drift. Do not rely on seconds |
| Dispute after missing the deadline | refused, or does not hold expired tranches | Closed (found in review, fixed at `a7eea7e`) |
| Dispute before the deadline on undelivered work | expiry excludes work disputed in time | **Residual:** a seller can dispute early and remove the buyer's expiry. Resolution needs a concession |
| Dispute after approval | refused | Closed |
| Partial milestone completion | per-tranche deadlines | Paid, expired and locked tranches are accounted separately |
| Evidence revocation | citation dropped or refused | Approved payment proceeds uncited (D4) |
| Settlement racing expiry | disjoint states | Exactly one succeeds |
| Keeper outage | permissionless call | Any wallet can execute |
| Congestion near the deadline | none | **Residual:** a delivery transaction that lands late is refused |
| Indefinitely locked funds | partial | Bounded only for undelivered, undisputed work |

No single party can take funds it was not authorized to receive in any case the
suites exercise. The open problem is **locking**, not theft. A locked balance is
also leverage: either side can hold out for a concession.

## Bounding buyer silence: options (none implemented)

| Option | Effect | Main risk |
| --- | --- | --- |
| A. Pay the seller after the review period unless the buyer disputes | silence is cheap for no one | a buyer who is offline pays for bad work; disputed cases still lock |
| B. Refund the buyer after the review period | simple | rewards silence with free work. Not recommended |
| C. Split at a ratio accepted at creation | always terminates | pays a fraudulent seller something |
| D. Neutral resolver accepted at creation, with a fallback timeout | resolves disputes too | a new authority over custody |

Recommendation: A, opt-in per agreement, with a minimum review period of 72
hours, then decide D separately for disputes. A alone does not bound a disputed
agreement. Both need founder approval (FD-LB-01, FD-LB-02). `review_seconds` is
already stored and accepted so A needs no account change.

## Exposure until decided

No real-value custody. If a pilot is ever authorized, cap value per agreement and
tell both parties that delivered, unapproved funds can stay locked.
