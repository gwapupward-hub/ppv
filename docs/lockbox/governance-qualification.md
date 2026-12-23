# Governance and upgrade security qualification (LB-02D, LB-02E, LB-04F)

Nothing here changes an authority. Chain reads are devnet, finalized, one RPC
provider, 2026-12-22 and 2026-12-23.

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

## Rehearsed locally (LB-04F)

`scripts/rehearse-governance.sh` runs the exact Squads program devnet runs
(`scripts/snapshot-squads.mjs`, read-only) with throwaway members. It shows the
procedure works. **It does not change the table above**, which is about the real
multisigs.

| Rehearsed | Result |
| --- | --- |
| Core and Commerce, 2 of 3, 48 hours; Escrow, 3 of 5, 72 hours | upgrade refused below the threshold and until the last second of the wait, then executes |
| Escrow from devnet's exact bytes to the candidate, then to the recovery build | executes, on a full validator with devnet's feature gates |
| Swapping the bytes during the wait | refused once the buffer belongs to the vault |
| A buffer the operator still controls | upgrade fails |
| Calling off an approved upgrade | works during the wait |
| Shortening the time lock | itself waits out the old lock |
| Replacing two lost signers of five | works, and voids whatever was pending |
| Two stolen signers of five | cannot upgrade |
| Three lost signers of five | authority frozen for good |

### Finding: the upgrade would have failed after the full wait

An upgrade run by a multisig is a call from another program, and Solana lets an
account grow by only 10,240 bytes inside one. The candidate needs 203,912 more than
devnet's Escrow. The earlier rehearsals missed this because their authority was a
plain key.

* **Fix:** run `solana program extend` first. It needs no authority and
  leaves the running code alone. It should cost only the fee: on 2026-12-23 the
  account held 2.99 SOL and the new size needs 2.04. (An earlier edition said 0.22
  SOL; it overlooked that balance.) The same approved proposal
  then executes.
* `scripts/verify-escrow-upgrade.mjs` now refuses a buffer check while the growth is
  above the limit, so it is caught before anyone votes.
* **This has a deadline nobody controls.** SIMD-0685 removes the extend instruction.
  It is inactive on devnet as of 2026-12-23. Once it is active, a multisig can grow a
  program by at most 10,240 bytes per upgrade, so this candidate would need many.
  Extending early is worth deciding on its own (FD-LB-17).

## Squads evaluation

Fits: threshold approval, a per-multisig time lock, on-chain proposals anyone can
read, no config authority in the current setup. Limits:

* The time lock covers every transaction of that multisig, incident response included.
* **Squads itself can be upgraded** by `HM5y4mz3Bt9JY9mr1hkyhnvqxSH4H2u2451j7Hc2dtvK`
  (devnet). Whoever holds it can change the rules every PPV multisig relies on. Who
  that is, and the mainnet equivalent, were not verified.
* Its audit status was **not verified**.
* A proposal is only as good as each signer's own check of the buffer.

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
| Defective upgrade | roll forward, or deploy the [recovery build](recovery-package.md) | either waits out the time lock |

## Emergency ingress-only pause (built in LB-05; not created on any cluster)

The recovery build stops new deposits, but it is an upgrade, so it waits out the 48 to
72 hour lock. The pause closes that gap. Founder approval: FD-LB-03, 2026-12-23.

| Property | Behaviour |
| --- | --- |
| Blocks | `initialize_agreement` and `fund`, the two instructions the recovery build blocks |
| Never blocks | delivery, approval, settlement, release, refund, expiry, dispute, concession |
| State | one account, `["ingress_pause"]`, holding `paused_until`; both instructions refuse while `now <= paused_until` |
| Expires | by itself, at most 72 hours after it is set; no instruction to clear it early is needed |
| Repeat | not until 72 hours after the last pause ended. A new key does not reset this |
| Named by | the program's upgrade authority, so through the full time lock; never itself |
| Authority | a separate 2 of 5 Squads multisig of the custody signers with no time lock, holding no other power |
| Cannot | move funds, change terms, extend itself, or touch an existing agreement |
| If the authority is stolen | new business stops for up to half the time; no funds are at risk |
| If the pause account is missing | not paused. Callers must still pass its address, so it cannot be left out unnoticed |
| A careless or stolen key pauses for one second | the next pause must still wait 72 hours, and a new key does not change that. So a stolen key can also take the brake away |
| Ending it early | not possible, so a false alarm costs up to 72 hours of new business |

**It covers the wait only if used at the right moment.** A pause lasts at most 72 hours
and so does the longest time lock. Pause after the last approval, or soon before it;
pausing at first suspicion can leave a gap of open deposits before the fix lands, and
the 72-hour rest prevents a second pause.

Rehearsed (`tests/rehearsal/governance.ts`): a 3 of 5 custody vault names a 2 of 5
committee through its own 72-hour lock; the committee pauses at once; a deposit and a
new agreement are refused; an existing agreement is delivered, approved and paid; the
fix executes before the pause ends.

**Still to decide:** who holds the key (FD-LB-23). Creating the account is a live
transaction and an authority, so it needs its own authorization.

## Gaps in the current verifier

`scripts/verify-escrow-upgrade.mjs` checks two approvals and the current 2 of 3
record. It does not check a time lock, an independent security approval or 3 of
5. It must change when the custody set does.
