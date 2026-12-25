# LB-06 FINAL SEAL: qualification and verdict

2026-12-24. Nothing was deployed, upgraded, signed on a public cluster, merged, funded or
activated. Public clusters were only read. No pull request. The
[feature freeze](../audit/feature-freeze.md) is back in force.

## Verdict: GO WITH CONTROLS, for handing to an external auditor only

**NO-GO for deployment, custody or real value.** PPV is not production-ready.

* This verdict comes from the session that wrote the LB-06 change. **It is not
  independent.** LB-05 had a reviewer that wrote none of it; LB-06 has not. The external
  auditor is the first independent reader of this change.
* Control 1: the auditor confirms the exact commit and hashes before starting.
* Control 2: nobody deploys, extends or upgrades from this commit.
* Control 3: the [blockers](blocker-register.md) stay open until their owner closes them.

## Candidate

Commit for the auditor `53d6e7a1f43afb87662353bfc2fd7f50d4973b9b`; program source unchanged
since `8ced9dc5740056ca32773497b8d65a46f478936b`. SBPF v3.

| Program | Bytes | Binary SHA-256 | IDL SHA-256 |
| --- | --- | --- | --- |
| `ppv_escrow` | 793,072 | `d2eaa9156ced004299d4b618b42711b20b8155fc2e33771f85546f1d232115d7` | `45b3af862416cd6131f5b6f05ceaa7168876ae3d6cc1f81ec46c28a19d7844e2` |
| `ppv_core`, same as A6 | 190,288 | `8690515ec7bf9d7014f5902092dc669d091f5a1a6ef6df56011266c09e4a1ae5` | `e645f974739868f8c793b29ab1be9bd654bfe4fc1d95b0e35895cd51018c093f` |
| `ppv_commerce`, same as A6 | 215,160 | `84994967a83dbe4a2cbbc0a2a6e11063e56b5d62407fd848579356f893664092` | `bd0523c1c8b14be040970cf462e6903420ae4a74c2bbb07aebb106e7be081d4b` |
| Escrow recovery build | 769,776 | `fdd75e5368c9a52eb2620db31978eac4d4710f730daaabdca710f1ac2f1a2332` | not separate |

**Reproducible build.** A local machine and GitHub's hosted runner (at both commits above) gave the
same bytes for all three programs and IDLs ([hashes](evidence/lb06-hosted.txt)). The recovery
build was hashed on one machine only. To repeat, from a clean clone of that commit:

    npm ci
    scripts/install-sbf-toolchain.sh && scripts/build-programs.sh
    sha256sum target/deploy/*.so target/idl/*.json
    scripts/build-recovery.sh /tmp/recovery

## Qualification matrix

PASS means it ran on this candidate and passed. All evidence is local or GitHub-hosted,
none of it from a public cluster.

| Gate | Status | Result |
| --- | --- | --- |
| Hosted matrix on the exact commit | PASS | 14 of 14 jobs, [run 51604036090](evidence/lb06-hosted.txt) |
| Host, SDK and indexer tests | PASS | 1,169 passed, 1 skipped: it covers the time before Escrow had its permanent address, which has passed; Rust 101 |
| Format and clippy | PASS | no errors; warnings as before |
| F1 on a validator | PASS | 163 |
| F1 in process, now with the LB-05 suite | PASS | 97 (was 52) |
| FD-LB-25 and 26 tests fail on A6, pass on A7 | PASS | 10 of 45 fail on A6, 0 on A7 ([output](evidence/lb06-before-after.txt)) |
| Randomized, PR tier | PASS | 3,763 operations, three seeds |
| Randomized, release tier | PASS | 17,910 operations, five seeds; no floor lowered, two added |
| Randomized, seed 20261224, unused by the project's own gates | PASS | 3,812 operations, on fresh validators, MAEP included |
| MAEP run that was inconclusive | PASS | resolved ([cause](lb06-remediation-report.md#5-the-inconclusive-maep-run-resolved)) |
| Removed guards | PASS | 128 of 128 by the fixed tests; the 21 new or related ones also run locally. The randomized suite alone noticed 46 of the 82 it was run against ([list](evidence/lb06-mutations.txt)) |
| Removed host and property checks | PASS | 10 of 10 and 4 of 4 |
| Custody script and indexer versions, localnet | PASS | 11 scenarios, 62 refusals |
| Upgrade from devnet's exact bytes | PASS | 35 checks each for candidate and recovery build; 93 real accounts unchanged |
| Recovery build | PASS | 8 of 8 |
| Multisig, time lock, pause committee | PASS | 11 of 11 and a validator run, with devnet's exact Squads program, locally. The [first attempt](evidence/lb06-rehearsals.txt) used a wrong test build and is not counted |
| Dependencies | PASS | npm runtime: 0. RustSec: the entries already classified, nothing new |
| Commerce C01 to C04 | NOT REPEATED | the check is in the web repository. Same Core and Commerce bytes as when it passed in LB-05 |
| `cargo-audit` itself | NOT RUN | not installed here; replaced by the [OSV export](evidence/lb06-advisories.txt) |
| Independent review of the LB-06 change | NOT DONE | see the verdict |
| Devnet or mainnet behaviour of the candidate | NOT TESTED | not authorized |
| Mainnet feature gates | BLOCKED | no access |
| Governance actually in place | FAIL | Escrow is 2 of 3, shared signer, no time lock |
| Commerce to Escrow binding (FT-FD04) | FAIL | approved, not built; outside LB-06 |
| LOCK-FD06 to 14 traceability | BLOCKED | ratified; the summaries were not received |
| External audit, legal review | BLOCKED | not engaged |

## Deliverables

| Deliverable | Document |
| --- | --- |
| Founder decision register | [founder-decision-register.md](founder-decision-register.md) |
| A6 to A7 change manifest | [amendment A7](../security/rr13/26-amendment-A7.md), `MANIFEST-A7.sha256` |
| Security remediation report | [lb06-remediation-report.md](lb06-remediation-report.md) |
| Qualification matrix, build evidence, verdict | this page and [evidence/](evidence/), `lb06-*` |
| Blocker register | [blocker-register.md](blocker-register.md) |
| External auditor handoff | [../audit/README.md](../audit/README.md) |
