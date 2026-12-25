# OF-ESC-01 remediation design

**Severity: P0 custody-release blocker. Status: OPEN.** This is a proposal. A
prototype exists only as `patches/ppv-of-esc-01-prototype.patch`; `programs/` on
the branch is unchanged, nothing is deployed, and no policy below is approved.

## The defect

`mark_completed` is signed by the seller. `settle` accepts either party once
`Completed`. Both fit in one transaction, so a seller takes a funded plain escrow
or bounty with no buyer signature and no window to dispute. Reproduced on a local
validator (`tests/finality/seller-self-settlement.ts`); present in the frozen
target `e574c695` and the deployed program.

## Three separate acts

| Act | Who | Instruction | Moves money |
| --- | --- | --- | --- |
| Delivery | seller | `mark_completed` (unchanged) | no |
| Approval | **buyer only** | `approve_settlement(amount, recipient, terms_hash)`, optional evidence accounts (new) | no |
| Payout | either party | `settle` (same accounts; now requires the approval) | yes |

## What an approval is bound to

| Binding | How |
| --- | --- |
| Agreement | the agreement PDA in the buyer's signed transaction; approval stored on it |
| Version of the deal | `terms_hash` argument must match |
| Recipient | argument must equal `counterparty` |
| Amount | argument must equal what the vault still owes |
| Evidence | cited proof must be this agreement's, approved, with a live `ppv_core` record; its address is stored; `settle` may cite that address or nothing |

**Replay and exactly-once.** An approval can be recorded once (`approved_at == 0`),
only in `Completed`. Payout requires `Completed` and ends in `Settled`, which is
terminal. Agreement accounts are never closed, so an address cannot be recreated
under an old approval.

**Approval is final.** It cannot be replaced, withdrawn, or overridden by
`open_dispute`. Otherwise a buyer could approve, then freeze the funds as the
seller submits `settle`.

**Revocation after approval** removes the citation, not the payment, which keeps
the existing rule in `security-model.md`: `settle` then succeeds uncited.

## Milestones and bounties

* **Bounty** uses `settle`, so it gets the same guard. Selecting the winner is not
  approval of the work.
* **Milestones** already require the buyer's `approve_milestone`, and amount and
  recipient cannot change. The gap is **OF-ESC-02**: a buyer can dispute after
  approving and freeze the tranche, because `settle_milestone` requires `Funded`.
  Proposal: allow an `Approved` tranche to be paid in `Disputed` too.
* **Not covered:** `approve_milestone` names no evidence and no submission
  number, so a signature could land on a resubmission after a reject. Binding
  them changes that instruction's arguments. Decide separately (D5).

## Existing instructions

| Instruction | Effect |
| --- | --- |
| `approve_proof`, `reject_proof`, `submit_proof`, core `revoke_proof` | unchanged. A proof approval is a decision about evidence, **not** a payment approval |
| `open_dispute` | refused once settlement is approved |
| `resolve_dispute` | unchanged: a concession is the conceding party's own signature |
| `refund` | unchanged, including after approval (the seller gives up its own claim) |
| `cancel` | unchanged (`Open` only) |

## Account layout, IDL, migration

* **Layout:** the 40 reserved bytes of `EscrowAgreement` become
  `approved_evidence: Pubkey` and `approved_at: i64`. Size and every other offset
  are unchanged, so no account migration. Reserved bytes are then exhausted.
* **Existing accounts** read as unapproved. After an upgrade, a `Completed`
  agreement needs the buyer's approval; if the buyer is gone, it cannot settle
  (the seller can still dispute or refund). Inventory open agreements first.
* **Rollback** to the old binary ignores the new bytes, and restores the defect.
* **IDL:** one new instruction, one event (`SettlementApproved`), four appended
  error codes. Existing instruction arguments and account lists are unchanged.
* **Clients:** every ordinary and bounty settlement now needs a buyer signature
  first. The SDK needs the builder, decoder and error names; the indexer
  currently skips unknown events, so approvals would be invisible until updated.

