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

LB-04 asks for the exact approved texts "supplied by the founder". They are not in
this session, this repository, the FORTRESS register at `e70a732`, or any message or
upload received here. The 2026-12-22 message approves them by number only. No text is
reconstructed and no number is mapped to a feature. **Needed from you: the nine
texts** (FD-LB-10). Policies that are implemented are mapped below by commission
clause instead, so the mapping can be finished as soon as the texts arrive.

## Approved policy to implementation

| Approved in | Policy | Implementation | Tests | Evidence |
| --- | --- | --- | --- | --- |
| D1 to D5 | buyer-authorized settlement | `approve_settlement.rs`, `milestone.rs` | `tests/authorization.ts` | guard mutants |
| LB-02A, LB-02B | agreed deadlines, permissionless expiry | `terms.rs`, `expire.rs` | `tests/maep.ts` | same |
| LB-04A | release after review, evidence-bound delivery | `release.rs`, `delivery.rs`, `open_dispute.rs` | `tests/svm/conditional.ts` | same |
| LB-02D, LB-04F | 2 of 3, 3 of 5, 48 to 72 hour lock | not a program change | `tests/rehearsal/governance.ts` | local rehearsal only; real multisigs unchanged |
| LB-04F | recovery build | feature `ingress-closed` | `tests/rehearsal/recovery.ts` | [package](recovery-package.md) |
| LB-04B | dispute policy | none: proposal | `tests/svm/standoffs.ts` | [proposal](dispute-policy-proposal.md) |
| LB-02E, LB-04F | ingress pause | none: design | none | [design](governance-qualification.md) |

## Other registers, unchanged

* FINALITY: FD01 (with conditions), FD13 to FD17 approved; FD18 deferred.
* FORTRESS: FT-FD01 to FT-FD10 as recorded at `e70a732` on
  `fortress/ft-00-governance` (not merged here). FT-FD03's research status is
  superseded by D1 to D5.

## Not approved

A pause, resolver, dispute fallback or other new authority; acceptance of A1 to A5;
merge; deployment; upgrade; mainnet; custody activation; live transactions; authority
changes; archive deletion; history rewriting.

## Settled by the LB-04 commission

| Id | How |
| --- | --- |
| FD-LB-01 | opt-in release to the seller after the review, agreed before funding |
| FD-LB-05 | delivery claims need qualifying evidence |

## Open decisions

LB-04 did not answer FD-LB-11 to 14. The work assumes yes and is reversible.

| Id | Question | Recommendation |
| --- | --- | --- |
| FD-LB-02 | Bounded dispute resolution: mutual split, named resolver, fallback | approve the split; decide the resolver after legal advice; if one is named, require the even-split fallback |
| FD-LB-03 | Build the ingress-only pause and create its authority | yes, before real value; the time lock otherwise leaves deposits open for up to 72 hours |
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
| FD-LB-15 | 72 hours as the shortest review that may end in a release | accept, or name another |
| FD-LB-16 | Merge the web read-model patch | yes, once an Escrow release exists; the v1 reader fix is worth taking now |
| FD-LB-18 | A time limit on delivering a rejected tranche again, and what happens when it passes | decide with FD-LB-02; today there is none |
| FD-LB-19 | Which tokens Escrow may hold, given that an issuer can freeze the vault | allow only named tokens at first, such as USDC; enforce in clients |
| FD-LB-17 | Extend devnet's Escrow by 84,960 bytes before SIMD-0685 can remove that option | decide with the upgrade; about 0.22 SOL, no authority, but a live transaction |
