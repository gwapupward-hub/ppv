# SkillSpector 2.11.2 to 2.14.0 (LB-03F)

2026-12-22. An independent evaluation, not an adoption. The pin changes only with
founder approval (FD-LB-12).

**Recommendation: adopt 2.14.0, installed from its own lockfile with hashes
required, and run it without network access or credentials.** The current pin can
no longer pass its own gate.

| Question | Finding |
| --- | --- |
| Identity | Pinned 2.11.2 wheel still matches `9e0eb261…`. 2.14.0 wheel is `c3e5b68d1094562676cfaf2b12c15935cac06f7b9e9916498cec6b61419109af`, identical on PyPI and GitHub. |
| Does our gate pass on 2.11.2? | **No.** It reports incomplete analysis on all three GWAP Solana skills, and the gate needs complete analysis and `SAFE`. |
| On 2.14.0? | Complete on all three. `SAFE` for the two plugin skills. `CAUTION` for this repository's skill, triaged below. |
| Detection kept? | Both versions report the same six findings on a deliberately malicious control skill and refuse it. One control, not a benchmark. |
| Known advisories in locked packages | 17 of 157 packages in 2.11.2, 7 of 167 in 2.14.0 (PyPI advisory data, whole lockfile including development extras). |
| Dependencies | 10 added, among them tree-sitter parsers, `google-auth` and `semver`; none removed; one major bump, `cryptography` 49 to 50. |
| Compatibility | Same command, flags and JSON fields as used by the gate. Python 3.12 to 3.15. Baselines tied to exact fingerprints stop matching after any upgrade. |
| Size of change | 500 files, about 222,000 added lines. Not read. |

Open points:

* The 2.14.0 changelog has no 2.13 or 2.14 section; its newest is "2.12.0
  (Unreleased)". GitHub's release page was not readable here, so whether upstream
  labels 2.14.0 stable is **unverified**.
* 2.14.0 still locks packages with advisories: `docutils`, `dulwich`, `filelock`,
  `opentelemetry-api`, `orjson`, `semver` and `setuptools`. Whether any is
  reachable in a static scan was not analysed.
* Only the static scan (`--no-llm`) was tested.

## Triage of this repository's skill

`senior-solana-protocol-engineer`, 2.14.0, score 36, `CAUTION`. All four findings
predate this change and are in `scripts/release_preflight.py`, a read-only helper.

| Finding | Assessment |
| --- | --- |
| Credential file access, line 147 | False positive: it compares tracked file names with `.env` to warn about them; it opens none |
| Subprocess, line 47 | Expected: fixed argument lists, no shell, 5 second limit |
| Environment passed on, line 55 | Low: local tools inherit the caller's environment. Passing only what they need would be cleaner |
| No declared tool scope | Valid hygiene point; not changed here |

The gate's rule for `CAUTION` is triage and rescan, so this skill **does not pass**
until a person accepts the triage or the helper is changed.
