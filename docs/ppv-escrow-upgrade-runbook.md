# PPV Escrow upgrade runbook (devnet)

**Status: prepared, never executed.** Writing this runbook authorises nothing.
Each live step needs its own founder approval. Mainnet is not authorised, and an
upgrade does not open the custody gate: Escrow stays read-only in every client
until a separate, explicit activation decision.

| | |
| --- | --- |
| Program | `7U1bCHQcr8Jg6J8G69JGaAWCRtsrZB1RYx4zo1sNEVF4` |
| ProgramData | `2bWfopyJ8LxJ6azd9ZhaGmfs9S2gGRQKx6TX88ddULAa` |
| Upgrade authority | `FD2spnsMVgsuddPSRWAe3ee4DMbgDx5ivpvVfvKcNrLE` (custody vault) |
| Multisig | `GEE6nE9xN4GsHGo8QHvyqNLH7eM7yLBrtFtfsmH9ip46`, 2 of 3 |
| Released record | `deployments/evidence/ppv-escrow-devnet-231dceb.json` |
| Released binary | 587,736 bytes, SHA-256 `0acc61de…`, built from `231dceb` |

The released binary predates the RR13-001 fix (settlement citing a revoked
`ppv_core` commitment).

**Hold: OF-ESC-01 (P0, open).** A source fix with MAEP exists on
`claude/lockbox-lb01-lb02`; it is not reviewed or approved for upgrade.
No upgrade is proposed or approved while the
candidate still lets a seller settle without the buyer. See
[finality/of-esc-01-remediation-design.md](finality/of-esc-01-remediation-design.md).
The candidate below fixes RR13-001 only and therefore does **not** qualify.

## Obsolete candidate, rebuilt 2026-12-22 (contains OF-ESC-01, do not use)

Commit `e574c69570979081e34e0358673c62f87ba9220d` (frozen RR-13 target):

| | |
| --- | --- |
| Binary | 611,864 bytes, SHA-256 `66fe88016fe56e9a4c79568c6ac2dd41a452a753bfb14ebe800330ea09591315` |
| IDL | SHA-256 `7943fa5fdf308a0daf167e73558fa50ada8e7d0f07db3a7bb74671b2984919e5` |
| Extend required | 24,128 bytes |

The same clean rebuild reproduced the released binary and IDL hashes of all three
deployed programs. It reproduces them only with the runner's paths
(`CARGO_HOME=/home/runner/.cargo`, checkout at `/home/runner/work/ppv/ppv`).
This candidate does not change OF-ESC-01 (the seller can settle without the
buyer; `docs/finality/pf-02-escrow-design-notes.md`). Decide that first, or one
upgrade becomes two.

## Extra conditions for a candidate with amendments A2 and A3

Current source candidate `a7eea7e55f3bd967e5f26174388fe68a7a6fa865` (not
approved): 789,536 bytes, binary SHA-256
`5f06ca6406e6605f048b2c69e61c92fffe8a0c767d95fe6867fe0dd75005125f`, IDL
`626b3d2155770e7da4cdbd2c3bda13ab0bd93186148afdddb4473d31f4043365`, extend by
201,800 bytes.

* Existing funded agreements keep working but gain the approval rule; unfunded
  v1 agreements can no longer be funded. Count both on chain before proposing.
* Every client must be upgraded first: `settle` requires `approve_settlement`.
  The web app is not updated.
* **No rollback once any `Approved` or `Expired` state exists.** Plan to roll
  forward.
* `scripts/devnet-escrow-custody.mjs` must be rewritten before target-cluster
  evidence can be produced.
* Approved target governance (3 of 5, 48 to 72 hour time lock, independent
  security approval) is not in place; see
  [lockbox/governance-qualification.md](lockbox/governance-qualification.md).
  The verifier enforces only today's 2 of 3.

## Who does what

| Role | Who | Notes |
| --- | --- | --- |
| Release owner | founder | authorises each live step |
| Approvers | two distinct custody members | at least one is necessarily not the shared signer |
| Buffer writer | a disposable fee payer | never the program keypair, a treasury or an automation key; holds no authority after step 5 |
| Executor | the custody vault, through Squads | no individual key ever holds upgrade authority |

## Before anything

