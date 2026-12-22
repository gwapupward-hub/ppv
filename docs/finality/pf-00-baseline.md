# PF-00 — Baseline reconciliation

Operation FINALITY, 2026-12-22 UTC. Status: **PARTIAL** (see Unverified).
Nothing was deployed, signed, transferred or changed on any cluster.
This record authorizes nothing. Mainnet: NO-GO. Custody gate: CLOSED.

## Baseline

| Item | Value |
| --- | --- |
| PPV `main` | `af96838bb41e9c4776b8347e4f2d32a565cbbc1a` |
| GwapSpot web `main` | `2c78155d4180601c9d67ef2287e10c995dad2095` |
| Deployments | [status-manifest.json](status-manifest.json) |
| App SDK pin | `7c4ea67a9b6d69ab85a20f497eb0c2a31b48cfd2` |
| RR-13 frozen target | `e574c69570979081e34e0358673c62f87ba9220d` |

## Evidence

Run in this review:

| Check | Result |
| --- | --- |
| `verify-deployed-program.mjs`, all three records, devnet public RPC | Verified: genesis, executable, loader, ProgramData, authority, binary bytes, deploy and authority transactions |
| `verify-custody-governance.mjs --live-squads` (Escrow) | Valid: 2-of-3, members and vault as recorded, time lock 0 |
| `GET app.gwapspot.com/api/ppv/readiness` (00:20 UTC) | 200; devnet; Core and Commerce ready; Escrow read-only, `pre_rr13_001_binary`; mainnet and real value false |
| `npm test` at baseline | exit 0; one skip (pre-ceremony escrow identity case, not applicable) |
| `cargo fmt --check`, `cargo test --workspace --locked`, `cargo clippy` | exit 0; 82 host tests |
| `npm audit` | 15: 0 critical, 8 high, 6 moderate, 1 low. `--omit=dev`: 0 |

Recorded, seen in GitHub but not rerun: CI run 47880198770 (four jobs green).
Dependabot run 48838634547 failed with `update_not_possible` (for example,
`mocha@12.0.2` requires `glob@^13`).

## Source against deployed releases

- Core and Commerce: `programs/`, `Cargo.toml` and `Cargo.lock` carry no change
  that affects them since their release commits.
- Escrow: the only Rust changes since `231dceb` are the RR13-001 fix. `programs/`
  at `main` equals `e574c695`.
- `7c4ea67` to `83b5e88` changes no program source. In the SDK it changes only
  `reputation/contracts.ts`.
- The app's vendored canonicalization, instruction builders and PDA code match
  `7c4ea67` apart from compile-target adaptations.
- App-pinned binary hashes and slots match the evidence records; so do the Core
  and Commerce IDL hashes. The app does not pin an Escrow IDL.

## Findings

| ID | Finding | Next action |
| --- | --- | --- |
| PF00-01 | `docs/security/rr13/MANIFEST.sha256` fails on `package.json`, `package-lock.json` and `scripts/lib/identity.mjs` (changed after the freeze by `83b5e88`, `1ee4e2e`, `5ba403e`, among others). The last is a target-invalidating path, and no amendment is recorded. The SDK also gained `instructions.ts`. Rust is unchanged. | Before the external review: decide amend or defer under `14-change-control.md`, then re-hash |
| PF00-02 | The app's GNS snapshot validation predates `83b5e88`: its pinned `contracts.ts` does not require a snapshot's owner to match the wallet | Resync in PF-01/PF-04 |
| PF00-03 | The app vendors `contracts.ts` under a third pin, `f89572f` (same code as `7c4ea67`) | One pin, with PF00-02 |
| PF00-04 | `release-candidates/ppv_escrow.json` still declares an initial release of a deployed program. The deploy workflow refuses it | Replace with an upgrade candidate in PF-02; not changed here |
| PF00-05 | No Escrow upgrade runbook or upgrade workflow exists | PF-02 deliverable |
| PF00-06 | `dimi-private-proof-vault.tar-2.gz~HEAD`, an archive of what appears to be another project, is committed to this public repository. Only its file names were listed | Owner to inspect for private content, then decide on removal (history keeps it) |
| PF00-07 | `package.json` lists `@sqds/multisig` in both `dependencies` and `devDependencies` | Fix with the dependency work |

Status drift corrected in this patch: README, phase status, deployment gates,
property-testing PPV-P10 and the deployments README. `deployment-gates.md` and
`property-testing.md` are attested by the RR-13 manifest, so merging them needs
the amendment in PF00-01. They are in a separate commit.

## Unverified

1. No independent rebuild of any deployed binary from source.
2. IDL hashes not checked against a fresh build.
3. Core/Commerce multisig threshold and members not decoded: its multisig
   address is not recorded (RR-7, open).
4. F1, invariant and mutation suites not run here (no Anchor or Solana CLI).
5. Chain reads used one RPC provider.
6. GwapSpot web CI runs and tests not checked.
7. No wallet, device, privacy or legal testing.

## Issue dispositions (proposed, not applied)

- #53: close as superseded. It asks to approve `7c4ea67`; Commerce was released
  at `83b5e88`.
- #18: keep open; update the counts to those above.
- PR #56: not reviewed.

## Commit-pinned test plan

| Packet | Pin | Run |
| --- | --- | --- |
| PF-01 | programs `83b5e88`; SDK `7c4ea67` and `83b5e88`; app `2c78155` | `npm test`, `npm run test:f1`, app C01–C04 localnet on both SDK pins |
| PF-02 | `e574c695` programs, plus new F-06 tests on a new commit | the gates listed in `release-candidates/ppv_escrow.json`, then external review |

## Decisions needed

FINAL-FD01 (authorize PF-01 to PF-04), and PF00-01 and PF00-06 above.
