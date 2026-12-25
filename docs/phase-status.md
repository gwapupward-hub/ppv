# Build Status and What Is Blocked

## Where each phase stands

| Phase | Status | Where |
| --- | --- | --- |
| 0 — Protocol identity | Done | `Anchor.toml`, `deployments/`, [deployment-gates.md](deployment-gates.md) |
| 1 — Escrow kernel | Done | `programs/ppv_escrow`, [state-machines.md](state-machines.md) |
| 2 — Events + receipts | Done | `@gwap/ppv-indexer`, [indexing.md](indexing.md), [receipts.md](receipts.md) |
| 3 — Proof vault | Done | `submit_proof`, [pdas.md](pdas.md) |
| 4 — Approval | Done | `approve_proof` / `reject_proof`, settlement citing evidence |
| 5 — Disputes + refunds | Done | `open_dispute`, `resolve_dispute`, `refund`, `cancel` |
| 6 — Milestones | Done | `create_milestone` … `settle_milestone` |
| 7 — Contracts + terms | Done | `verifyTermsBinding`, [contracts.md](contracts.md) |
| 8 — Invoices | Done | `verifyInvoice`, [compositions.md](compositions.md) |
| 9 — Bounties | Done | `select_counterparty`, [compositions.md](compositions.md) |
| 10 — Ecosystem contract | Done | `normalizeEscrowEvent`, [ecosystem.md](ecosystem.md) |
| 11 — Credentials | Done | `escrowCredential`, [credentials.md](credentials.md) |
| 12 — Optional NFT | **Blocked** | needs a deployed program |
| 13 — Advanced arbitration | **Blocked** | needs legal review and founder authorization; [freeze](audit/feature-freeze.md) |

**All three programs are deployed to devnet**, and nowhere else. "Done" above
describes code and tests; it is not a statement about the deployed bytes.

| Program | Devnet release commit | Note |
| --- | --- | --- |
| `ppv_core` | `861a8df` | [release record](releases/ppv-core-devnet-v1.md) |
| `ppv_commerce` | `83b5e88` | |
| `ppv_escrow` | `231dceb` | predates the RR13-001 fix; custody gate closed |

Addresses, hashes and authorities are in
[finality/status-manifest.json](finality/status-manifest.json), taken from
`deployments/evidence/`.

## What is blocking the rest

1. **Independent security review (RR-13).** RR13-001 is verified fixed in
   source; the whole review is still open.
2. **Legal review** of the settlement and dispute paths and of what "PPV
   Verified" claims (see [credentials.md](credentials.md)).
3. **Escrow upgrade.** Deploying the RR13-001 fix needs an exact qualified
   candidate and separate multisig approval. It is not authorized.
4. **Proof lifecycle assurance (F-06).** Narrowed, still open.
5. **Sign-off on accepted limitations** in
   [security-model.md](security-model.md): stranded donations, no expiry, no
   arbiter, a bounty sponsor who never selects, classic SPL Token only.

Phase 12 (optional NFT) and Phase 13 (arbitration) are deferred. Arbitration
also needs a policy on who may judge ([arbiter-policy.md](arbiter-policy.md)).

`npm run test:f1` is the local-validator gate, and CI runs it.
