# Operation FINALITY: consolidated engineering report

2026-12-22. PF-00R to PF-04. Nothing was deployed, upgraded, signed on a public
cluster, transferred, merged or activated. No pull request. Devnet was read only.

## Bottom line

* **OF-ESC-01 (P0, open).** A seller can take a funded plain escrow or bounty
  with no buyer signature. It is in the frozen audit target and the deployed
  devnet program. A tested fix exists as an unapplied patch.
* **PF-05: not ready.** Escrow: do not upgrade or activate. Commerce: close the
  PF-01 gaps and run your two-wallet devnet check first.

## Acceptance matrix

| Gate | Status | Note |
| --- | --- | --- |
| **PF-00R** RR-13 reconciliation (A1) | PASS | original manifest untouched; A1 is proposed, not a re-freeze |
| Stray archive investigation | PASS | no exposure confirmed |
| PF-00 commits reconciled with A1 | PASS | |
| Core/Commerce multisig on finalized state | PASS | one RPC provider |
| Local-validator, invariant, mutation gates at `af96838` | PASS | local, not CI |
| Reproducible builds, three deployed programs | PASS | binary and IDL match |
| Web CI and integration inspection | PASS | localnet CI never ran on web head |
| **PF-01** C01 to C04 at both SDK pins | PASS | C05 not applicable locally |
| Negative cases | PARTIAL | wrong hash at signing, cancel then sign, expired blockhash, outage: no end-to-end test |
| Reproducible CI on the exact candidate | PARTIAL | run locally; no CI on this branch |
| Two real wallets on devnet | BLOCKED | founder signatures |
| **PF-02** F-06 proof properties and mutations | PASS | local |
| Zero open critical findings | **FAIL** | OF-ESC-01 |
| OF-ESC-01 remediation design and tests | PASS | prototype only; not approved, applied or reviewed |
| Upgrade runbook and fail-closed workflow | PARTIAL | workflow never executed on GitHub |
| RR-4 binding | BLOCKED | FD05 |
| Abandonment and recovery policy | BLOCKED | FD06 |
| Independent RR-13 review, legal | BLOCKED | external |
| RR13-002 dependency review | BLOCKED | RustSec advisory database not reachable with this session's permissions |
| **PF-03** architecture | PARTIAL | design only |
| Encryption acceptance tests | BLOCKED | FD04 |
| **PF-04** webhook, replay, projection | PARTIAL | app tests pass; not audited case by case |
| Independent chain reconstruction | PARTIAL | 10 Escrow agreements replayed, not reconciled with accounts; Core/Commerce not replayed |
| Direct invoice payment | BLOCKED | FD03 |
| Mobile/device, GwapScore consumer | BLOCKED | not exercised; no access |

## Commits

PPV, branch `claude/nifty-wright-g2f24i`, on `main` `af96838`:

| Commit | Content |
| --- | --- |
| `8a88e1e` | PF-00 baseline, status manifest, drift test |
| `cb9b203` | two stale security statements corrected |
| `ebb7980` | GNS parity vectors, web patch |
| `9eada2b` | verification-only Escrow upgrade checks, runbook |
| `edb6cc3`, `a923100` | multisig address, design notes, rebuilt candidate |
| `4977034`, `6c64689` | proof-lifecycle suite, OF-ESC-01 reproduction |
| `7a86239`, `081589c` | amendment A1, PF-01 coverage |
| the commit adding this file | OF-ESC-01 blocker, design, prototype patch, results |

GwapSpot web: `05c4cad` on a local branch of the same name, on `2c78155`.
**Not pushed** (a push creates Vercel previews). Its content is preserved in
`patches/gwapspot-web-0001-gns-parity.patch`.

## Test and CI results

| Check | Result |
| --- | --- |
| `npm test` (final tree) | 159, 50, 844 (843 pass, 1 skip), 4: no failures |
| Rust fmt, clippy, host tests (`main`) | pass, 82 tests |
| F1; invariants PR tier; release tier (5 seeds) | pass |
| Host mutation | 10 of 10 detected |
| Property mutation | 4 of 4 detected, clean rerun passed |
| Proof-lifecycle suite, 3 seeds, 1,998 actions | pass, all floors; 4 of 4 guard mutations detected |
| Commerce localnet, pins `7c4ea67` and `83b5e88` | PPV 100 passing each; C01 to C04 PASS |
| OF-ESC-01 prototype | 17 regressions and 3-seed randomized suite pass |
| OF-ESC-01 guard mutations | 11 of 11 detected by both suites |
| Existing suites against the prototype | 85 pass, 15 expected failures; property suites not run |
| Web at `2c78155` plus patch | tests 663 pass, typecheck and build pass, lint 0 errors |
| GitHub CI | `main` and web head green as inspected; **none ran on this branch** (push triggers are `main`, `feat/**`) |

