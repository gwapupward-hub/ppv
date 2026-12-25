# RR-13 amendment A6: signed split, redelivery limit, ingress pause (LB-05)

**Status: PROPOSED, 2026-12-23. Not a re-freeze. Not accepted. Not independently
audited.**

## Preserved

Frozen target `e574c69570979081e34e0358673c62f87ba9220d`, `MANIFEST.sha256`, and the A1,
A3, A4 and A5 manifests are unchanged. The LB-04 candidate stays reproducible at
`efa7c72`.

## Change (invalidating: custody source, IDL, binary)

Only `ppv_escrow`. Core and Commerce source, binaries and IDLs are identical to A5.

| Item | A5 | A6 |
| --- | --- | --- |
| Source commit | `efa7c72` | `dc908edd9a7f82c330d870c94beca707f53328a0` |
| Binary | `6b339506…`, 672,696 bytes | `4ebb77a6…`, 791,648 bytes |
| IDL | `37e99133…` | `4682ad42…` |
| Recovery build | `270eb3dd…`, 648,704 bytes | `9e61b020…`, 768,352 bytes |
| Instructions | | added: `split_dispute`, `create_pause`, `set_pause_authority`, `pause_ingress`. Changed: `propose_terms` and `accept_terms` take a redelivery limit; `initialize_agreement` and `fund` take the pause address |
| Accounts | | new: one pause account. Terms use 9 reserved bytes and tranches 1; no size changes |
| Errors | | appended only; no existing code moved |
| Events | | added: `DisputeSplit`, `PauseAuthoritySet`, `IngressPaused`. `TermsProposed` and `TermsAccepted` gained `redelivery`, `ObligationExpired` gained `deliveries` |

Approved by the founder on 2026-12-23: FD-LB-02 (the signed split only), 03, 15, 18, 19.

## New authority

**One:** a pause key, named by the upgrade authority. It can stop new agreements and
deposits for up to 72 hours and must then rest as long. It cannot move, hold or redirect
funds or touch an existing agreement. The account exists on no cluster.

## What a reviewer should challenge

1. **Money can now return to the buyer after a timely delivery**, when a rejection goes
   unanswered. A founder decision and an exception to LB-02B. Can a buyer force it against
   a seller who is paying attention?
2. The redelivery window beside an open dispute, the delivery deadline, grace and
   evidence that was rejected or withdrawn.
3. `split_dispute`: two signers, exact sum, each account owned by its party, once.
   Including approved tranches nobody has paid yet.
4. The `pause` account is unchecked in `initialize_agreement` and `fund`: its address is
   enforced, its owner decides whether it is read. Can either be made to look absent?
5. Can the pause be extended, chained or reset, for example by naming a new key?
6. Reserved bytes: terms written by the LB-04 build would read as a zero-second window.
   That build was never deployed and **must not be**. The snapshot of devnet's 93 PPV
   accounts (2026-12-22) holds no terms account.
7. The token list is enforced by the SDK only.

Known and unresolved: [audit package, section 5](../../audit/README.md).

## Also changed, not custody source

SDK, indexer (events that name no agreement), custody script, tests, 38 new removed-guard
checks.

## Inventory

`MANIFEST-A6.sha256`: the paths of `MANIFEST-A5.sha256` plus the new source and test files,
as they are with this amendment. Not an attestation.
