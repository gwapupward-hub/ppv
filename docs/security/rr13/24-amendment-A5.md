# RR-13 amendment A5: release after review, delivery evidence, recovery build (LB-04)

**Status: PROPOSED, 2026-12-22. Not a re-freeze. Not independently audited.**

## Preserved

Frozen target `e574c69570979081e34e0358673c62f87ba9220d`, `MANIFEST.sha256`, and the
A1, A3 and A4 manifests are unchanged. The LB-03 candidate stays reproducible at
`598c6d7`.

## Change (invalidating: custody source, IDL, binary)

Only `ppv_escrow`. Core and Commerce source, binaries and IDLs are identical to A4.

| Item | A4 | A5 |
| --- | --- | --- |
| Binary | `d1cbce5c…`, 597,136 bytes | `6b339506…`, 672,696 bytes |
| IDL | `626b3d21…` | `37e99133…` |
| Instructions | | `release_agreement`, `release_milestone` added; `propose_terms` and `accept_terms` take a policy; `accept_terms` also takes the tranche count; deliveries take evidence; `open_dispute` may take a tranche; `open_dispute` and `reject_milestone` may take dead evidence |
| Account sizes | | unchanged; new fields use reserved bytes |
| Errors, events | | appended only |
| Recovery build | none | `ingress-closed`, `270eb3dd…`, 648,704 bytes |

No authority was added. No instruction lets PPV move, hold or redirect funds.

## What a reviewer should challenge

1. **A new way to pay without the buyer's signature at that moment.** The claim is that
   it always rests on a policy both signed before funding, evidence the seller named,
   and a review the buyer let pass. `release.rs`, `terms.rs`, `proof.rs`.
2. The boundary second between "the buyer may still object" and "anyone may release",
   for whole agreements, tranches, rejected evidence and disputes.
3. The one exception to that boundary: after the review the buyer may still object to a
   delivery whose evidence was rejected in time or withdrawn. The claim is that such a
   delivery can never be released, so no payment is outrun (`delivery.rs`).
4. Evidence binding: one proof, one delivery, one tranche, one submission.
5. Optional accounts. Leaving one out must never relax a rule on a v2 agreement.
6. Disputes: refused before a delivery when a release was agreed; which tranches one
   dispute holds.
7. Permissionless payouts go only to the recipient's associated token account.
8. The recovery build differs from the candidate only in refusing two instructions.
9. The tests that now run in process (LiteSVM), because a 72-hour review cannot be
   waited out on a validator.
10. `tests/escrow.ts` now expects three named events in a delivery transaction, not one.

Known and unresolved: the standoffs in
[the dispute proposal](../../lockbox/dispute-policy-proposal.md).

## Also changed, not custody source

Indexer, SDK and scripts for transaction version 1 and the new interface; the upgrade
verifier refuses growth a multisig cannot execute; CI for isolated branches;
JavaScript lockfile fixes ([RR13-002](23-rr13-002-classification.md)).

## Inventory

`MANIFEST-A5.sha256`: the paths of `MANIFEST-A4.sha256` plus the new source, test, build
and rehearsal files, as they are with this amendment. Not an attestation.
