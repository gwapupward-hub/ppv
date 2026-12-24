# Second independent assessment of the LB-05 candidate

2026-12-24. By an AI session that wrote none of the LB-05 code. **Not an external
audit.** Candidate: `30e7707303b532d597e9ac3a77a751a425d746aa`. Nothing was changed,
deployed or signed on a public cluster.

**Verdict: GO WITH CONTROLS, for handing to an external auditor only.** Not for
deployment, custody or real value. No new fund-loss path found.

## Checked

| Check | Result |
| --- | --- |
| Clean clone built with the pinned toolchain | all three programs and all three IDLs match the audit package |
| Recovery build | matches `9e61b020...`; its 8 tests pass |
| `MANIFEST-A6.sha256` at `38874a2` | every file matches |
| Changes after the audited commit | documents and evidence only |
| Hosted run 51315237363 | on `30e7707`; 14 of 14 jobs succeeded |
| `npm test` | 1,168 pass, 1 skipped, 0 fail (194, 61, 903, 10) |
| `cargo test --workspace` | 100 pass |
| Fixed suites, in process | 148 pass: authorization 21, MAEP 42, closure 33, conditional and standoffs 52 |
| `conditional.invariant.ts`, two seeds the project never used (20261224, 777001) | pass |
| Guards removed here: D1a, D6a, D13a, D20a, D22a, D25a | 6 of 6 caught by their fixed test |
| Source read | split, pause, redelivery, expiry, release, dispute, terms, custody transfer |

Not repeated here: the validator suites, the other 114 guards, the property mutants, and the
upgrade and multisig rehearsals. The hosted run or the earlier local evidence covers them.
`maep.invariant.ts` was started once in process, where it cannot run (blockhash expired, no
program log). That is no result either way.

## Finding V2-1 (process, low): the standard gate skips the LB-05 tests

`scripts/verify-f1.sh`, and so `ci.yml`, runs `conditional.ts` and `standoffs.ts` in
process but not `tests/svm/closure.ts`, which holds the fixed tests for the split, the
redelivery limit and the pause. They ran clean on the candidate, but only as the baseline
of the guard-mutant jobs, which run in the manual qualification workflow.

Consequence: a later fix, for example after the audit, could break an LB-05 rule and still
pass F1 and normal CI. An auditor who runs the "validator and in-process" command in the
audit package would not run these tests either.

Proposed fix: add `tests/svm/closure.ts` to that line of `verify-f1.sh`. No program change.
Not made, because the script is hashed in amendment A6. Until then, run:

    npm run test:svm -- tests/svm/closure.ts

## Still open, confirmed in the source

FD-LB-24, 25 and 26 are real and described correctly in the audit package. FD-LB-25 and 26
change the program, so deciding them before the audit avoids auditing twice.
LOCK-FD06 to LOCK-FD14 were searched for again, on every branch here and by code search
across the owner's repositories, and not found. None was reconstructed.
