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

## LOCK-FD06 to LOCK-FD14: BLOCKED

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

## Not approved

Creating the pause account or naming its key; a resolver or dispute fallback; any other
new authority; acceptance of A1 to A6;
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
| FD-LB-10 | Provide the LOCK-FD06 to LOCK-FD14 texts | needed for traceability |
| FD-LB-11 | Adopt the SBPF v3 toolchain (Agave 4.5.2, platform-tools v1.58), keeping Anchor 0.30.1 | yes; devnet accepts nothing older |
| FD-LB-12 | Move the SkillSpector pin from 2.11.2 to 2.14.0 | yes; the current pin cannot pass its own gate |
| FD-LB-13 | Accept that a devnet Escrow upgrade cannot be rolled back, and adopt the recovery build instead | yes |
| FD-LB-14 | Publish the two plugin skill updates | yes, after reading them |
| FD-LB-16 | Merge the web read-model patch | yes, once an Escrow release exists; the v1 reader fix is worth taking now |
| FD-LB-17 | Extend devnet's Escrow by 203,912 bytes before SIMD-0685 can remove that option | decide with the upgrade; a fee and no new rent, because the account already holds 2.99 SOL and needs 2.04; no authority, but a live transaction |
| FD-LB-20 | Numbers I chose for the approved features: redelivery window of at least 72 hours and at most 365 days, at most 10 redeliveries, 72-hour rest between pauses | accept, or name others |
| FD-LB-21 | The token list: USDC only, mainnet and devnet. USDC's issuer can freeze a vault | accept for a first pilot, and tell users |
| FD-LB-22 | FT-FD04 (approved in FORTRESS) requires an on-chain binding between a Commerce agreement and its Escrow before integrated real-value use. Nothing implements it | keep the two unlinked in every client until it is designed; a new commission, not this one |
| FD-LB-23 | Who holds the pause key | a separate 2 of 5 multisig of the custody signers, no time lock; decide with FD-LB-06 |
| FD-LB-24 | A rejection that comes after the agreed review does not start the refund clock. If the seller is then gone **or simply refuses**, that tranche stays locked, and either party can use it to dispute at any time, which also holds every other tranche that has not yet lapsed or fallen due | accept; the alternative lets a buyer who ignored a delivery for years take the money back |
| FD-LB-25 | With a release agreed, a seller can withdraw its evidence after the review, or in its last seconds. It gives up the payment, but the buyer can then only reject late, so its money is locked. Should that rejection start the refund clock after all? | yes: the seller caused it, and still gets its full window to answer. A small program change, best made before the audit; it needs a new review. It must cover every withdrawal by the seller, whenever it happens. Not made, because it changes who gets the money |
| FD-LB-26 | The program accepts a review too short to use on a milestone contract without a release, where it cancels the refund rule. Require 72 hours there too? | yes, together with FD-LB-25 |
