# Baseline integrity (PD-01)

Read 2026-12-24. **No unexplained discrepancy.**

| Check | Result | Class |
| --- | --- | --- |
| `MANIFEST-A7.sha256` | all 205 entries match, before and after this sprint | verified |
| Programs, SDK, indexer, scripts, tests, lock files | identical to candidate `53d6e7a` | verified |
| This repository | started at `dfe6f1b` (LB-08); only new files under `docs/lockbox/` | verified |
| Web repository | `518d425`, equal to its `main`; tests there 664 of 664 (LB-08), repeated within the candidate's suite, see the [index](README.md#privacy-work-in-numbers) | verified |
| Hosted run on the LB-08 commit | host and SDK tests and independent build passed; validator matrix skipped by design | verified |
| Full A7 qualification | not repeated: no program byte changed | inherited |
| Track A without Escrow | 5 of 5 in LB-08, same bytes | inherited |

**One explained difference:** the founder's FD-LB-51 to 55 reuse numbers of LB-08 proposals. See the [register](founder-decision-register.md).

## Deficiencies taken over from LB-08

| Deficiency | Gate | Now |
| --- | --- | --- |
| Agreement texts: storage and deletion | TA-9 | candidate fix in an isolated branch; **production unchanged** |
| Nobody but the owner can check a proof | TA-5 | [designed](third-party-verification.md) |
| Proofs of text only, not files | TA-6 | in the same design |
| An Escrow fault can stop Track A | TA-4 | unchanged, outside this scope |
| Eight Escrow findings; web binding check | CG-1, 2, 18 | unchanged; A8 not authorized |

## Kept out of this repository

It is public, and the commission forbids publishing more sensitive detail. The exposure assessment, privacy threat
model, remediation report, its test evidence, the patch and the separate review went to the founder as files.
**No restricted place for them exists yet** (FD-LB-67).
