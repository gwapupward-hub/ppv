# RR-13 audit package amendment A1

**Status: PROPOSED, 2026-12-22. Not a re-freeze.** No new frozen target exists:
under [14-change-control.md](14-change-control.md) a new target SHA is read off
`main` after merge and CI, and nothing here is merged.

## What is preserved

* Frozen target `e574c69570979081e34e0358673c62f87ba9220d`. Unchanged.
* `MANIFEST.sha256` as last generated in `de7703214d9e724f6b19a18a52b5e9cb6d7b392d`
  (2026-09-21), file SHA-256
  `b09188e0b02cc7904a1afb994db9b862e41dfa676689b7216c175d00ee0fe64e`. Not edited.
  Every entry verifies at that commit.
* Every earlier finding and independent review, **for the target it reviewed
  only**. None of them covers any change listed below.

`MANIFEST-A1.sha256` records the same paths as they are on this branch. It is an
inventory, not an attestation by any reviewer.

## Entries that no longer match the original manifest

| Path | Blob at manifest → now | Commit(s) | Change | Change-control class |
| --- | --- | --- | --- | --- |
| `package.json` | `7cc211de` → `89c3d954` | `83b5e88`, `1ee4e2e` | adds runtime dependency `@sqds/multisig ^2.1.4`; mocha 10.8.2 → 12.0.2; tsx 4.19.2 → 4.23.15 | build/config |
| `package-lock.json` | `d7475324` → `e7b003e1` | `1ee4e2e` | 31 packages added, 51 removed, 15 version changes (mocha, tsx, esbuild 0.23.1 → 0.28.2, glob 8 → 13, js-yaml 4 → 5 among them) | build/config |
| `scripts/lib/identity.mjs` | `7073c696` → `d06c565e` | `5e4c8b4`, `5ba403e` | comments, and `ppv_commerce` added to `DEVNET_DEPLOYED_PROGRAMS`, which makes initial deployment refuse it | **invalidating** |
| `docs/deployment-gates.md` | changed on this branch | PF-00 `cb9b203` | corrects the fuzzing-scope statement | documentation; a reviewer must confirm meaning |
| `docs/property-testing.md` | changed on this branch | PF-00 `cb9b203` | corrects the PPV-P10 statement | documentation; a reviewer must confirm meaning |
| `docs/security/rr13/finding-register.md` | changed on this branch | OF-ESC-01 record | records OF-ESC-01 (P0) and OF-ESC-02 as OPEN; the F-series entries and counts are not edited | documentation; a reviewer must confirm meaning |
| `docs/security/rr13/14-change-control.md` | changed on this branch | this amendment | appends the A1 record | documentation |

No program source, `Cargo.toml`, `Cargo.lock`, toolchain file or `Anchor.toml`
entry differs.

## Changes since the target that the original manifest never listed

The manifest names no `sdk/` or `indexer/` file, so hash verification alone
cannot show these:

| Change since `e574c695` | Note |
| --- | --- |
| `sdk/src/instructions.ts` added (627 lines), `sdk/src/index.ts` | client instruction builders; unreviewed |
| `sdk/src/reputation/contracts.ts` | GNS snapshot owner check (`83b5e88`) |
| `indexer/package.json` | dependency metadata |
| `deploy-devnet.yml`, `diagnose-devnet-release.yml`, `devnet-core-commerce-lifecycle-smoke.yml`, `devnet-lifecycle.mjs`, `devnet-smoke.mjs` | Core/Commerce release work |
| `deployments/evidence/ppv-commerce-devnet-83b5e88.json` | new release record |
| `verify-escrow-upgrade.yml`, `scripts/verify-escrow-upgrade.mjs` | added by Operation FINALITY; custody release tooling, **needs review** |
| `scripts/test/`, `sdk/test/`, `tests/invariants/proof-lifecycle.invariant.ts`, `tests/finality/` | additive tests; no existing custody test changed by Operation FINALITY |

## Findings for the reviewer

| Id | Finding | State |
| --- | --- | --- |
| OF-ESC-01 | **P0 custody-release blocker.** A seller can `mark_completed` and `settle` in one transaction, taking a funded plain escrow or bounty with no buyer signature. Present in the frozen target and the deployed program. Not recorded in this package before | **OPEN**, founder decision; `docs/finality/of-esc-01-remediation-design.md` |
| OF-ESC-02 | An approved, unpaid milestone tranche can be frozen by a later dispute | **OPEN**, founder decision; same document |
| OF-RR13-01 | Manifest drifted with no recorded amendment | recorded here |
| OF-RR7-01 | Core/Commerce multisig read from finalized devnet: `74QtzVgvK5Ks7ttty8mWzpijyBdw145QPtLKBhDCCAxt`, 2 of 3, time lock 0, the three recorded members each with all permissions, vault 0 = `B6tcs…`. The previously recorded multisig address has no account | RR-7's register entry is **not** edited here; closing it is the reviewer's call |

RR13-001 stays `VERIFIED_FIXED` in source and **not deployed**. RR13-002 and F-06
are not closed by this amendment.

## Remediation is not part of A1

A1 covers no custody change. `docs/finality/patches/ppv-of-esc-01-prototype.patch`
is an unapplied, unapproved proposal. If it or any other custody remediation is
adopted, it needs its own amendment **A2** with a new target and an independent
review of that target.

## To make A1 a re-freeze

Founder accepts or defers; merge; green CI on the merge commit; independent
review of the delta; then record the new target and its manifest as a further
amendment. Until then `e574c695` remains the only frozen target.
