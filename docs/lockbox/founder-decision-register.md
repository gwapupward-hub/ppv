# Reconciled founder decision register

One register for FINALITY, FORTRESS and LOCKBOX. It cross-references the original
records and replaces none of them.

## Settlement authorization (one set of decisions, three names)

| FINALITY | FORTRESS (FT-FD03 addendum) | LOCKBOX | Decision: YES | Implemented (since `a7eea7e`) |
| --- | --- | --- | --- | --- |
| D1 | D1 | LOCK-FD01 | deadline both parties accept at creation | yes, MAEP; silence after delivery: release after review (LB-04A) |
| D2 | D2 | LOCK-FD02 | approval final, blocks later disputes | yes |
| D3 | D3 | LOCK-FD03 | approved milestones payable in a dispute | yes |
| D4 | D4 | LOCK-FD04 | revoked evidence does not block payment | yes |
| D5 | D5 | LOCK-FD05 | milestone approval bound to evidence and submission | yes |

## LOCK-FD06 to LOCK-FD14: RATIFIED, texts still missing

**2026-12-24 (LB-06).** The founder ratified "the recovered LOCK-FD06–14 policy summaries
as canonical founder decisions dated through this amendment", not as verbatim originals.
Recorded here with amendment [A7](../security/rr13/26-amendment-A7.md). The approval of
2026-12-22 stays as it was: by number only, original wording not preserved.

**The summaries did not come with that message.** They are on no branch of this
repository, in no upload, and in no code the session could search on 2026-12-24. So the
ratification stands, but what it ratifies cannot be shown, and nothing is mapped to these
numbers. The table is ready for them:

| Id | Status | Recovered summary | Implemented by |
| --- | --- | --- | --- |
| LOCK-FD06 to LOCK-FD14 | ratified 2026-12-24 | not received | cannot be said |

When they arrive, add one row each, marked "recovered summary, ratified 2026-12-24, not
a verbatim original", and check each against the code. A difference is a new finding.

### Before LB-06 (kept as written)


LB-04 and LB-05 ask for the exact texts "previously supplied". They are not in this
session, this repository, the FORTRESS register at `e70a732`, or any message or upload
received here. The messages approve them by number only. No text is reconstructed and
no number is mapped to a feature. The founder chose on 2026-12-23 to proceed without
them and reconcile later. **Still needed: the nine texts** (FD-LB-10). Policies that are implemented are mapped below by commission
clause instead, so the mapping can be finished as soon as the texts arrive.

## Approved policy to implementation

