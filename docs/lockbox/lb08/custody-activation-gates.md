# Custody activation gate register (Track B)

**CUSTODY GATE: CLOSED. PPV is not production-ready.** It updates the
[LB-07 register](../lb07/custody-activation-gates.md); requirements not repeated here stand. All gates
closed with evidence would still need a separate written authorization. Track A's gates are
[separate](release-tracks.md#track-a-acceptance-matrix), and passing them closes nothing here.

| Gate | About | State | Changed in LB-08 |
| --- | --- | --- | --- |
| CG-1 | Findings R1 to R8 decided and requalified | open | [designs](a8-remediation-design.md) ready; findings reproduced again |
| CG-2 | FD-LB-24 wording, dead tranche | open | design ready |
| CG-3 | Bounded buyer silence (LOCK-FD11) | open | design ready; waits for counsel |
| CG-4 | Locks in disputes | open | [new proposal](dispute-recovery.md): partial concession |
| CG-5 | Commerce–Escrow binding | **not built** | **requirement tightened**: Escrow must *recompute* the signed terms |
| CG-6 | All suites on the final commit | passed for A7 (inherited) | 89 tests repeated; A8 reopens it |
| CG-7 | Two independent builds | passed for A7 (inherited) | hosted build passed again on the LB-07 commit; A8 reopens it |
| CG-8 | External audit | not engaged | [scope and draft request](external-assurance.md) |
| CG-9 | Written legal advice | not engaged | [research and draft request](legal-entity-research.md); entity and country undecided |
| CG-10 | Amendments accepted | none accepted | |
| CG-11 | 3 of 5, independent, 72 hours | fails | [framework](governance-framework.md); signers pending |
| CG-12 | Every signer shown able to act | not shown | drill described |
| CG-13 | Mainnet refuses other upgrade authorities | not built | |
| CG-14 | Core and Commerce separate from custody signers | fails | also a Track A gate (TA-12) |
| CG-15 | Pause key created and tested | not created | |
| CG-16 | Squads on mainnet checked | not checked | |
| CG-17 | Escrow screens with UP-1 to UP-13 | not built | |
| CG-18 | Web check hashes the terms | fails | reproduced again; exact fix specified |
| CG-19 | Token list and exposure limits | limits: none | |
| CG-20 | Alerts and incident drill | not built | list of alerts and steps |
| CG-21 | Payouts possible without PPV | passed in tests | repeated (`standoffs.ts`) |
| CG-22 | Devnet upgrade and real use | not started | devnet still runs the old program |
| CG-23 | Mainnet program and feature rules | not checked | |
| CG-24 | PF-05, PF-06 | not authorized | |

**24 gates: 3 pass, for A7 or tests only; 21 open.** LB-08 closed none.

| Kind | What |
| --- | --- |
| Verified in LB-08 | the reproductions behind CG-1, 2, 18, 21 |
| Inherited | CG-6, 7, 11, 12, 14, 22 |
| Unresolved | every gate not marked passed |
