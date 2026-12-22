# Governance and upgrade security qualification (LB-02D, LB-02E)

Nothing here changes an authority. Chain reads are devnet, finalized, one RPC
provider, 2026-12-22.

## Observed

| | Core and Commerce | Escrow |
| --- | --- | --- |
| Multisig (Squads v4) | `74QtzVgvK5Ks7ttty8mWzpijyBdw145QPtLKBhDCCAxt` | `GEE6nE9xN4GsHGo8QHvyqNLH7eM7yLBrtFtfsmH9ip46` |
| Threshold | 2 of 3 | 2 of 3 |
| Time lock | 0 | 0 |
| Config authority | none | none |
| Members, all with all permissions | `58kuGbx…`, `2FFVcm9…`, `BJmFM4k…` | `HDkMBuf…`, `5y12g4G…`, `BJmFM4k…` |

`BJmFM4k7Q32CiCYSdoYkAhXdD5Sk3BegMh2cbEAsgSwJ` signs for both.

## Against the approved target

| Requirement | Status | Gap |
| --- | --- | --- |
| Core 2 of 3, Commerce 2 of 3 | PASS | one shared multisig serves both |
| Escrow 3 of 5 | FAIL | is 2 of 3 |
| No signer shared between custody and non-custodial | FAIL | one shared |
| Independent custody signers; separate signing and recovery environments | BLOCKED | five identified people and devices needed; no evidence exists |
| 48 to 72 hour upgrade time lock | FAIL | 0 |
| Multisig mandatory on mainnet | BLOCKED | no mainnet; enforce in the mainnet release gate |
| Single key only in isolated development | PARTIAL | see [the devnet program record](devnet-program-9D2J.md) |

## Squads evaluation

Fits: threshold approval, a per-multisig time lock, on-chain proposals anyone can
read, no config authority in the current setup. Limits: the time lock covers every
transaction of that multisig; the Squads program's own upgrade authority and audit
status were **not verified** and should be before mainnet; a proposal is only as
good as each signer's independent check of the buffer.

## Target procedure (proposed)

1. **Custody set:** five signers, none in Core or Commerce, hardware keys, no two
   sharing a device, seed location or cloud account. Threshold 3. Time lock
   172,800 to 259,200 seconds. Recovery material kept apart from signing devices.
2. **Proposal:** publish commit, binary and IDL hashes, buffer address and diff
   before the proposal opens.
3. **Verification:** reproducible build matches; an approver outside
   implementation signs off; `Verify escrow upgrade` passes; members compare the
   buffer themselves.
4. **Wait** the full time lock, then execute, then verify post-upgrade.

## Incidents

| Event | Response | Limit |
| --- | --- | --- |
| One signer lost or compromised | remaining members rotate it by threshold | still subject to the time lock |
| Two compromised (3 of 5) | cancel proposals, rotate | third compromise is total |
| Three or more lost | authority frozen for good; settlement, refund and expiry keep working | no further fixes; users must be migrated to a new program |
| Threshold compromised | publish; users exit during the time lock | users with no unilateral exit cannot leave |
| Upgrade fails to execute | program unchanged; close the buffer | |
| Defective upgrade | roll forward, or roll back only if no new state exists | see MAEP rollback caveat |

## Emergency ingress-only pause (design only, BLOCKED)

Blocks `initialize_agreement`, `fund` and `create_milestone`. Never blocks
delivery, approval, settlement, refund, concession, dispute or expiry. It moves no
funds and expires by itself after at most 72 hours. It needs a new authority,
which requires founder approval (FD-LB-03). Not implemented.

## Gaps in the current verifier

`scripts/verify-escrow-upgrade.mjs` checks two approvals and the current 2 of 3
record. It does not check a time lock, an independent security approval or 3 of
5. It must change when the custody set does.