1. The candidate commit is on `main`, its release gates are green
   (`requiredGates` in `deployments/release-candidates/ppv_escrow.json`), and any
   change to an RR-13 attested file is covered by a recorded amendment.
2. Independent review of the delta from `231dceb` is recorded, or the founder has
   accepted its absence in writing. Prior RR-13 findings do not cover amended code.
3. Clients send the optional `core_proof` account on `settle` and
   `settle_milestone`. This is an interface change: a client built from the old
   IDL will fail against the new program. Upgrade clients with activation, not after.

## Procedure

1. **Build and hash** from a clean checkout of the candidate with Anchor 0.30.1,
   Solana 1.18.17, Rust 1.85.1 (host) and nightly-2024-06-15 (IDL), using the
   runner paths above; other paths can change the bytes. Record the
   binary and IDL SHA-256.
2. **Check capacity.** ProgramData holds exactly the released 587,736 bytes, with
   no spare room. A larger candidate needs
   `solana program extend <PROGRAM_ID> <BYTES>` before the upgrade, a separately
   authorised transaction paid by any funded key. The verifier reports
   `extendBytesRequired`.
3. **Collect two approvals.** Each custody member signs exactly this message
   (`upgradeApprovalMessage` in `scripts/verify-escrow-upgrade.mjs`):

   ```
   PPV_ESCROW_UPGRADE_V1
   program=ppv_escrow
   program_id=7U1bCHQcr8Jg6J8G69JGaAWCRtsrZB1RYx4zo1sNEVF4
   commit=<40-hex candidate>
   binary_sha256=<candidate binary>
   idl_sha256=<candidate IDL>
   replaces_binary_sha256=<released binary>
   cluster=devnet
   ```

4. **Run `Verify escrow upgrade`** (`mode=pre-upgrade`, no buffer). It rebuilds
   the candidate and refuses on any mismatch of bytes, approvals, cluster,
   authority or live Squads membership.
5. **Write the buffer** and hand it to the vault:
   `solana program write-buffer target/deploy/ppv_escrow.so`, then
   `solana program set-buffer-authority <BUFFER> --new-buffer-authority FD2spns…`.
6. **Run the workflow again with `buffer` set.** Do not propose until it passes.
7. **Propose in Squads** a `bpf_loader_upgradeable::upgrade` of the program from
   that buffer, spill to the buffer writer, authority the custody vault. Each
   approver independently compares the buffer address in the proposal with the
   one the workflow checked.
8. **Reach 2 of 3 and execute** from Squads.
9. **Run the workflow with `mode=post-upgrade`.** It requires the approved bytes,
   the same authority and a newer deployment slot.
10. **Re-record.** Collect a new release record into `deployments/evidence/`,
    keep the old one, and run `verify-devnet-deployment.yml`. Publish the new
    hashes. The custody gate and the client read-only flag stay unchanged.

## Stop conditions

Stop, propose nothing further and report both values when: the chain does not hold
the recorded release; a rebuild does not reproduce the approved hash; the buffer
differs; membership or threshold differ from the frozen record; the cluster is not
devnet; or an approver cannot independently verify what they are signing.

## Abort, rollback and incident

* **Before execution:** cancel the Squads proposal and close the buffer from the
  vault (`solana program close` needs the buffer authority's signature, so this is
  also a Squads transaction).
* **Rollback is another upgrade**, with the same checks and approvals, back to the
  released bytes. Rebuild `231dceb` and confirm it equals `0acc61de…` first. It
  reintroduces RR13-001, so it is only for a defect worse than that one.
  `PPV_ESCROW_UPGRADE_V1` approvals name the bytes being replaced, so a forward
  approval cannot authorise a rollback.
* **State compatibility:** re-check account layouts against `231dceb` for every
  candidate. Accounts created by the new program must remain readable by the
  rollback binary, or rollback is not available and the proposal must say so.
* **Incident after execution:** keep clients read-only, preserve logs, signatures
  and both binaries, and open a finding. There is no administrative pause,
  recovery or seizure instruction, and this runbook adds none.

## Limits

* The workflow cannot see the Squads proposal. Step 7 is a human comparison.
* A member can execute in Squads without running the workflow. The multisig is the
  control; the workflow is evidence.
