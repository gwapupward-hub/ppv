# Outstanding blockers

2026-12-24, after LB-06. **PPV is not production-ready.** No internal result closes any
row here.

| # | Blocker | State | Who can close it | Stops |
| --- | --- | --- | --- | --- |
| B1 | Independent external audit | not engaged | founder engages an auditor | any real value |
| B2 | Legal review | not engaged; [brief](../legal/escrow-legal-review-brief.md) ready | founder engages counsel | any real value; a longer notice period would change the program |
| B3 | Escrow governance | real multisig is 2 of 3, shares a signer, no time lock; 3 of 5 with 72 hours is approved | founder names five signers (FD-LB-06) and authorizes it | any upgrade |
| B4 | Disputes can lock money for good if one side refuses | by design until a resolver is allowed | legal review, then a separate authorization | users must be told; mainnet decision |
| B5 | Devnet still runs the released program, with OF-ESC-01 and RR13-001 unfixed | unchanged | an authorized upgrade, after B1 and B3 | using devnet's Escrow as proof of anything |
| B6 | The upgrade needs a program extension first, 205,336 bytes, and SIMD-0685 will remove that option | open (FD-LB-17) | founder, with the upgrade | the upgrade path |
| B7 | Commerce and Escrow are not linked on chain (FT-FD04) | not built; out of scope for LB-06 | a new commission (FD-LB-22) | integrated real-value use |
| B8 | LOCK-FD06 to 14: ratified, text not received | [register](founder-decision-register.md) | founder sends the nine summaries | proving that those policies are met |
| B9 | Pause key not named, account not created | by decision (FD-LB-23) | founder | the emergency stop |
| B10 | Amendments A1 to A7 proposed, none accepted | original target `e574c695…` stands | auditor and founder | a new audit target |
| B11 | Web app has no Escrow transaction screens | not built | a new commission | use by the public |
| B12 | Mainnet rules and feature gates not checked | no access from here | release owner | mainnet |
| B13 | Ownership of `9D2J…`, RR13-002 acceptance, FD-LB-04, 08, 09, 11 to 14, 16, 20, 21, 27 | open decisions | founder | tidy handoff; none blocks the audit |
