# Escrow recovery package (LB-04F, updated in LB-05)

For use after an Escrow upgrade, when the new program turns out to be wrong. Nothing
here has been deployed or authorized.

## Why not roll back

Devnet refuses the released bytes (SBPF v0). A v3 rebuild of the released source would
load, but would bring back OF-ESC-01 and RR13-001, and cannot read agreements in the
new states. So recovery means moving forward.

## The recovery build

The candidate itself, compiled with `ingress-closed`. Two instructions,
`initialize_agreement` and `fund`, refuse with `IngressClosed`. Everything else is the
same source.

| | |
| --- | --- |
| Source | same commit as the candidate |
| Build | `scripts/build-recovery.sh <output dir>`, which also runs the checks below |
| Binary | 768,352 bytes, SHA-256 `9e61b0207cf09d010a9f6bb83526d41b345eed14bc8862b2960ba0c47f24c812` |
| Reproduced | by a GitHub-hosted runner, same bytes |
| New powers | none: no authority, no switch, no way to move funds |

| Checked | Result |
| --- | --- |
| New agreements and deposits refused | `tests/rehearsal/recovery.ts` |
| Delivery, approval, payment, refund, expiry, release, redelivery, dispute, concession and split still work | same, on agreements the normal build created |
| Upgrade from devnet's exact bytes and real accounts | `scripts/rehearse-sbpfv3-upgrade.sh` |
| Reached through a Squads multisig from the candidate | `scripts/rehearse-governance.sh` |

**It does not fix the defect.** It stops new money going in and leaves the exits open.
If an exit is itself the defect, do not deploy this: it would keep that exit open.
Going back from it to a larger fixed build may need another `program extend`.

## Which response

| Situation | Response |
| --- | --- |
| Upgrade did not execute | Program unchanged. Find the cause, close the buffer, propose again |
| Defect in creating or funding | Recovery build, then a fixed build |
| Defect in one exit | Fixed build only. Tell users which exits are safe |
| Funds can be stolen | Fixed build. Publish at once so parties who can settle, refund or concede do it during the time lock |
| Defect only in the SDK, indexer or web app | Fix the client. No upgrade |

## Fix forward

1. Reproduce as a failing test at the deployed commit.
2. Smallest source change. New amendment. No unrelated edits.
3. Full gates plus a mutant for the new guard: `[qualify]` on an isolated branch.
4. Independent security approval of the exact binary hash.
5. The [upgrade runbook](../ppv-escrow-upgrade-runbook.md), in full. An incident does
   not shorten the time lock or lower the threshold.

## Incident procedure

| When | Do | Who |
| --- | --- | --- |
| Now | Keep clients read-only. Save logs, signatures, account snapshots and the deployed binary | on call |
| As soon as a fix is ready to propose | Raise the pause, if its account exists | pause committee |
| Within 1 hour | Confirm by read-only replay against a snapshot. Classify with the table above | security lead |
| Within 2 hours | Tell users what is affected and which exits work. Never ask for keys | founder |
| Within 4 hours | Write the buffer, hand it to the vault, open the proposal | release owner |
| Time lock | Reviewers check the bytes. Anyone can call it off | custody signers |
| After | Execute, verify, record a new release, publish what happened | release owner |

**The gap:** without a pause, deposits stay open during the time lock. Clients can refuse
to build them, but anyone can call the program directly. The
[ingress pause](governance-qualification.md#emergency-ingress-only-pause-built-in-lb-05-not-created-on-any-cluster)
closes this once its account exists. It lasts at most 72 hours, so time it to the wait.

## Before any upgrade

Name the people in the table, build the recovery binary from the same commit, publish
its hash beside the candidate's, and have the reviewers approve both.