| Approved in | Policy | Implementation | Tests | Evidence |
| --- | --- | --- | --- | --- |
| D1 to D5 | buyer-authorized settlement | `approve_settlement.rs`, `milestone.rs` | `tests/authorization.ts` | guard mutants |
| LB-02A, LB-02B | agreed deadlines, permissionless expiry | `terms.rs`, `expire.rs` | `tests/maep.ts` | same |
| LB-04A | release after review, evidence-bound delivery | `release.rs`, `delivery.rs`, `open_dispute.rs` | `tests/svm/conditional.ts` | same |
| LB-02D, LB-04F | 2 of 3, 3 of 5, 48 to 72 hour lock | not a program change | `tests/rehearsal/governance.ts` | local rehearsal only; real multisigs unchanged |
| LB-04F | recovery build | feature `ingress-closed` | `tests/rehearsal/recovery.ts` | [package](recovery-package.md) |
| FD-LB-25 | withdrawn evidence keeps the refund clock | `delivery.rs`, `proof.rs`, `milestone.rs` | `tests/svm/closure.ts` D26 | [remediation](lb06-remediation-report.md) |
| FD-LB-26 | 72-hour minimum review for every milestone contract | `terms.rs` | same, D27 | same |
| FD-LB-24 | a late rejection starts no clock, with controls | `milestone.rs` | same, D25 | [below](#lb-06-decisions-2026-12-24) |
| FD-LB-02 | division both parties sign | `split_dispute.rs` | `tests/svm/closure.ts` D1 to D8 | [policy](dispute-policy-proposal.md) |
| FD-LB-18 | redelivery window and limit, then refund | `terms.rs`, `milestone.rs`, `expire.rs` | same, D9 to D18, D25 | [MAEP](maep-specification.md) |
| FD-LB-03 | ingress-only pause | `pause.rs` | same, D19 to D24; `tests/rehearsal/governance.ts` | [governance](governance-qualification.md) |
| FD-LB-15 | 72-hour minimum review before a release | `terms.rs`, since LB-04 | `tests/svm/conditional.ts` | [MAEP](maep-specification.md) |
| FD-LB-19 | listed tokens only | `sdk/src/escrow/mints.ts`: a client rule | `sdk/test/instructions.test.ts` | [audit package](../audit/README.md) |

## Other registers, unchanged

* FINALITY: FD01 (with conditions), FD13 to FD17 approved; FD18 deferred.
* FORTRESS: FT-FD01 to FT-FD10 as recorded at `e70a732` on
  `fortress/ft-00-governance` (not merged here). FT-FD03's research status is
  superseded by D1 to D5.

## LB-05 decisions, 2026-12-23

Approved by the founder: **FD-LB-02, 03, 15, 18, 19 and LB-05**.

| Id | Approved as | Limits set by the founder |
| --- | --- | --- |
| FD-LB-02 | the division both parties sign | an independent resolver stays deferred: legal review, then a separate authorization. No fallback was built, because it only makes sense with a resolver |
| FD-LB-03 | build the pause | not created on any cluster; the freeze stays |
| FD-LB-15 | 72 hours | |
| FD-LB-18 | seven days and two redeliveries as the default | "for qualification, not unconditional production activation" |
| FD-LB-19 | named tokens only | |

**A recorded exception to LB-02B.** That commission says "No unilateral refund following
timely delivery". Asked what happens when a buyer rejects a tranche and the seller
neither delivers again nor disputes, the founder chose on 2026-12-23: the buyer is
refunded, anyone may trigger it, only if both accepted the rule before funding, and a
dispute opened within the window blocks it. A seller who misses the window loses
payment for that tranche, even if the work was good.

**Limited by engineering to what was asked.** The question described an ordinary
rejection. The independent review showed that a buyer could also stay silent for years,
reject, and start the clock on a seller no longer watching. Nobody approved that, so
LB-02B still governs it: a rejection after the agreed review never returns the money
(FD-LB-24).

**The LB-05 commission text was not received.** The founder chose to build from the
approvals above and this register. If the text is sent, it must be compared with what
was built.

## LB-06 decisions, 2026-12-24

Approved by the founder: **FD-LB-24 (with controls), 25 and 26**, the regression gate
correction, a freeze exception limited to those, full requalification and amendment A7.

| Id | Decision | What was built |
| --- | --- | --- |
| FD-LB-24 | a rejection after the agreed review does not start the refund clock | no program change; tested again |
| FD-LB-25 | a withdrawal by the seller does not cost the buyer its refund, and cannot reset the clock without end | a rejection that shows the withdrawal counts as in time |
| FD-LB-26 | every milestone contract needs a review of at least 72 hours; approving stays possible at once | enforced when terms are proposed |

**Controls on FD-LB-24.** The founder's message names none, so these are the ones in the
code, for confirmation:

1. It applies only if the buyer let the whole review pass, which is now 72 hours or more.
2. It does not apply when the seller withdrew the evidence (FD-LB-25).
3. The rejection is marked on chain (`rejectedLate`), so clients and the indexer can show it.
4. The seller keeps every way to answer, without a time limit: deliver again within the
   agreed count, dispute, or refund.
5. Either party may dispute, and both may sign a division. Approved tranches and those
   already due stay payable.
6. Users must be told: [client rule 6](maep-specification.md#rules-for-every-client) and
   the [legal brief](../legal/escrow-legal-review-brief.md).

What stays, knowingly: if the seller is gone or refuses, such a tranche is locked, and it
can be used to dispute the rest.

## Not approved

Creating the pause account or naming its key; a resolver or dispute fallback; any other
new authority; acceptance of A1 to A7;
merge; deployment; upgrade; mainnet; custody activation; live transactions; authority
changes; archive deletion; history rewriting.

## Settled by the LB-04 commission

| Id | How |
| --- | --- |
| FD-LB-01 | opt-in release to the seller after the review, agreed before funding |
| FD-LB-05 | delivery claims need qualifying evidence |

## Open decisions

FD-LB-11 to 14 are unanswered. The work assumes yes and is reversible.

| Id | Question | Recommendation |
| --- | --- | --- |
| FD-LB-04 | 365-day maximum horizon | accept |
| FD-LB-06 | Five custody signers and their environments | name them |
| FD-LB-07 | Ownership of `9D2J…` | confirm or disclaim; never reuse the ID |
| FD-LB-08 | May unfunded v1 agreements stop being fundable? | yes; devnet held 4 on 2026-12-22 |
| FD-LB-09 | Permissionless payouts go only to the recipient's associated token account | accept; implemented for expiry and release |
| FD-LB-10 | Provide the nine recovered LOCK-FD06 to LOCK-FD14 summaries | ratified on 2026-12-24, but not received |
| FD-LB-11 | Adopt the SBPF v3 toolchain (Agave 4.5.2, platform-tools v1.58), keeping Anchor 0.30.1 | yes; devnet accepts nothing older |
| FD-LB-12 | Move the SkillSpector pin from 2.11.2 to 2.14.0 | yes; the current pin cannot pass its own gate |
| FD-LB-13 | Accept that a devnet Escrow upgrade cannot be rolled back, and adopt the recovery build instead | yes |
| FD-LB-14 | Publish the two plugin skill updates | yes, after reading them |
| FD-LB-16 | Merge the web read-model patch | yes, once an Escrow release exists; the v1 reader fix is worth taking now |
| FD-LB-17 | Extend devnet's Escrow by 205,336 bytes before SIMD-0685 can remove that option | decide with the upgrade; a fee and no new rent, because the account already holds 2.99 SOL and needs 2.04; no authority, but a live transaction |
| FD-LB-20 | Numbers I chose for the approved features: redelivery window of at least 72 hours and at most 365 days, at most 10 redeliveries, 72-hour rest between pauses | accept, or name others |
| FD-LB-21 | The token list: USDC only, mainnet and devnet. USDC's issuer can freeze a vault | accept for a first pilot, and tell users |
| FD-LB-22 | FT-FD04 (approved in FORTRESS) requires an on-chain binding between a Commerce agreement and its Escrow before integrated real-value use. Nothing implements it | keep the two unlinked in every client until it is designed; a new commission, not this one |
| FD-LB-23 | Who holds the pause key | a separate 2 of 5 multisig of the custody signers, no time lock; decide with FD-LB-06 |
| FD-LB-27 | A single payment (no tranches) has no refund clock after delivery. If the seller delivers and then withdraws its evidence, it cannot be released, but the buyer can only approve or dispute, and a dispute ends only by agreement. FD-LB-25 covers tranches, because only they can be rejected | accept for this candidate and tell users; offer the milestone contract, even with one tranche, when the buyer wants a refund clock |
