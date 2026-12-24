# 3 of 5 for Escrow: the framework (CR-08)

**Framework only. No signer is named or approved; no key, proposal or authority change was made.**
The technical move, its rehearsal and its trap are in the [LB-07 blueprint](../lb07/governance-migration-blueprint.md).
This adds the people and the procedures.

Today on devnet: 2 of 3, no time lock, one signer shared with Core and Commerce, no proposal ever made.

## Who may be a signer

| Rule | Evidence kept |
| --- | --- |
| A real person, known to the founder and to at least one other signer, adult, reachable | identity checked by two people; only "checked, by whom, when" is written down |
| Can read a proposal and explain it in their own words | passes the drill below |
| Not a signer of Core or Commerce, a fee payer, treasury, automation or pause-only key | keys compared on chain |
| No more than two from one employer, household or main source of income. **The founder counts as one of the two** | signed statement |
| Not all under one court's or one employer's power | list of countries, held privately |
| At least two are not paid by GWAP, or are paid a fixed fee that does not depend on approving | statement |
| Not on a sanctions list | check at appointment and yearly |

**Conflicts of interest.** A signer declares any stake in a customer, a dispute, an auditor or a token concerned.
With a conflict in a proposal they stand aside. If fewer than three are left, it waits.
Whoever wrote the code may sign, but does not count as its reviewer.

If five such people cannot be found, real value waits. A 3 of 5 held by two people is a 2 of 2.

## Keys

| | Required |
| --- | --- |
| Device | a hardware wallet each, bought directly from the maker, at least two different makers among the five |
| Use | only for this multisig: no funds, no apps, no airdrops |
| Screen | must show enough to compare. If a device shows only a hash, compare it with one computed on a second computer |
| Backup | on metal or paper, another building, never photographed or stored online |
| Computer | a separate machine or user account, not the one that writes the code |
| Never | sign ahead of time; sign a transaction with a durable nonce; share a screen while signing |

## Being available

| Event | Target |
| --- | --- |
| Acknowledge an alert | three of five within 4 hours, day or night |
| Cancel a bad proposal | three signatures within 24 hours, well inside 72 |
| Ordinary proposal | announced two days before; four of five expected |
| Absence over 7 days | told in advance; no more than one at a time |
| Test | monthly answer through a second channel; every quarter a drill |

## Changing people and keys

| Case | What to do |
| --- | --- |
| Planned change | proposal, 72 hours, new signer has passed the drill first |
| **Key lost** | tell the others within an hour; the other four replace it; the threshold never drops |
| **Key perhaps stolen** | treat it as stolen. Three others cancel every open proposal, then replace it |
| Yearly | every signer confirms key, backup and statement |
| Signer leaves, dies or stops answering for 14 days | replacement at once |
| Two gone at the same time | the remaining three must *all* act: replace both before anything else |
| Three lost | program frozen as it is for good. Settlement, refund and expiry still work |
| Three stolen | 72 hours of warning. The two honest signers cannot stop it. Tell users, stop the app, publish |

## The lock

* 72 hours on **everything** the multisig does. Lowering it is itself a proposal and waits the full time.
* Approvals gather *before* the clock starts. The clock starts when the third one lands.
* No exception for emergencies. The emergency tool is the pause: a separate 2 of 5 that can only stop **new** deposits, for up to 72 hours, and cannot be repeated at once (FD-LB-23; built, not created).

**Before the move,** in this order: list every proposal ever made on the old multisig; cancel any that is
open or approved; check the list again just before running the change; afterwards make an unneeded
approved proposal impossible to run. An upgrade the old signers had approved survives the change:
rehearsed. The count was zero on 2026-12-24.

## What users can still do

A lock is honest only if people know what it gives them. In 72 hours the seller can refund, both together can
end or divide, and approved money can be paid. **A buyer alone cannot leave.** So:

1. Announce every proposal publicly, with commit and hashes, the moment it exists.
2. Accept no new deposits in our app from the announcement until the upgrade has been read back.
3. Aim for upgrades that leave running agreements under the rules they were signed under. Today nothing enforces that.
4. Ask counsel whether a longer lock is owed to consumers (FD-LB-35).

## Watching and responding

| Watch | Alarm to |
| --- | --- |
| New proposal, approval, cancellation, execution | all five, two channels |
| Members, threshold, lock, upgrade authority changed | all five, founder, public page |
| Program bytes differ from the published hash | all five |
| Vault totals differ from the agreements' sums; limits passed | engineering |
| Pause used | everybody |

Run by at least two machines at different providers, with an alarm when the watcher itself stops.

**When something happens:** (1) whoever sees it calls it, no permission needed; (2) one leader, one writer of the log;
(3) pause new deposits; (4) three signers cancel what must not run; (5) tell users what is known within 24 hours;
(6) fix through the normal path; (7) written review within 14 days.

**Drill, on a throwaway devnet multisig:** create, approve, cancel, wait out a lock, replace a member, run the
pause, and refuse one proposal with a planted wrong hash and one that uses a durable nonce. A signer who approves a planted one does not
start. Needs its own authorization.

## Qualification

| Step | Needs |
| --- | --- |
| 1. Adopt this framework | FD-LB-56 |
| 2. Find five people, collect evidence | founder (FD-LB-06, 31) |
| 3. Drill | authorization for devnet transactions |
| 4. Show that the *current* signers can act | FD-LB-36 |
| 5. Update the release check, which still expects 2 of 3 | with A8 |
| 6. Move devnet's Escrow; read it back from two providers | authorization for an authority change |
| 7. A real upgrade through it | after the audit |
| 8. The same for Core and Commerce, with other people | FD-LB-60 |

| Kind | What |
| --- | --- |
| Verified in LB-07 | devnet state; five migration rehearsals; what three stolen keys can do |
| Assumption | the hours and days above are proposals, not tested |
| Unresolved | FD-LB-06, 17, 23, 31, 34 to 37, 56, 60 |
