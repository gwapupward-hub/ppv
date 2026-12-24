# Decisions for the next sprint

Nothing here is approved. **The five that decide everything else come first.**

## Decide first

| Id | Question | Recommendation |
| --- | --- | --- |
| **FD-LB-32** | In what order? | **Counsel, then one last program change, then the audit.** Counsel's answers can change the program, and every change after an audit costs a second one |
| **FD-LB-38** | Lift the freeze for the review findings? | **Yes: R1, R3, R4, R5** and the second half of R2 (no dispute over undelivered work); document R6 to R8. Then full requalification and A8. Without this, do not buy an audit |
| **FD-LB-31** | Build the Commerce–Escrow binding in the same change? | **Yes, option B.** FT-FD04 requires it before integrated real value, and one audit then covers both. Say no if Escrow will first run without Commerce |
| **FD-LB-06** | Who are the five signers? | name them, with the [evidence](governance-migration-blueprint.md#signer-independence). If five independent people cannot be found, real value waits |
| **FD-LB-39** | Entity, country, consumers or businesses only? | counsel cannot quote or answer without it |

## Architecture

| Id | Question | Recommendation |
| --- | --- | --- |
| FD-LB-28 | LOCK-FD11 wants silence bounded; FD-LB-01 made it optional. Which counts? | keep it optional but preselected; decide again after counsel answers question 4 |
| FD-LB-29 | Commission a design for standing offers with an answer period? | yes, design only, after counsel. No resolver |
| FD-LB-30 | Final wording of the FD-LB-24 controls | accept the [corrected wording](fd-lb-24-control-matrix.md#discrepancies-for-founder-review), and fix the dead tranche through FD-LB-38 |
| FD-LB-33 | Fix the web binding check (CA-1) and the harness (CA-3) | yes, in the web repository, before any Escrow screen |
| FD-LB-40 | Approve UP-1 to UP-13 as binding for every Escrow screen | yes, subject to counsel |
| FD-LB-04 | 365-day maximum horizon | accept |
| FD-LB-08 | Stop unfunded version 1 agreements from being funded | yes |
| FD-LB-09 | Permissionless payouts only to the recipient's associated account | accept |
| FD-LB-20 | Window 72 hours to 365 days, at most 10 redeliveries, 72 hours between pauses | accept. Consider at least one redelivery, not zero |
| FD-LB-11, 12, 13 | SBPF v3 toolchain; SkillSpector pin; recovery build in place of rollback | yes to all three |
| FD-LB-14, 16 | Publish two skill updates; merge the web read-model patch | after reading them; when an Escrow release exists |

FD-LB-22 is replaced by FD-LB-31.

## Money

| Id | Question | Recommendation |
| --- | --- | --- |
| FD-LB-41 | Legal budget, first opinion | ask three firms for quotes; expect 10,000 to 80,000 dollars (my assumption) |
| FD-LB-42 | Audit budget | ask four firms; expect 60,000 to 150,000, plus fixes. Ask about the subsidy |
| FD-LB-43 | Permission to contact them | needed for either; share the documents, no keys. The audit package would go out under a confidentiality agreement if the repository is private |
| FD-LB-21 | USDC only | accept for a first pilot |
| FD-LB-44 | Exposure limits: per agreement, per user, in total | you set them. A total that you could repay yourself is a sensible first ceiling |

## Governance

| Id | Question | Recommendation |
| --- | --- | --- |
| FD-LB-34 | Change the existing multisig, or make a new one? | change it (way A) |
| FD-LB-35 | 48 or 72 hours, knowing it warns but does not let everyone out | 72, disclosed |
| FD-LB-36 | A harmless devnet proposal to show the current signers can act | yes. A live transaction: needs its own yes |
| FD-LB-37 | Read access to mainnet, to check Squads and the feature rules | yes, reading only |
| FD-LB-23 | Pause key | a separate 2 of 5 of the custody signers, without a lock |
| FD-LB-17 | Extend devnet's Escrow before SIMD-0685 removes the option | decide with the upgrade; the number of bytes changes with A8 |
| FD-LB-07 | Who owns `9D2J…`? | confirm or disclaim; also settles LOCK-FD12 |

## Legal

Counsel answers the 13 questions of the [brief](../../legal/escrow-legal-review-brief.md). The
four that can change the program: silence as acceptance; losing payment after a missed window;
duties for money locked for good; whether controlling upgrades makes GWAP a custodian.

## Proposed next commission, if you agree with the first five

**LB-08:** (1) request legal and audit quotes; (2) fix R1 to R5 as above, with the binding;
(3) full requalification and A8; (4) freeze again; (5) signer evidence and drill on a throwaway
devnet multisig. No deployment, no real value.
