# Canonical founder decision register

In force from 2026-12-24 (LB-07). It succeeds
[the LB-06 register](../founder-decision-register.md), which amendment A7 hashes and which
therefore stays exactly as it was. Where the two differ, this one counts. Decisions made
before LB-06 are not repeated here: they stand as recorded there.

## LOCK-FD06 to LOCK-FD14

**Recovered policy summaries, ratified by the founder on 2026-12-24. Not verbatim original
transcripts.** The approval of 2026-12-22, by number only, stays as history. This closes
FD-LB-10.

Checked against the source at `53d6e7a`. Paths are under `programs/ppv_escrow/src/`.

| Id | Ratified summary | Met? | Where | Tests |
| --- | --- | --- | --- | --- |
| LOCK-FD06 | Automatic refund eligibility for undelivered, undisputed obligations after expiration | **Yes** | `state/agreement.rs:293`, `state/milestone.rs:175`, `instructions/expire.rs:60`, `:174` | `maep.ts` M9, M11, M19, M25 |
| LOCK-FD07 | Optional, mutually accepted grace periods | **Yes** | `state/terms.rs:226`, `:241`; `instructions/terms.rs:194`, `:224` | `maep.ts` M10, M15, M16, M22, M23 |
| LOCK-FD08 | Separate delivery and buyer review deadlines | **Yes** | `state/terms.rs:112`, `:139` | `conditional.ts` C11, C12; `closure.ts` D27 |
| LOCK-FD09 | Permissionless refund execution with fixed recipients | **Yes** | `instructions/custody.rs:10` | `maep.ts` M11; `conditional.ts` C18 |
| LOCK-FD10 | No automatic refunds of approved obligations | **Yes** | `state/agreement.rs:293`, `state/milestone.rs:175` | `maep.ts` M9; `authorization.ts` G10, G11 |
| LOCK-FD11 | Bounded resolution for buyer silence after delivery | **Only if both parties chose it** | `state/terms.rs:134`, `:157`; `instructions/release.rs:66`, `:192` | `conditional.ts` C4, C11; `standoffs.ts` |
| LOCK-FD12 | Conditional single-key authority for isolated devnet qualification | **Not shown** | not a program rule | [9D2J record](../devnet-program-9D2J.md) |
| LOCK-FD13 | Mandatory multisig governance for mainnet | **No mainnet yet** | not enforced anywhere | gate CG-13 |
| LOCK-FD14 | Qualify proposed 3-of-5 Escrow multisig governance and 48–72-hour release timelocks | **Rehearsed locally, not in place** | live multisig is 2 of 3 with no lock | [blueprint](governance-migration-blueprint.md) |

What the short answers leave out:

* **FD06, FD09:** nothing runs by itself. Someone must send the transaction; any wallet
  can. Only the recipient may name another of its own accounts (FD-LB-09). Agreements of
  the old version 1 have no deadline and never expire; devnet held some on 2026-12-22.
* **FD06, a new finding:** a buyer can obstruct the seller's delivery and then collect the
  refund as "undelivered" ([R1](a7-review-report.md)). The rule is met; what counts as
  undelivered can be manipulated. See FD-LB-38.
* **FD11 is a discrepancy.** With the `Manual` policy, a buyer who never answers a delivery
  locks the money without limit. The founder approved release after review as *opt-in*
  (FD-LB-01), and FD11 has no such condition. See FD-LB-28.
* **FD12:** the canonical devnet programs are all under multisigs. One other program,
  `9D2J…`, is held by a single key whose owner is unconfirmed (FD-LB-07).
* **FD13:** the program cannot check who its upgrade authority is. Only the release gate can.

## Decisions of 2026-12-24 (LB-07 commission)

| Id | Decision | Status |
| --- | --- | --- |
| FD-LB-24 | Late rejection starts no refund clock | **Conditional approval.** [Verified](fd-lb-24-control-matrix.md): the six controls exist, but in one case neither side can finish the tranche. Returned as FD-LB-30 |
| FD-LB-27 | Single payments have no refund clock after delivery | **Approved with controls.** Accepted for now. Users must be told before public availability; a one-milestone agreement is recommended for refund protection. [Requirements](fd-lb-27-user-protection.md) only, nothing built |
| FD-LB-10 | The nine summaries | **Closed**, above |

## Carried over unchanged

* Approved: FD-LB-01, 02 (division only; a resolver stays deferred), 03 (the pause is built,
  not created), 05, 15, 18 (defaults "for qualification, not unconditional production
  activation"), 19, 25, 26.
* Open: FD-LB-04, 06, 07, 08, 09, 11, 12, 13, 14, 16, 17, 20, 21, 22, 23. Each is in the
  [register for the next sprint](next-sprint-decisions.md).
* FORTRESS FT-FD01 to 10 and FINALITY D1 to D5 stand.

## Still not authorized

Merge; pull request; deployment; upgrade; extension; mainnet; custody activation; signing;
moving funds; any authority change; creating the pause account; a resolver or dispute
fallback; Commerce–Escrow binding; paid engagements; contacting auditors or counsel;
PF-05; PF-06; acceptance of amendments A1 to A7.