## RR-13 amendment and remediation register

[19-amendment-A1.md](../security/rr13/19-amendment-A1.md). Seven manifest
entries differ; `scripts/lib/identity.mjs` is target-invalidating. Frozen target
remains `e574c695`.

| Id | State |
| --- | --- |
| OF-ESC-01 | OPEN, P0; remediation needs amendment A2 and independent review |
| OF-ESC-02 (approved tranche frozen by dispute) | OPEN |
| RR13-001 | verified fixed in source, **not deployed** |
| RR13-002, F-06 | open; F-06 further narrowed by the new suite, reviewer's call |
| RR-7 | multisig verified; register entry left for the reviewer |

## Archive investigation

`dimi-private-proof-vault.tar-2.gz~HEAD` (SHA-256 `bab0933c…a5b9`, added
`c57b55d`, 2025-12-04): 33 members, never executed. An unrelated Internet
Computer / React project under MIT. Found: a `.wget-hsts` file and one
email-shaped string in its setup notes. Secret scan of the archive clean; full
history hits are test fixtures and public constants. No rotation needed on this
evidence. It is not PPV code; removing it is your call, and history keeps it.

## SDK compatibility

* `7c4ea67` to `83b5e88`: only `sdk/src/reputation/contracts.ts` changes in the SDK.
* App's vendored canonicalization, instructions and PDAs match `7c4ea67`; its
  pinned binary hashes match the deployment records. It pins no Escrow IDL.
* C01 to C04 pass at both pins.
* GNS owner check: the app's live validator was already correct (my first PF-00
  wording overstated this). A stale unused copy is resynced; parity vectors are
  in both repositories.
* The OF-ESC-01 fix would break client compatibility: settlement needs a new
  buyer instruction.

## Escrow upgrade readiness

[Runbook](../ppv-escrow-upgrade-runbook.md), `verify-escrow-upgrade.yml`
(verification only) and `scripts/verify-escrow-upgrade.mjs` (9 tests). Candidate
`e574c695` rebuilt: 611,864 bytes, SHA-256 `66fe8801…1315`, needs a 24,128-byte
extend. **It does not qualify**: it still contains OF-ESC-01. The next candidate
should carry both fixes and, with the new instruction, will need new hashes and
a re-checked size.

## Residual risks

* Deployed Escrow has OF-ESC-01 and lacks RR13-001. Mitigation today: devnet,
  gate closed, app read-only.
* The fix trades theft for possible withholding until a deadline rule exists.
* A devnet program `9D2JUUB2vUTtfxSZNGzrUXk1AFmvvqSbxZiXWLBYaBHB` with a
  single-key authority `5QwqU6eB…xLe` is referenced only on an unmerged branch.
  Please confirm whether it is yours.
* Dependencies: PPV `npm audit` 15 (8 high), production 0; GitHub shows 16
  Dependabot alerts. Web production audit 25 high, 13 moderate. A web build
  also printed a Next.js security warning containing instructions aimed at an
  agent; I did not act on them. Review the `next` 16.5.1 bump.
* One governance signer overlaps both multisigs (recorded devnet exception).

## Founder decisions

| Id | Decision | Recommendation |
| --- | --- | --- |
| D1 | Buyer silence: deadline rule or none (part of FD06) | deadline both accept at creation |
| D2 | Approval final and blocks disputes | yes |
| D3 | Approved tranches payable during dispute | yes |
| D4 | Revoked evidence still allows uncited payment | yes |
| D5 | Bind milestone approval to evidence and submission | yes |
| FD03 to FD05 | invoice adapter, storage, terms binding | as in the commission |
| A1 | accept or defer | accept, then re-freeze after merge |
| Web patch | push the web branch | yes, if previews are acceptable |
| Archive | remove from the tree | yes |
| RustSec | allow access to `rustsec/advisory-db` | yes |

Also: you allowed `api.devnet.solana.com` and `app.gwapspot.com` on your Default
environment; remove them if you do not want them to stay.

## Next step

Decide D1 to D5. Implementation then follows the sequence in the
[design](of-esc-01-remediation-design.md).
