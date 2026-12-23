# External audit package: PPV Escrow candidate (LB-05)

Prepared 2026-12-23. **No auditor is engaged and nobody outside this work has reviewed
this candidate.** Nothing here is deployed.

## 1. Scope

| | |
| --- | --- |
| Commit to audit | `30e7707303b532d597e9ac3a77a751a425d746aa` on `claude/lockbox-lb05-preaudit`. Later commits change documents only |
| Program source | unchanged since `dc908edd9a7f82c330d870c94beca707f53328a0`, which the hashes below and amendment A6 name |
| In scope, custody | `programs/ppv_escrow`: 8,089 lines of Rust, comments and unit tests included |
| In scope, boundary | `programs/ppv_core` (303 lines), called by Escrow for evidence |
| In scope, off chain | `sdk/src/escrow`, `sdk/src/instructions.ts`, `indexer/src`: what a user signs and is shown |
| Out of scope | `programs/ppv_commerce` (664 lines, holds no value, linked to nothing), the web app, Squads |
| Dependencies | `Cargo.lock`; Anchor 0.30.1; `anchor-spl` 0.30.1 |
| Toolchain | `scripts/toolchain.env`; SBPF v3 |
| Earlier target | RR-13, `e574c695…`, unchanged. Its findings do not cover this code; [A6](../security/rr13/25-amendment-A6.md) lists what changed |

| Artifact | Bytes | SHA-256 |
| --- | --- | --- |
| `ppv_escrow.so` | 791,648 | `4ebb77a695dcbdd7f05334446d40e5521d577c8db2f5cdaca42383beb76879f7` |
| `ppv_escrow.json` (IDL) | | `4682ad4215935dccffc608b2d1b1810250dc9cb10d71a1346afa8d63e158d06c` |
| `ppv_core.so` | 190,288 | `8690515ec7bf9d7014f5902092dc669d091f5a1a6ef6df56011266c09e4a1ae5` |
| Recovery build | 768,352 | `9e61b0207cf09d010a9f6bb83526d41b345eed14bc8862b2960ba0c47f24c812` |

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
| `expire_milestone` | anyone, never delivered in time, or rejected within the review and not answered in time | buyer | that tranche |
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
| 2 | The buyer gets back only what was given back, signed over, never delivered, or rejected within the review and not answered in time | `maep.ts`, `svm/closure.ts` | E4, S5 | M, D9 to D18, D25 |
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
   (**open**, FD-LB-24). Three ways to get there, all proved by our reviewer:
   * the seller withdraws its evidence after the review, or so late in it that the buyer
     answers too late; it loses the payment, the buyer the refund (**open**, FD-LB-25, a
     fix is proposed);
   * the buyer rejects the evidence in time but the tranche late;
   * the terms carry a review of zero, or one too short to use. The SDK's proposal builder
     refuses only zero. Its acceptance builder and the program refuse neither.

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

Results: [consolidated report](../lockbox/consolidated-report.md) and
[evidence](../lockbox/evidence/). To run:

| | |
| --- | --- |
| Host, SDK, indexer | `npm ci && npm test && cargo +1.85.1 test --workspace --locked` |
| Validator and in-process | `scripts/verify-f1.sh` |
| Randomized | `npm run test:invariants:pr`, `npm run test:invariants:release` |
| Removed guards | `scripts/mutation-qualify.sh`, `-guards.sh`, `-property.sh` |
| Upgrade, multisig, recovery | `scripts/rehearse-localnet.sh`, `rehearse-sbpfv3-upgrade.sh`, `rehearse-governance.sh`, `build-recovery.sh` |

Gaps: no coverage-guided fuzzing and no formal verification. Randomized suites do not catch
every removed guard; the fixed tests do. Windows of hours or days are tested in process
(LiteSVM) because a validator's clock cannot be moved.

## 7. Static analysis

| Tool | Result |
| --- | --- |
| `clippy` 1.85.1 | no errors. Warnings: macro `cfg` notices, functions with many arguments, one duplicated attribute |
| `cargo-audit` | nothing vulnerable is linked into a program; [classification](../security/rr13/23-rr13-002-classification.md), founder acceptance pending. `Cargo.lock` is unchanged since |
| `npm audit --omit=dev` | 0 |

## 8. Reproduce

```
scripts/install-sbf-toolchain.sh && scripts/build-programs.sh
sha256sum target/deploy/*.so target/idl/*.json
```

It refuses anything but SBPF v3. A GitHub-hosted runner and a local machine produced the
same bytes. If yours differ, stop and tell us.

## 9. Findings

Report privately, as `SECURITY.md` describes, not as a public issue. Each fix gets its own commit, regression test, removed-guard check and amendment.
The code stays [frozen](feature-freeze.md) otherwise.
