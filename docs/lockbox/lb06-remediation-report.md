# LB-06 FINAL SEAL: security remediation report

2026-12-24. Four things were changed, each authorized by the founder that day. Nothing
was deployed, signed, merged or activated.

| | |
| --- | --- |
| Program source | `8ced9dc5740056ca32773497b8d65a46f478936b` (only `ppv_escrow` changed) |
| Commit for the auditor | `53d6e7a1f43afb87662353bfc2fd7f50d4973b9b`: two tests and one removed-guard check more, same programs |
| Before | `30e7707303b532d597e9ac3a77a751a425d746aa`, amendment A6 |

## 1. FD-LB-25: a seller could end the buyer's refund by withdrawing its evidence

**Before.** Only a rejection within the review starts the refund clock. A seller could
revoke its Core record after the review, or in its last seconds. The delivery could then
never be paid, but the buyer's rejection counted as late, so the money was locked.
Reproduced on the A6 binary (`4ebb77a6…`), where 10 of the 45 tests in `closure.ts` fail:
6 because the refund is locked, 3 because foreign or half-shown evidence is ignored, and 1
for FD-LB-26 ([output](evidence/lb06-before-after.txt)).

**Now.** A rejection after the review counts as in time when the buyer presents the
delivery's evidence and its Core record is revoked.

* It does not matter when the seller revoked it, or whether a release was agreed.
* The evidence must be the one bound to this agreement, tranche and submission, and the
  Core record the one that evidence names. Anything else is refused.
* Only the record's author can revoke it, so a buyer cannot cause this.
* Evidence that the **buyer** refused is not a withdrawal: FD-LB-24 still applies.
* The seller keeps its whole window, to the last second, to deliver again or dispute.

**No endless resets.** A delivery can be rejected once, a rejection starts one window, and
deliveries are capped at the agreed count. Tested: deliver and withdraw every time, and
the tranche returns after the last window.

**What it does not do.** The program does not search for the withdrawal: a rejection that
leaves the evidence out is late, for good. The SDK documents this and clients must follow
it. The seller can still answer by opening a dispute, as after any rejection. Single
payments have no refund clock after delivery and are unchanged (FD-LB-27, open).

## 2. FD-LB-26: a review too short to use cancelled the refund rule

**Before.** The 72-hour minimum applied only when a release was agreed. A milestone
contract without one could carry a review of zero.

**Now.** `propose_terms` refuses less than 72 hours for every milestone contract
(`ReviewTooShort`), to the second. The SDK's builder refuses it too. An approval has no
waiting time: both tranches approved and paid with the clock standing still is a test.

The rule is checked when terms are proposed. Terms written by an earlier build are not
checked again, and none exist: the devnet snapshot of 2026-12-24 holds no terms account.

## 3. FD-LB-24: documented, not changed

[Decision and controls](founder-decision-register.md#lb-06-decisions-2026-12-24). The
dispute, settlement, expiry and release rules were not edited, and their tests and
removed-guard checks were repeated in full.

## 4. V2-1: the standard gate skipped the LB-05 tests

`verify-f1.sh`, and with it `ci.yml`, now runs every deterministic suite in `tests/svm/`,
read from disk. A release test fails if one is ever left out or CI stops calling F1. The
qualification workflow also starts on this branch.

## 5. The inconclusive MAEP run, resolved

`maep.invariant.ts` runs eight agreements side by side. The in-process chain retires its
blockhash after every transaction, so there the parallel ones were refused before reaching
the program. The earlier run used that chain by mistake.

| Seed 20261224 | Result |
| --- | --- |
| In process, as before | fails again: `BlockhashNotFound`, no program log |
| In process, one agreement at a time (diagnosis only) | pass |
| **On a fresh validator, `scripts/verify-invariants.sh`** | **pass**, 705 operations, every coverage floor met |

The suite now refuses to start in process. To repeat the valid run:

    PPV_INVARIANT_SEEDS=20261224 PPV_INVARIANT_MIN_OPERATIONS=2400 npm run test:invariants:release

## Tests that had to change

RR-13 asks for tests to be additive. These were not, because the rule they tested changed:

| Test | Change |
| --- | --- |
| `closure.ts`, evidence withdrawn after the review never returns the tranche | reversed by FD-LB-25. Its other half, evidence refused by the buyer, is kept |
| `closure.ts`, with no review agreed every rejection is late | such terms are refused now; replaced by D27 |
| `conditional.invariant.ts` | the model follows FD-LB-25, with two new coverage floors |
| `escrow.ts`, three invariant harness files, D10 | tranches now propose a 72-hour review; no assertion changed |
| SDK tests | a review of one second is refused; below 72 hours is refused |
| Guard checks C1, C22, C26 to C28, D25a, D25b | same guards, rewritten for the moved code |
