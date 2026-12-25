# External audit package: PPV Escrow candidate (LB-06, FINAL SEAL)

Prepared 2026-12-24. It replaces the LB-05 package of 2026-12-23, kept at `38874a2`. **No auditor is engaged and nobody outside this work has reviewed
this candidate.** Nothing here is deployed.

## Start here

1. Check out the commit below and [rebuild](#8-reproduce). Stop if a hash differs.
2. Read [the specification](../lockbox/maep-specification.md), then sections 2 to 5.
3. Read [A7](../security/rr13/26-amendment-A7.md) and the
   [remediation report](../lockbox/lb06-remediation-report.md) for what changed last and
   what we would attack there.
4. [What passed, what did not and what was never run](../lockbox/lb06-final-seal.md), and
   [what blocks a release](../lockbox/blocker-register.md).

You get source and local evidence only: no keys, no signing, no funds, no deployment.
We need from you: findings with severity and a reproduction, the exact commit and binary
hash you reviewed, and a statement of what you did not cover.

## 1. Scope

| | |
| --- | --- |
| Commit to audit | `53d6e7a1f43afb87662353bfc2fd7f50d4973b9b` on `gwap-emerald/zen-fermat-h6swn5`. Later commits change documents and evidence only |
| Program source | unchanged since `8ced9dc5740056ca32773497b8d65a46f478936b`, which amendment A7 names |
| In scope, custody | `programs/ppv_escrow`: 8,161 lines of Rust, comments and unit tests included |
| In scope, boundary | `programs/ppv_core` (303 lines), called by Escrow for evidence |
| In scope, off chain | `sdk/src/escrow`, `sdk/src/instructions.ts`, `indexer/src`: what a user signs and is shown |
| Out of scope | `programs/ppv_commerce` (664 lines, holds no value, linked to nothing), the web app, Squads |
| Dependencies | `Cargo.lock`; Anchor 0.30.1; `anchor-spl` 0.30.1 |
| Toolchain | `scripts/toolchain.env`; SBPF v3 |
| Earlier target | RR-13, `e574c695…`, unchanged. Its findings do not cover this code; [A7](../security/rr13/26-amendment-A7.md) lists what changed since A6, [A6](../security/rr13/25-amendment-A6.md) what changed before |

| Artifact | Bytes | SHA-256 |
| --- | --- | --- |
| `ppv_escrow.so` | 793,072 | `d2eaa9156ced004299d4b618b42711b20b8155fc2e33771f85546f1d232115d7` |
| `ppv_escrow.json` (IDL) | | `45b3af862416cd6131f5b6f05ceaa7168876ae3d6cc1f81ec46c28a19d7844e2` |
| `ppv_core.so` | 190,288 | `8690515ec7bf9d7014f5902092dc669d091f5a1a6ef6df56011266c09e4a1ae5` |
| Recovery build | 769,776 | `fdd75e5368c9a52eb2620db31978eac4d4710f730daaabdca710f1ac2f1a2332` |

## 2. What it does

Three agreement kinds: plain escrow, milestone contract, bounty. The buyer funds a vault
owned by a per-agreement PDA. The seller delivers with evidence. The buyer approves; then
either party triggers the payment. Rules: [specification](../lockbox/maep-specification.md),
[state table](../state-machines.md), [addresses](../pdas.md), [events](../events.md),
[surface](../security/ppv-escrow-surface.md) (written for the earlier target).

**Every way money leaves a vault:**

| Instruction | Who must sign | Goes to | Amount |
| --- | --- | --- | --- |
| `settle` | either party, after `approve_settlement` by the buyer | seller | all that is left |
| `settle_milestone` | either party, after `approve_milestone` by the buyer | seller | that tranche |
| `refund` | seller | buyer | all that is left |
| `resolve_dispute` | the party giving up its claim | the other party | all that is left |
| `split_dispute` | both parties | both | the two signed amounts, summing to all that is left |
| `expire_agreement` | anyone, never delivered in time | buyer | all |
| `expire_milestone` | anyone, never delivered in time, or rejected and not answered in time. The rejection must come within the review, or show that the seller withdrew the evidence | buyer | that tranche |
| `release_agreement`, `release_milestone` | anyone, if both agreed before funding and the review went unanswered | seller | all, or that tranche |

External calls: SPL Token (vault transfers) and `ppv_core::create_proof`. No oracle.

## 3. Roles

| Role | Can | Cannot |
| --- | --- | --- |
| Buyer, seller | the table above | take money alone, or change accepted terms alone |
| Anyone | trigger expiry and release | choose the recipient or the amount |
| Upgrade authority | replace the program; name the pause key | move funds with any instruction in this program |
| Pause key | stop new agreements and deposits for up to 72 hours, then rest 72 | touch an existing agreement, extend or repeat a pause |
| PPV, arbiter, keeper | nothing. No such role exists | |

**Trusted:** the upgrade authority (a malicious upgrade can do anything), the cluster
clock, SPL Token, the token's issuer, Squads if used. Devnet's real Escrow authority is 2
of 3 with no time lock and a shared signer, below the approved 3 of 5
([record](../lockbox/governance-qualification.md)).

## 4. Claims to break

Each but the last has a fixed test, a randomized property and at least one deliberately
removed guard that the fixed test catches. Claim 9 has fixed tests only. Guard ids are those of `tests/harness/mutate.py`.

| # | Claim | Fixed tests | Randomized | Guards |
| --- | --- | --- | --- | --- |
| 1 | The seller is never paid without a buyer signature on that money, except by a release both agreed before funding | `authorization.ts`, `svm/conditional.ts` | A4, S4 | G, C |
| 2 | The buyer gets back only what was given back, signed over, never delivered, or rejected and not answered in time, where the rejection came within the review or showed the seller's withdrawal | `maep.ts`, `svm/closure.ts` | E4, S5 | M, D9 to D18, D25 to D27 |
| 3 | A vault pays out exactly what it took in, once | all | A3, E3, S3, PR-3 | all families |
| 4 | Accepted terms never change unless both sign | `maep.ts` | E1, S1 | M |
| 5 | A payment never cites evidence that is unapproved, foreign or revoked (RR13-001) | `escrow.ts` | PR-4 to PR-6 | property mutants |
| 6 | Expiry and release never both apply; boundaries are exact to the second | `svm/conditional.ts`, `svm/closure.ts` | S1 | M, C, D12, D13 |
| 7 | A split needs both parties and the exact sum | `svm/closure.ts` | S1, S3 | D1 to D8 |
| 8 | A pause stops only new business and ends by itself | `svm/closure.ts` | S6 | D19 to D23 |
| 9 | Nothing PPV operates is needed to get money out | `svm/standoffs.ts` | | |

Places we would look first: optional accounts (leaving one out must never relax a rule);
the redelivery window beside a dispute, the deadline and dead evidence; reuse of reserved
bytes; `split_dispute` over approved tranches; the unchecked `pause` account in
`initialize_agreement` and `fund`; permissionless payout destinations.

## 5. Threats and known issues

[Economic analysis](../lockbox/economic-security-analysis.md),
[threat model](../threat-model.md),
[attack matrix](../security/ppv-escrow-attack-matrix.md) (earlier target).

Known. Items marked **open** wait for a founder decision and are not accepted; please say
if you disagree with any:

1. **A dispute can lock money for good** if one side refuses both a concession and a split.
2. Without a release agreed before funding, a silent buyer locks the money. So does a
   seller who is gone, or refuses, after a rejection that came later than the review
   (accepted by the founder with controls, FD-LB-24). Two ways to get there:
   * the buyer rejects the tranche late, even if it refused the evidence in time;
   * the seller withdrew its evidence, but the buyer's client leaves that evidence out of
     the late rejection. Shown, it saves the refund (FD-LB-25, fixed in LB-06).

   A review too short to use is no longer possible for tranches (FD-LB-26, fixed in LB-06).
   A single payment has no refund clock after delivery at all: withdrawn evidence leaves
   the buyer only an approval or a dispute (**open**, FD-LB-27).

   Such a tranche also remains a reason to dispute for good, which holds every other
   tranche that has not yet lapsed or fallen due, delivered ones included.
3. A seller who misses the redelivery window loses that tranche even if the work was good.
   Founder decision, 2026-12-23.
4. With a release agreed, a silent buyer pays for a false delivery. The program checks that
   evidence exists and whose it is, not that the work is good.
5. The issuer of USDC can freeze a vault.
6. The token list is a client rule. The program takes any Classic SPL mint.
7. A split also divides approved tranches, and tranches due for release, not yet paid.
8. Tokens sent straight to a vault stay there.
9. A stolen pause key can use the pause up. It lasts 72 hours at most, so it covers a
   72-hour time lock only if raised at the right moment.
10. Nothing on chain links a Commerce agreement to its Escrow (FT-FD04, approved, not
    built). Do not treat them as one agreement.
11. Devnet still runs the released program, with OF-ESC-01 and RR13-001 unfixed.
12. The candidate `efa7c72` (amendment A5) must never be deployed: this program would
    misread its terms accounts. None exist on devnet.

## 6. Tests

Results: [final seal](../lockbox/lb06-final-seal.md) and [evidence](../lockbox/evidence/),
files `lb06-*`. To run:

| | |
| --- | --- |
| Host, SDK, indexer | `npm ci && npm test && cargo +1.85.1 test --workspace --locked` |
| Validator and in-process | `scripts/verify-f1.sh` |
| Randomized | `npm run test:invariants:pr`, `npm run test:invariants:release`. `maep.invariant.ts` needs the validator these start; it refuses to run in process |
| Removed guards | `scripts/mutation-qualify.sh`, `-guards.sh`, `-property.sh` |
| Upgrade, multisig, recovery | `scripts/rehearse-localnet.sh`, `rehearse-sbpfv3-upgrade.sh`, `rehearse-governance.sh`, `build-recovery.sh` |

The F1 and randomized gates build the same source with throwaway program ids, so what they
run is not byte for byte the published binary. The in-process suites, the custody script
and the rehearsals were also run on the published binary
([record](../lockbox/evidence/lb06-local-suites.txt)).

Gaps: no coverage-guided fuzzing and no formal verification. Randomized suites do not catch
every removed guard; the fixed tests do. Windows of hours or days are tested in process
(LiteSVM) because a validator's clock cannot be moved.

## 7. Static analysis

| Tool | Result |
| --- | --- |
| `clippy` 1.85.1 | no errors. Warnings: macro `cfg` notices, functions with many arguments, one duplicated attribute |
| `cargo-audit` | nothing vulnerable is linked into a program; [classification](../security/rr13/23-rr13-002-classification.md), founder acceptance pending. `Cargo.lock` is unchanged since |
| OSV advisory export, 2026-12-24 | the same RustSec entries, and one GitHub-only one: `serde_with` 2.3.3, in the lockfile but not in the build graph ([list](../lockbox/evidence/lb06-advisories.txt)) |
| `npm audit --omit=dev` | 0 |

## 8. Reproduce

```
scripts/install-sbf-toolchain.sh && scripts/build-programs.sh
sha256sum target/deploy/*.so target/idl/*.json
```

It refuses anything but SBPF v3. A GitHub-hosted runner and a local machine produced the
same bytes. Node 22, Rust 1.85.1 and `nightly-2024-06-15`; every pin is in `scripts/toolchain.env`.
The recovery build: `scripts/build-recovery.sh <directory>`. If yours differ, stop and tell us.

## 9. Findings

Report privately, as `SECURITY.md` describes, not as a public issue. Each fix gets its own commit, regression test, removed-guard check and amendment.
The code stays [frozen](feature-freeze.md) otherwise.
