# Release and custody gates after LB-10

They update [the LB-09 gates](../lb09/release-gates.md). Everything not listed is unchanged. **LB-10 closed no gate.**

## Track A: 3 of 16 pass

| Gate | State 2026-12-25 |
| --- | --- |
| TA-1, 2, 3 | pass for A7 (inherited; no program byte changed) |
| **TA-9 Agreement texts: encrypted, end date, removed with the account, in the privacy policy** | **fails.** Encryption, removal and cleanup are built and tested locally. Open: hosted test, an end for signed agreements, policy text, real key, release |
| TA-14 Usage measured without content | not in place |
| TA-15 Ten outside users finish a case | not started; interviews 0 of 10 |
| the other 10 | unchanged: fail, not built or not shown |

### Steps inside TA-9

| Step | State |
| --- | --- |
| Encryption, access, deletion on three storage types, local | passed |
| Leftover texts: main causes prevented, cleanup built, one rare case left to a monthly report | passed, local |
| Key recovery with test keys | passed, local |
| Private archive in a repository | waits for the founder |
| Hosted preview with a test login | **blocked** |
| Retention for signed agreements | **undecided** (FD-LB-80) |
| Legal review | not engaged |
| Merge and release | not authorized |

**A correction to LB-09.** Its gate table says TA-9 "still fails in production". The inbox is not switched on in the settings of the live app, and the code
treats that as off. (Settings shared across the whole hosting team were not checked.) The weakness applies to the devnet site. The gate fails either way: the fix is not released.

## Track B: 3 of 24 pass

**CUSTODY GATE: CLOSED.** CG-6, 7 and 21 as before; the other 21 are open. A8, binding, audit, legal advice, signers and mainnet are untouched.

PPV is not production-ready on either track.
