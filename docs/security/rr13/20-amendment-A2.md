# RR-13 amendment A2: OF-ESC-01 and OF-ESC-02 remediation (FORTRESS A2 / LB-01)

**Status: PROPOSED, 2026-12-22. Not a re-freeze. Not independently audited.**

## Preserved

Frozen target `e574c69570979081e34e0358673c62f87ba9220d`, `MANIFEST.sha256` and
amendment A1 are unchanged. No earlier review covers anything below.

## Change (invalidating: custody authorization)

| Item | Change |
| --- | --- |
| New instruction | `approve_settlement`: buyer only, bound to amount, recipient, terms hash and cited evidence |
| `settle` | requires `Approved`; may cite only the approved evidence, or nothing |
| `approve_milestone`, `reject_milestone` | bound to the submission number; approval also to amount, recipient, terms and evidence |
| Disputes | refused on `Approved`; approved tranches stay payable while `Disputed` |
| State | `AgreementState::Approved`; `approved_evidence` and `submission_count` in reserved bytes |
| Events | `SettlementApproved`, `MilestoneApprovalBound` |

A2 has **no standalone source tree**: it was developed with
[A3](21-amendment-A3.md) and both are inventoried in `MANIFEST-A3.sha256` at
`a7eea7e`. The minimal A2-only prototype is the unapplied patch at `5fc82e8`; it
lacks the submission binding and is superseded.

## Evidence

`tests/authorization.ts` (G1 to G15), `tests/invariants/authorization.invariant.ts`
and the guard mutation runner `tests/harness/mutation-qualify.sh`. Results are in
[the consolidated report](../../lockbox/consolidated-report.md).

## Changed expectations

Existing custody tests now approve before settling. Previously qualified
properties are retained; the protocol invariant state machine gained one edge
(PPV-P10, thirteen).
