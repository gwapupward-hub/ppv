# RR-13 amendment A3: MAEP and permissionless expiry (LB-02)

**Status: PROPOSED, 2026-12-22. Not a re-freeze. Not independently audited.**

## Change (invalidating: custody, state layout, interface)

| Item | Change |
| --- | --- |
| New account | `AgreementTerms`, `["terms", agreement]` |
| New instructions | `propose_terms`, `accept_terms`, `propose_extension`, `accept_extension`, `expire_agreement`, `expire_milestone` |
| Guards | `fund`, `mark_completed`, `open_dispute`, `select_counterparty`, `submit_milestone`, `create_milestone` consult the terms |
| State | agreement schema v2; `expired_total`, tranche `delivery_deadline` in reserved bytes; `MilestoneState::Expired` |
| Clients | SDK, indexer, release scripts updated; `devnet-escrow-custody.mjs` is not |

Specification: [../../lockbox/maep-specification.md](../../lockbox/maep-specification.md).
Governance changes are documents only; a future authority change (custody set,
time lock, pause) needs its own amendment.

## Internal review findings (AI reviewer, not an external audit)

| Finding | State |
| --- | --- |
| A seller that missed its deadline could dispute and block expiry | fixed `a7eea7e`, tests M25, M26 |
| Seller-executed expiry counted as a voluntary refund | fixed `a7eea7e`, test M27 |
| Mixed settled and expired contract reported the buyer's destination | fixed |
| SDK instruction builders not updated | fixed, parity test |
| Expired unclaimed bounty scored against the default key (SDK) | fixed after `a7eea7e`, unit test |
| Early dispute, before the deadline, still blocks expiry | open, founder decision FD-LB-05 |
| Devnet custody script cannot run against this program | open |
| Unfunded v1 agreements cannot be funded | open, founder decision |
| Expiry accepts any buyer-owned token account, not only the associated one | open, founder decision |
| Extensions close with the agreement deadline, not the tranche's | open, documented limit |

## Inventory

`MANIFEST-A3.sha256`: the paths of `MANIFEST.sha256` plus the new program
sources, as they are with this amendment. It is not an attestation.
