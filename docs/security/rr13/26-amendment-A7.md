# RR-13 amendment A7: withdrawn evidence, tranche review minimum (LB-06)

**Status: PROPOSED, 2026-12-24. Not a re-freeze. Not accepted. Not independently
audited.** This is also the A6-to-A7 change manifest.

## Preserved

Frozen target `e574c69570979081e34e0358673c62f87ba9220d`, `MANIFEST.sha256`, and the A1,
A3, A4, A5 and A6 documents and manifests are unchanged. The A6 candidate stays
reproducible at `30e7707303b532d597e9ac3a77a751a425d746aa`. `MANIFEST-A6.sha256`
describes the tree at `38874a2`; check it there, not here, because A7 changes files it lists.

## Change (invalidating: custody source, IDL, binary)

Only `ppv_escrow`. Core and Commerce source, binaries and IDLs are identical to A6.

| Item | A6 | A7 |
| --- | --- | --- |
| Program source | `dc908edd…` | `8ced9dc5740056ca32773497b8d65a46f478936b` |
| Commit for the auditor | `30e77073…` | `53d6e7a1f43afb87662353bfc2fd7f50d4973b9b` |
| Binary | `4ebb77a6…`, 791,648 bytes | `d2eaa9156ced004299d4b618b42711b20b8155fc2e33771f85546f1d232115d7`, 793,072 bytes |
| IDL | `4682ad42…` | `45b3af862416cd6131f5b6f05ceaa7168876ae3d6cc1f81ec46c28a19d7844e2` |
| Recovery build | `9e61b020…`, 768,352 bytes | `fdd75e5368c9a52eb2620db31978eac4d4710f730daaabdca710f1ac2f1a2332`, 769,776 bytes |
| Instructions, accounts, events, sizes, error codes | | no change |
| Behaviour | | `reject_milestone` and `propose_terms` only |

Approved by the founder on 2026-12-24: FD-LB-24 (no program change), 25, 26, the
regression gate correction and this amendment.

## Program files

| File | Change |
| --- | --- |
| `instructions/delivery.rs` | new `is_rejection_late`: a rejection after the review is late unless it shows this delivery's withdrawn evidence. Half-supplied evidence is refused |
| `instructions/milestone.rs` | `reject_milestone` uses it. The optional `evidence` and `core_proof` accounts already existed |
| `state/proof.rs` | new `is_withdrawn`, split out of `require_release_impossible`, whose meaning is unchanged |
| `state/terms.rs`, `instructions/terms.rs` | the 72-hour minimum review applies to every milestone contract |
| `errors.rs` | the text of `ReviewTooShort`; this alone changes the IDL |
| `state/milestone.rs` | comment |

## New authority

None.

## What a reviewer should challenge

1. Money now returns to the buyer after a rejection that comes **after** the review, if the
   seller revoked the evidence. Can a buyer bring that about without the seller's signature?
2. Can evidence of another tranche, submission or agreement, or another Core record, be
   passed off as this delivery's?
3. Can a seller still start the clock again without end, or stop it by anything but a
   delivery within the count or a dispute?
4. Under `Manual`, a rejection after the review that presents wrong evidence is now
   refused, where it used to be ignored. Does that block a buyer who has a right to reject?
5. A buyer who leaves the evidence out is marked late for good. Is the client rule enough?
6. A single payment has no such clock after delivery (FD-LB-27, open).

## Also changed, not custody source

| Files | Change |
| --- | --- |
| `sdk/src/instructions.ts`, `sdk/src/escrow/states.ts`, `scripts/lib/escrow-instructions.mjs` | the proposal builder refuses a tranche review under 72 hours; client rules in comments |
| `scripts/verify-f1.sh`, `scripts/test/f1.test.mjs` | F1 and CI run every deterministic in-process suite |
| `.github/workflows/qualify-candidate.yml` | also starts on this branch. Same jobs, read-only token |
| `scripts/mutation-qualify-guards.sh`, `tests/harness/mutate.py` | 8 new removed-guard checks, 128 in all; 8 rewritten for moved code |
| `tests/**` | 14 new fixed tests, 2 replaced; [tests that had to change](../../lockbox/lb06-remediation-report.md#tests-that-had-to-change) |

**Disclosed deviation.** `14-change-control.md` allows only additions to `tests/**`. Two
tests were reversed or replaced because FD-LB-25 and 26 reverse the rule they tested.

## LOCK-FD06 to LOCK-FD14

The founder ratified the recovered policy summaries through this amendment. The summaries
were not received, so none is quoted, dated otherwise or mapped here
([register](../../lockbox/founder-decision-register.md)).

## Inventory

`MANIFEST-A7.sha256`: the paths of `MANIFEST-A6.sha256` plus the new files, as they are
with this amendment. From the repository root: `grep -v '^#' docs/security/rr13/MANIFEST-A7.sha256 | sha256sum -c`.
Not an attestation.
