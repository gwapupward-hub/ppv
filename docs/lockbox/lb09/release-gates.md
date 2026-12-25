# Release and custody gates (PD-10)

They update the [Track A matrix](../lb08/release-tracks.md#track-a-acceptance-matrix) and the
[custody register](../lb08/custody-activation-gates.md). Requirements not repeated here stand.

## Track A: 3 of 16 pass. LB-09 closed none

| Gate | State 2026-12-24 | Changed in LB-09 |
| --- | --- | --- |
| TA-1, 2, 3 | pass, for A7 (inherited) | no program byte changed |
| TA-4 Escrow fault cannot stop Track A | fails | |
| TA-5 Anyone can check a record | fails | [design](third-party-verification.md) |
| TA-6 Files | not built | in the same design |
| TA-7 Invitation without a wallet address | not built | |
| TA-8 Every screen says what a record proves | not shown | wording proposed |
| **TA-9 Agreement texts: encrypted, end date, removed with the account, in the privacy policy** | **still fails in production** | candidate does encryption and removal; end date, policy text and release are open |
| TA-10 Terms of use | fails | waits for entity and country |
| TA-11 Outside review | not engaged | the separate AI review does not count |
| TA-12 Upgrade keys | fails | |
| TA-13 Monitoring and support | not shown | |
| TA-14 Usage measured without content | not in place | |
| TA-15 Ten outside users finish a case | not started | interviews blocked at 0 of 10 |
| TA-16 Mainnet | not authorized | |

## Track B: 3 of 24 pass. LB-09 closed none

**CUSTODY GATE: CLOSED.** CG-6, 7 and 21 pass for A7 or in tests (inherited). The other 21 are open exactly as in LB-08. A8, the binding,
the audit, legal advice, signers and mainnet are all untouched, as ordered.

PPV is not production-ready on either track.