## Abandonment, withholding, deadlock

| Case | Under this proposal | Open question |
| --- | --- | --- |
| Buyer never approves delivered work | funds stay; seller may dispute or refund | **new liveness cost**: today the seller just takes the money |
| Buyer withholds in bad faith | dispute; only a concession moves funds | deadlock possible |
| Seller never delivers | unchanged: only the seller can return funds | buyer reclaim deadline |
| Unresolved dispute | stays `Disputed` | default outcome or arbiter |
| Lost key | stuck | none without a new authority |

This fix deliberately adds **no** timeout, arbiter or recovery key. It trades a
theft path for a withholding path. Whether that is acceptable without a
pre-agreed review deadline is the main founder decision (D1).

## Prototype results (local validator, 2026-12-22)

Patch: `patches/ppv-of-esc-01-prototype.patch`, against this branch.

| Check | Result |
| --- | --- |
| Host tests | 65 pass |
| Deterministic regressions | 17 of 17 pass |
| Randomized authorization suite, seeds 20260912 to 20260914 | pass, all coverage floors met (2,113 actions) |
| Existing suites plus regression invariants | 85 pass, 15 fail (expected, below) |
| Unmutated rerun after mutation | pass |

The 15 failures are the behaviour change: 14 settle without an approval
(`SettlementNotApproved`, one of them a model-based regression), and one expects
`BadState` for an unapproved tranche in dispute, which is now `MilestoneBadState`.
The custody, lifecycle and proof property suites were **not** run against the
prototype; their models settle without approval and must be updated first.

### Guard mutations

| Guard removed | Deterministic | Randomized |
| --- | --- | --- |
| G1 `settle` requires approval | detected | detected |
| G2 only the buyer approves | detected | detected |
| G3 approval requires delivery | detected | detected |
| G4 approval is single | detected | detected |
| G5 amount binding | detected | detected |
| G6 recipient binding | detected | detected |
| G7 terms binding | detected | detected |
| G8 citation equals approved evidence | detected | detected |
| G9 approval validates its evidence | detected | detected |
| G10 no dispute after approval | detected | detected |
| G11 approved tranche payable in dispute | detected | detected |

Randomized detection means an invariant violation on seed 20260912; a missed
coverage floor does not count. Removing G11 is today's behaviour, so its failing
test also reproduces OF-ESC-02.

Earlier versions of the generator let G9, then G4, then G3 and G6 survive: the
refusals those guards exist for were drawn too rarely. Each is now offered
structurally at the start of a sequence, the floors are per instruction, and all
eleven were rerun against that final version. Coverage floors are sized for the
three-seed run; a single seed can miss a rare one.

## Proposed implementation sequence

1. Founder decides D1 to D5.
2. Branch off `main`; apply the reviewed program change and these tests.
3. Update the existing suites and host model for the approval step. Every current
   coverage floor stays; add the approval floors. No floor is lowered.
4. Fold the new action into `tests/invariants/` and both mutation scripts.
5. SDK, indexer, app: instruction, event, errors, buyer approval screen.
6. Full gates, reproducible build, versioned audit-target amendment **A2**.
7. Independent review of A2.
8. Only then an upgrade proposal under `ppv-escrow-upgrade-runbook.md`, with the
   RR13-001 fix in the same candidate. Activation stays a separate decision.

## Founder decisions

| Id | Decision | Recommendation |
| --- | --- | --- |
| D1 | Buyer silence: no rule, or auto-approval/reclaim after a deadline both accepted at creation | a deadline, designed with its own invariants; launch without it only if Escrow stays non-value |
| D2 | Approval is final, and blocks disputes | yes |
| D3 | OF-ESC-02: approved tranches stay payable during a dispute | yes |
| D4 | Revoked evidence after approval still allows uncited payment | yes (current doctrine) |
| D5 | Bind milestone approval to evidence and submission number | yes, if clients are not yet live |
