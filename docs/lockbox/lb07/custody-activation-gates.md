# Custody activation gate register

**CUSTODY GATE: CLOSED. PPV is not production-ready.** Real value needs *every* gate below
closed with evidence, and then a separate written authorization from the founder. Closing
gates never opens custody by itself. This adds to [deployment-gates.md](../../deployment-gates.md)
and weakens nothing in it.

| Gate | Requires | State on 2026-12-24 | Who closes it |
| --- | --- | --- | --- |
| **Program** | | | |
| CG-1 | Review findings R1 to R8 decided; fixed ones requalified | **open**, new | founder, then engineering |
| CG-2 | FD-LB-24 wording and the dead tranche decided | **open** | founder |
| CG-3 | LOCK-FD11: buyer silence is bounded, or the exception is accepted in writing | **open** | founder, after counsel |
| CG-4 | Locks in disputes: rule built, or accepted with limits and disclosure | **open** | founder, after counsel |
| CG-5 | Commerce–Escrow binding on chain (FT-FD04) | **not built** | new commission |
| CG-6 | Fixed, randomized, removed-guard, upgrade and recovery suites pass on the final commit | passed for A7 (inherited); must be repeated for any change | engineering |
| CG-7 | Two independent machines build the same bytes | passed for A7 (inherited) | engineering |
| **Independent review** | | | |
| CG-8 | External audit of the final commit; critical and high findings fixed and checked again | **not engaged** | auditor |
| CG-9 | Written legal advice for the actual entity and users | **not engaged** | counsel |
| CG-10 | Amendments and audit target accepted (A1 to A7, and any A8) | **none accepted** | founder |
| **Governance** | | | |
| CG-11 | Escrow under 3 of 5, five independent signers with evidence, 72-hour lock | **fails**: 2 of 3, shared signer, no lock | founder |
| CG-12 | Every signer proven able to act; drill passed | **not shown**: no proposal was ever made on either multisig | founder |
| CG-13 | Mainnet: the release refuses any upgrade authority that is not the approved multisig (LOCK-FD13) | **not built** | engineering |
| CG-14 | Core and Commerce separated from custody signers, with a lock | **fails** | founder |
| CG-15 | Pause key named, account created, tested | **not created** | founder |
| CG-16 | Squads on mainnet unchangeable and matching its audited source | **not checked** | engineering, needs mainnet read access |
| **Users and operations** | | | |
| CG-17 | Escrow screens exist and meet UP-1 to UP-13; counsel approved the text | **not built** | new commission |
| CG-18 | The web binding check hashes the document (CA-1) | **fails** | web repository |
| CG-19 | Token list and exposure limits per agreement, per user and in total, enforced and watched | list: client rule; **limits: none** | founder sets the numbers |
| CG-20 | Alerts on proposals, authority changes, the pause and vault totals; incident drill done | **not built** | engineering |
| CG-21 | Payouts can be triggered by a user without PPV | shown in tests | engineering, for the real app |
| **Release path** | | | |
| CG-22 | Devnet: extension, upgrade through the new multisig, a period of real use | **not started**; devnet still runs the old program, with OF-ESC-01 and RR13-001 unfixed | founder, step by step |
| CG-23 | Mainnet program and feature rules checked on mainnet | **not checked** | engineering |
| CG-24 | PF-05 and PF-06 | **not authorized** | founder |

**Count: 24 gates. Three have passing evidence (CG-6, 7 and 21), all for A7 or for tests only.
Twenty-one are open.** If A7 changes, CG-6 and CG-7 open again.

Shortest order: CG-9 first, because counsel's answers can change the program; then CG-1 to 5;
CG-6 and 7; CG-8; and beside all of it CG-11 to 16, which depend only on people.

| Kind | What |
| --- | --- |
| Verified in LB-07 | CG-11, 12, 14 on devnet; CG-1, 2, 18 by proof; CG-21 by the standoff tests |
| Inherited | CG-6, 7 and 22 |
| Unresolved | every gate not marked passed |
