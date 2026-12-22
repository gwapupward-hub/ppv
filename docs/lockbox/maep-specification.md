# MAEP: Mutually Agreed Expiration Protocol

Status: implemented at `a7eea7e` on `claude/lockbox-lb01-lb02`. Not deployed, not
independently audited. `ppv_escrow` only.

## Account

`AgreementTerms`, PDA `["terms", agreement]`, 122 bytes, rent paid by the buyer.

| Field | Meaning |
| --- | --- |
| `version`, `accepted_version` | terms are accepted when both are equal and non-zero |
| `delivery_deadline` | Unix seconds |
| `grace_seconds`, `proposed_grace_seconds` | agreed grace; a pending buyer proposal |
| `review_seconds` | recorded and accepted; **moves no money** |
| `accepted_at`, `reserved` | audit timestamp; 32 spare bytes |

A tranche carries its own `delivery_deadline`, never earlier than the
agreement's. Grace applies to every tranche.

## Instructions

| Instruction | Signer | Allowed when |
| --- | --- | --- |
| `propose_terms` | buyer, once | v2 agreement, `Open` |
| `accept_terms` | named seller | `Open` or `Funded`; signs the deadline, grace, review, amount and terms hash it saw; a milestone schedule must be complete |
| `propose_extension` | buyer | `Funded`, window open, grace strictly larger |
| `accept_extension` | seller | `Funded`, window open; names the version and grace |
| `expire_agreement` | anyone | plain escrow or bounty, `Funded`, past the effective deadline |
| `expire_milestone` | anyone | contract `Funded`, or `Disputed` if the tranche had already expired when the dispute opened; tranche `Pending`, never submitted, past its effective deadline |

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
* **Expiry pays only the buyer**, the exact unperformed principal, to a token
  account the buyer owns. The caller chooses which of the buyer's accounts (see
  FD-LB-09), nothing else, and receives nothing. `RefundExecuted.refunded_by` is
  the default key; `ObligationExpired.executed_by` names the caller.
* **Excluded from expiry:** delivered (`Completed`), `Approved`, settled,
  refunded, anything disputed in time, and any tranche that was ever submitted.
* **A late dispute blocks nothing.** Undelivered single payments cannot be
  disputed after the effective deadline, and tranches that had already expired
  stay expirable.
* **Exactly once** by state: a second or concurrent expiry fails.
* **Liveness.** No PPV service is needed; any funded wallet can submit.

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
  and `submit_milestone` take an optional terms account. SDK, indexer and script builders are updated; the web app is not.
* **Rollback:** the old program cannot read `Approved` or `Expired` states.
  Once either exists, rolling back strands those accounts.
* `scripts/devnet-escrow-custody.mjs` is **not** updated and will fail against
  this program.

## Keeper (designed, not built or activated)

Read terms and agreement accounts, select expirable obligations, submit
`expire_*`. It holds only a fee payer, has no authority, and its outage delays
nothing that a user cannot do directly.

## Not solved

See [economic-security-analysis.md](economic-security-analysis.md).
