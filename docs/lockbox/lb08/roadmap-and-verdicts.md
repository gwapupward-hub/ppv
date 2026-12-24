# Verdicts, roadmap and founder decisions (CR-10)

**Written by the same AI engineering process that did the work. It is not an independent review,
and neither verdict allows a deployment.**

| Track | Verdict | Means |
| --- | --- | --- |
| **A: PPV Verification** | **GO WITH CONTROLS** | go on to the next *qualification* step: interviews, then a small devnet pilot after the controls below. Not public, not sold, not mainnet |
| **B: PPV Escrow** | **NO-GO** | no activation, no real value, no paid audit of A7. Design may continue |

## Why A may go on

| Claim | Evidence |
| --- | --- |
| It works without Escrow and without a token program | [isolation test](tests/track-a-isolation.ts), 5 of 5 on A7 *and* on devnet's exact bytes |
| Signatures bind one exact version; what was not agreed is refused | same test: `StaleVersion`, `TermsHashMismatch`, `NotAParty`, `BadState` |
| The app refuses mainnet and Escrow requests | source and 664 of 664 unit tests at `518d425` |
| Core and Commerce source and bytes are the A7 ones | manifest, [log](../evidence/lb08-checks.txt) |

**Controls before any outside user:** agreement texts stored safely with an end date and deletion (TA-9); a public check that needs no account (TA-5); an
Escrow fault cannot stop Track A (TA-4); honest wording on every screen (TA-8, FD-LB-59); a short test notice and consent; invited people only, test data only.

**What it may not claim:** that people want it. Nothing shows that yet. Nor that a devnet record lasts.

## Why B may not

| Claim | Evidence |
| --- | --- |
| A buyer can block a delivery and collect; a seller can stop a refund; a tranche can die | [eight findings](baseline-reconciliation.md#the-eight-findings), reproduced on A7 on 2026-12-24 |
| Money can lock for good | `standoffs.ts`, 11 of 11 |
| A signed contract is not tied to its escrow | [binding](commerce-escrow-binding-spec.md): 2,500,000 signed, 9,999,999 accepted |
| No outside audit, legal advice, signers or limits | [21 of 24 gates open](custody-activation-gates.md) |

No way to take the other side's money, or to pay twice, was found. That is not proof that none exists.

## Roadmap

| Step | Track A | Track B | Costs money? | Stop if |
| --- | --- | --- | --- | --- |
| **1. Now** | ten interviews; fill in the [intake form](legal-entity-research.md#intake-questionnaire-the-founder-fills-this-in-before-any-request-goes-out) | nothing built; decide A8's scope | no | nobody has the problem |
| **2.** | fix TA-4, 5, 8, 9; file proofs and invitation | send quote requests, *if allowed* | quotes no | |
| **3.** | pilot: ten users, devnet, six weeks | counsel answers on silence, locks, control | counsel yes | fewer than five finish, or none would pay |
| **4.** | outside review; terms and privacy; separate signers | A8 with the binding, full requalification | reviews yes | a critical finding |
| **5.** | mainnet for Core and Commerce, own authorization | audit of A8; five signers and drill | yes | |
| **6.** | direct-payment invoices | devnet upgrade through the new multisig, real use | yes | |
| **7.** | | small real-value pilot under limits, own authorization | yes | any open gate |

Track B's steps 4 to 7 should wait until Track A shows demand, unless a customer is asking for escrow.
A8 can be built earlier, but an audited program that nobody uses goes stale.

## Money

| | Track A | Track B |
| --- | --- | --- |
| Outside review | 7,000 to 20,000 dollars for the programs; web part unknown | 60,000 to 150,000, plus additions and fix rounds |
| Counsel | part of the first opinion | 10,000 to 80,000 for the first opinion (assumption) |
| Income after a year | 3 to 356 dollars a month in the [three cases](commercial-mvp.md#conservative-projection) | none assumed |

## Founder decisions

Nothing below is approved. **The first five matter most.**

| Id | Question | Recommendation |
| --- | --- | --- |
| **FD-LB-51** | Start Track A's demand test: interviews now, then a pilot of ten invited users on devnet? | **yes** |
| **FD-LB-54** | Commission the smallest product in the web repository: file proof, public check, invitation, TA-4 and TA-8 | **yes, after the interviews** |
| **FD-LB-55** | Fix text storage first, and measure use without content | **yes, before any outside user**, whatever else is decided |
| **FD-LB-58** | Both repositories are public, with unfixed findings in them. Keep them so, or make them private until A8? | **your call.** No real value is exposed. Private is safer for Escrow; public supports open verification later. Making it private does not take back what was read |
| **FD-LB-28, 29** | Entity and country | fill in the intake form; counsel can then answer |

**Track A**

| Id | Question | Recommendation |
| --- | --- | --- |
| FD-LB-52 | First customers | freelancers and small agencies, reached through Web3 teams and GWAP users |
| FD-LB-53 | Pricing | checking free; ask pilot users for money by hand; no plan yet |
| FD-LB-59 | Correct the public PPV page, which says Escrow compares proof with terms | yes |
| FD-LB-60 | Separate Core and Commerce signers from Escrow's, with a time lock | yes, before mainnet |
| FD-LB-61 | Mainnet for Core and Commerce | not now: after pilot, review and terms |

**Track B: architecture**

| Id | Question | Recommendation |
| --- | --- | --- |
| FD-LB-38 | Lift the freeze for A8 | yes in principle, [this scope](a8-remediation-design.md#if-authorized-scope-and-gates); timing after step 3 |
| FD-LB-48 | Binding: Escrow recomputes the signed terms | yes, the [new specification](commerce-escrow-binding-spec.md), with A8 |
| FD-LB-50 | Fix the web check now | yes |
| FD-LB-45 | Must new agreements end silence with a release? | preselect now; force only after counsel |
| FD-LB-46 | Partial concession and recorded offers in A8? | partial concession yes if A8 is built; silence rules after counsel |
| FD-LB-47 | FD-LB-24 wording | accept; the dead tranche is fixed in A8 |
| FD-LB-57 | Stop offering single payments | in our app yes; in the program with A8 |
| FD-LB-49 | Order | Track A demand, counsel, A8, audit |
| FD-LB-04, 08, 09, 11 to 14, 16, 20, 21, 40 | as in [LB-07](../lb07/next-sprint-decisions.md) | unchanged |

**Governance**

| Id | Question | Recommendation |
| --- | --- | --- |
| FD-LB-56 | Adopt the [governance framework](governance-framework.md) | yes |
| FD-LB-06, 31 | Five signers | look for them now; no date |
| FD-LB-07, 17, 23, 34 to 37 | as in LB-07 | unchanged. 35: 72 hours; ask counsel about consumers |

**Legal and money**

| Id | Question | Recommendation |
| --- | --- | --- |
| New authorization | Send the three [drafts](external-assurance.md#drafts)? | counsel first, once the form is filled in; Track A review at step 3; Track B only after A8 |
| FD-LB-41, 42 | Budgets | set after quotes |
| FD-LB-44 | Exposure limits | needed before step 7 |

| Kind | What |
| --- | --- |
| Verified in LB-08 | the evidence named beside each claim |
| Inherited | A7's full qualification |
| Assumption | order, prices, projection |
| Unresolved | every decision above |
