# Commerce acceptance evidence, inspected

**C01 to C04 pass on the A7 Commerce and Core binaries, and on the exact bytes devnet runs.
Two of the four prove less than their names suggest.** LB-06 had left this as "not repeated".

Ran on 2026-12-24 on local validators, with the GwapSpot web repository's own harness at
`518d425` (`main`, 2026-12-22). That repository was read, not changed.

| Check | A7 (`8690515e…`, `84994967…`) | Devnet's bytes (`91f95db4…`, `c59e208c…`) | What it really proves |
| --- | --- | --- | --- |
| C01 two wallets sign the same version, then it executes | PASS | PASS | as named, on chain |
| C02 a revision clears signatures | PASS | PASS | as named, on chain |
| C03 stale signatures and revisions are refused | PASS | PASS | the harness accepts *any* error as a refusal. Repeated with a stricter copy: both fail with `StaleVersion`, the right reason |
| C04 Commerce and Escrow terms must match | PASS | PASS | **only a JavaScript function.** No Escrow program is involved. Amount, mint and schedule are tried here; roles and hashes only in unit tests |
| C05 | not applicable | not applicable | the harness says so itself; it is not a pass |

The first attempt on both failed: the harness asked a new validator for a finalized block
time that did not exist yet. Waiting for finality fixed it. No code changed. The web
repository's 100 unit tests for PPV also pass.

## Findings in the web repository

* **CA-1, medium. The binding check does not check the terms against the hash both parties
  signed.** `assertCommerceEscrowBinding` (`app/lib/ppv/commerce-binding.ts:59`) compares the
  hash it is *given* with the one on chain, and the terms it is *given* with the escrow. It
  never hashes the terms. Shown: with 2,500,000 signed, it accepted 9,999,999. The fix is
  to hash `reviewedTerms` inside the function.
* **CA-2, low. Nothing calls it.** Only its tests and the harness do. There is no Escrow
  screen, so no user is exposed today.
* **CA-3, low. C03 accepts any error**, a network failure included.
* **CA-4, note.** The harness builds against the older package `7c4ea67`; devnet's deployed
  programs and A7 differ from it in bytes, not in the interface used here.

All four are in another repository and need their own authorization (FD-LB-33). CA-1 must be
fixed before any screen relies on it.

| Kind | What |
| --- | --- |
| Verified in LB-07 | everything in the tables; [log](../evidence/lb07-checks.txt) |
| Not shown | a real wallet (Privy, Phantom), devnet itself, the hosted workflow's run history (no API access to that repository) |
| Inherited | LB-04 and LB-05 results on earlier web commits |
