# MAEP: Mutually Agreed Expiration Protocol

Status: implemented on `claude/lockbox-lb05-preaudit`. LB-02 added deadlines, LB-04
[release after review](#release-after-review-lb-04a), LB-05 the
[redelivery limit](#redelivery-limit-lb-05). Not deployed, not independently audited.
`ppv_escrow` only.

## Account

`AgreementTerms`, PDA `["terms", agreement]`, 122 bytes, rent paid by the buyer.

| Field | Meaning |
| --- | --- |
| `version`, `accepted_version` | terms are accepted when both are equal and non-zero |
| `delivery_deadline` | Unix seconds |
| `grace_seconds`, `proposed_grace_seconds` | agreed grace; a pending buyer proposal |
| `review_seconds` | runs from each delivery; what its end means is the policy |
| `settlement_policy` | `Manual`: silence moves no money. `ReleaseAfterReview`: see below |
| `redelivery` | seconds to answer a rejection, and how many redeliveries. Tranches only |
| `accepted_at`, `reserved` | audit timestamp; 22 spare bytes |

A tranche carries its own `delivery_deadline`, never earlier than the
agreement's. Grace applies to every tranche.

## Instructions

| Instruction | Signer | Allowed when |
| --- | --- | --- |
| `propose_terms` | buyer, once | v2 agreement, `Open` |
| `accept_terms` | named seller | `Open` or `Funded`; signs the deadline, grace, review, policy, redelivery limit, amount, terms hash and number of tranches it saw; a milestone schedule must be complete |
| `propose_extension` | buyer | `Funded`, window open, grace strictly larger |
| `accept_extension` | seller | `Funded`, window open; names the version and grace |
| `expire_agreement` | anyone | plain escrow or bounty, `Funded`, past the effective deadline |
| `expire_milestone` | anyone | contract `Funded`, or `Disputed` if the tranche had already expired when the dispute opened; tranche `Pending`, and either never submitted and past its effective deadline, or rejected within its review and past its redelivery window |
| `release_agreement` | anyone | plain escrow or bounty, `Completed`, release agreed, review over |
| `release_milestone` | anyone | tranche `Submitted`, release agreed, its review over, not disputed in time |

## Release after review (LB-04A)

Opt-in. The buyer proposes the policy, the seller signs the exact policy it saw,
and both happen before the money arrives (a bounty winner accepts before it can
deliver).

* **Review of at least 72 hours**, so nobody agrees by oversight to a review there
  is no time to perform (approved, FD-LB-15). Since LB-06 this also holds for every
  milestone contract without a release.
* **Delivery needs evidence**, under either policy: a proof the seller itself
  submitted to this agreement, not rejected, not withdrawn, not used before. It is
  bound to the tranche (or the whole agreement) and the submission number.
  `DeliveryRecorded` names it. The program checks that evidence exists and whose it
  is. **It cannot check that the work is good**; that is what the review is for.
* **Release** when `now > delivered_at + review`, the buyer has not answered, and
  the evidence that was delivered was not rejected in time and is not withdrawn.
  Exact amount, to the seller, once. The caller chooses nothing.
* **The buyer stops it** by approving, by rejecting the evidence or the tranche, or
  by disputing, at any second up to `delivered_at + review`. After that it cannot.
* **Disputes** under this policy need a delivery to disagree about, so nobody can
  hold money by disputing first. A dispute opened in time stops the release for
  good; tranches whose review had already ended stay payable.
* **Dead evidence keeps the buyer's answer open.** If the delivery's evidence was
  rejected in time or withdrawn by the seller, it can never be released, so the buyer
  may still reject or dispute after the review by presenting that evidence. Evidence
  that still stands does not reopen anything.
* **Rejecting a tranche** restarts the review with the next submission. It
  must come within the [redelivery limit](#redelivery-limit-lb-05).
* Silence is recorded as `ObligationReleased`, never as an approval.

## Redelivery limit (LB-05)

Every milestone contract carries one, accepted by both before funding. The SDK offers
seven days and two redeliveries, **approved for qualification only**.

* The seller may answer a rejection, by delivering again or disputing, while
  `now <= rejected_at + seconds`. Each rejection starts a new window.
* It may deliver again at most `count` times. After that a rejection leaves only the
  dispute, still within the window. The tranche waits for the window to end either way.
* Once `now > rejected_at + seconds`, any wallet can return the tranche to the buyer.
* **Only a rejection within the agreed review starts this clock.** A buyer that rejects
  later, which is possible without a release or when the evidence is dead, gives the
  seller unlimited time to deliver again or dispute, and nobody can take the tranche
  back. Accepted by the founder on 2026-12-24 (FD-LB-24).
* **Unless the seller withdrew the evidence** (LB-06, FD-LB-25). A rejection after the
  review that presents this delivery's evidence, with its Core record revoked, counts as
  made in time. It does not matter when the seller revoked it, or which policy applies.
  The seller still has its whole window to answer. Evidence of another delivery, or
  another record, is refused. The program does not look for the withdrawal itself: a
  buyer that shows no evidence rejects late.
* **Withdrawing cannot be repeated without end.** A delivery is rejected once, each
  rejection starts one window, and the seller may deliver again at most `count` times.
* **Every milestone contract needs a review of at least 72 hours** (LB-06, FD-LB-26),
  under either policy. It limits silence, not approval: the buyer may approve at
  once, and the seller be paid at once.
* **A late rejection has a side effect.** The tranche stays a valid reason to dispute, for
  either party and for good, which holds every other tranche that has not yet lapsed or
  fallen due.
* A dispute opened within the window holds the tranche, whichever tranche it names.
* Bounds: 72 hours to 365 days, at most 10 redeliveries (FD-LB-20).
* **This is the one refund that can follow a timely delivery.** The founder approved
  it as an exception to LB-02B on 2026-12-23. A seller who misses the window loses
  payment for that tranche, even if the work was good.

## Rules

* **Boundary.** `effective = deadline + grace`. Delivery is allowed while
  `Clock.unix_timestamp <= effective`; expiry only once it is `> effective`.
  The two never overlap.
* **Bounds.** Deadline in the future; grace and review non-negative; the
  agreement deadline plus grace, each tranche deadline, and the review period
  each at most 365 days out (a proposed value, FD-LB-04). Tranche deadline plus
  grace is not bounded separately.
* **No unilateral change.** Terms cannot be replaced. Only a longer grace can be
  agreed, both signing, before the agreement's own window closes. After that,
  later tranches cannot be extended either. A different deal means cancel before
  funding and create again.
* **No money without an exit.** `fund` requires terms, accepted when a
  counterparty exists, and an open window. A bounty winner accepts before it can
  deliver or dispute; a funded bounty cannot select one after the deadline.
* **Expiry pays only the buyer**, the exact unperformed principal, to the
  buyer's associated token account. Only the buyer may name another of its own
  accounts. The caller receives nothing. A release treats the seller the same way. `RefundExecuted.refunded_by` is
  the default key; `ObligationExpired.executed_by` names the caller.
* **Excluded from expiry:** delivered (`Completed`), `Approved`, settled,
  refunded, anything disputed in time, and a tranche waiting for the buyer's answer.
* **A late dispute blocks nothing.** Undelivered single payments cannot be
  disputed after the effective deadline, and tranches that had already expired
  stay expirable.
* **Exactly once** by state: a second or concurrent expiry fails.
* **Liveness.** No PPV service is needed; any funded wallet can submit. If the
  recipient has no associated token account, the caller can create it.

## States

`Funded → Refunded` by expiry. For a milestone contract each tranche goes
`Pending → Expired` on its own; the contract becomes `Settled` or `Refunded`
when nothing remains. That includes a `Disputed` contract whose last tranches had
already expired: it closes without a `DisputeResolved` event, and an expiry can
land before a concession and reduce what is left to concede.

## Compatibility and migration

* Agreement (354 bytes plus the 8-byte discriminator) and milestone accounts keep
  their size. New fields use
  reserved bytes, so no account is migrated.
* New agreements are schema v2 and require terms.
* **Funded v1 agreements:** work as before, plus the approval rule. They have no
  expiry.
* **Unfunded v1 agreements:** can no longer be funded. Cancel and recreate.
* **Clients break:** `settle` needs an approval first; `approve_milestone` and
  `reject_milestone` take arguments; `create_milestone` takes a deadline and the
  terms account; `fund`, `mark_completed`, `open_dispute`, `select_counterparty`
  and `submit_milestone` take an optional terms account. Delivery takes the evidence and its Core
  proof; v1 agreements pass `null` for terms, evidence and Core proof. SDK, indexer
  and scripts are updated. The web app has no Escrow transaction flow to update; its
  read model is, as a [patch](patches/gwapspot-web-0002-escrow-read-model.patch).
* **Rollback:** the old program cannot read `Approved` or `Expired` states.
  Once either exists, rolling back strands those accounts.
* `scripts/devnet-escrow-custody.mjs` speaks this interface and **refuses to run**
  until `INTERFACE_RELEASE` names a release that has it, because the program on
  devnet does not. The same scenarios pass on a local validator.

## Keeper (designed, not built or activated)

Read terms and agreement accounts, select obligations that are due, submit
`expire_*` or `release_*`. It holds only a fee payer, has no authority, and its outage delays
nothing that a user cannot do directly.

## Not solved

See [economic-security-analysis.md](economic-security-analysis.md) and the
[dispute policy proposal](dispute-policy-proposal.md).

## Rules for every client

The program cannot enforce these. A client that skips one exposes its user.

1. **Send the evidence and the delivery in one transaction.** Sent apart, the buyer can
   reject each proof in between and then collect the expiry refund.
2. **Before a buyer agrees to a release**, say plainly that silence pays the seller.
3. **Notify the buyer** on `DeliveryRecorded`, and **the seller** on `MilestoneRejected`,
   with the last second it has to answer. If the tranche says `rejectedLate`, there is none.
4. **Use only listed tokens.** The SDK refuses others, but the program accepts any
   Classic SPL mint, so a seller's client must call `requireSupportedMint` before it
   shows an agreement as safe. Take the cluster from the genesis hash, never from the
   user: `localnet` allows any token. USDC's issuer can freeze a vault; say so.
5. **Build an acceptance only from a complete schedule**, with the count just read at
   `finalized`. Before finality a fork could replace tranches without changing the count.
6. **"Reject" on a tranche means `reject_milestone`, within the review.** Send it with the
   evidence rejection, in one transaction; one second late forfeits the refund. If the review
   has ended anyway, always present the delivery's evidence and its Core record: if the seller
   withdrew it, that saves the refund, and nothing afterwards can. Rejecting only the evidence stops
   the payment but leaves the seller unable to deliver again.
7. **Before anyone signs a split, show every approved tranche still unpaid**, and pay
   those and any tranche already due for release first, in the same transaction if
   possible. A split divides everything left in the vault, approved money included.
