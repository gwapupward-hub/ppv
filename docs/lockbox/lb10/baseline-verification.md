# Baseline verification (TRUST-03)

Checked 2026-12-25. **No unexplained discrepancy.**

| Check | Result | Class |
| --- | --- | --- |
| `MANIFEST-A7.sha256` | 205 of 205 match | verified |
| Programs, SDK, indexer, scripts, tests, lock files | identical to `53d6e7a` | verified |
| This repository | started at `120a43a` (LB-09); only new files under `docs/lockbox/` | verified |
| Web `main` | `518d425`, unchanged since LB-08 | verified |
| Reviewed privacy candidate | `68f2b56`, kept unchanged. The delivered bundle and patch both rebuild exactly that tree | verified |
| Its 736 tests | repeated from the rebuilt copy: 736 of 736 | verified |
| Its 96 removed protections | repeated on the rebuilt copy: 96 of 96 noticed | verified |
| LB-09 private deliverables | all seven present and unchanged since delivery; nothing missing, nothing reconstructed | verified |
| The four reviewed rounds | the reviewer's four original reports are in the archive; the serious findings are covered by tests that pass | verified |
| Remaining limit from LB-09 | a deletion reported as failed but completed later could leave a text. Reproduced on `68f2b56`; prevented in the successor for ten minutes after the attempt. Later completions need a monthly report | verified |
| Track A without Escrow | same program bytes as in LB-08, where 5 of 5 passed. The web change touches no Escrow code | inherited; second part verified |
| Full A7 qualification | not repeated: no program byte changed | inherited |

**One explained difference:** the founder's FD-LB-77 reuses the number of an LB-09 proposal. See the [register](founder-decision-register.md).
