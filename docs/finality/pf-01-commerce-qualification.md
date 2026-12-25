# PF-01: Commerce qualification

Cases and where each is exercised. "Validator" means a real local validator with
throwaway keys. A source-text test asserts that code exists, not that it behaves.

| Case | Evidence | Level |
| --- | --- | --- |
| Two-party exact-version execution (C01) | app localnet harness; `tests/integration/core-commerce.ts` | validator |
| Revision clears signatures (C02) | app localnet harness | validator |
| Stale signature and stale revision (C03) | app localnet harness | validator |
| Commerce to Escrow terms drift (C04) | app localnet harness (client check only) | validator + client |
| One wallet cannot sign twice for two parties | `core-commerce.ts` | validator |
| Wrong cluster, genesis, program, IDL or SDK | app environment tests | unit |
| Only finalized successful signatures make receipts | app `finality.test.mjs` | unit |
| Failed transaction ignored on replay | `core-commerce.ts` | validator |
| Duplicate webhook or event | app webhook and projection tests | unit |
| Wrong content or terms hash at signing | not found in either harness | **missing** end to end |
| Cancel by either party, then sign | not found in either harness | **missing** end to end |
| Expired blockhash and retry | not found | **missing** |
| RPC or storage outage between confirm and projection | not found end to end | **missing** |
| Wrong connected wallet at handoff | unit and source-text checks only | partial |
| Two real wallets on devnet, desktop and mobile | never run | **blocked** on founder |

## Localnet run, 2026-12-22

Local validator, ephemeral program ids and keys. App harness at web `2c78155`.

| Program build | PPV suite | C01 | C02 | C03 | C04 | C05 |
| --- | --- | --- | --- | --- | --- | --- |
| `7c4ea67` (app pin) | 100 passing | PASS | PASS | PASS | PASS | not applicable (program present) |
| `83b5e88` (Commerce release) | 100 passing | PASS | PASS | PASS | PASS | not applicable (program present) |

## Founder devnet checklist (each signature is yours to make)

1. Two funded devnet wallets, one desktop and one mobile.
2. A creates an agreement; B opens it from the inbox and signs; A signs.
3. Revise after one signature: confirm both signatures clear and the old request fails.
4. Reject once in the wallet, then retry; confirm no duplicate agreement.
5. Switch wallet or cluster before approving: the app must refuse.
6. Close the app between wallet approval and confirmation; reopen and reconcile.
7. Record signatures, the app commit and screenshots.
