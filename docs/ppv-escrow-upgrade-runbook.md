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
`claude/lockbox-lb05-preaudit`; it is not audited or approved for upgrade.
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
| Growth | 24,128 bytes |

The same clean rebuild reproduced the released binary and IDL hashes of all three
deployed programs. It reproduces them only with the runner's paths
(`CARGO_HOME=/home/runner/.cargo`, checkout at `/home/runner/work/ppv/ppv`).
This candidate does not change OF-ESC-01 (the seller can settle without the
buyer; `docs/finality/pf-02-escrow-design-notes.md`). Decide that first, or one
upgrade becomes two.

## Current source candidate (amendments A2 to A6; not approved)

Program source at commit `dc908edd9a7f82c330d870c94beca707f53328a0`, SBPF v3. A
GitHub-hosted runner reproduced it byte for byte. It replaces the LB-04 candidate
`efa7c72`, which **must never be deployed**: this one would misread its terms accounts.

| | |
| --- | --- |
| Binary | 791,648 bytes, SHA-256 `4ebb77a695dcbdd7f05334446d40e5521d577c8db2f5cdaca42383beb76879f7` |
| IDL | SHA-256 `4682ad4215935dccffc608b2d1b1810250dc9cb10d71a1346afa8d63e158d06c` |
| Growth over the released binary | 203,912 bytes: **extend first**, step 2. ProgramData already holds more than the larger size needs (2.9866 of 2.04 SOL on 2026-12-23), so expect to pay the fee only; check again |
| Recovery build | 768,352 bytes, SHA-256 `9e61b0207cf09d010a9f6bb83526d41b345eed14bc8862b2960ba0c47f24c812` ([package](lockbox/recovery-package.md)) |

Core and Commerce source is unchanged since their releases and they keep running
as SBPF v0, so they need no upgrade. An Escrow-only upgrade was rehearsed.

* **Rollback to the released bytes is impossible.** They are SBPF v0 and devnet
  refuses them, and a v3 rebuild of them would bring back OF-ESC-01 and RR13-001.
  Plan to roll forward; the [recovery package](lockbox/recovery-package.md) stops new
  deposits meanwhile.
* Existing funded agreements keep working but gain the approval rule; unfunded
  v1 agreements can no longer be funded. On 2026-12-22 devnet held 3 funded, 1
  completed and 4 unfunded; count again before proposing.
* Every client must be upgraded first: `settle` requires `approve_settlement`,
  and a delivery requires evidence. The web app only reads Escrow; its patch is not
  merged.
* Once any `Approved` or `Expired` state exists, older source cannot read it
  either, whatever it is built as.
* `scripts/devnet-escrow-custody.mjs` speaks the new interface and refuses to run
  until `INTERFACE_RELEASE` in it names this release (step 11).
* Approved target governance (3 of 5, 48 to 72 hour time lock, independent
  security approval) is not in place, and nobody holds a pause key; see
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

1. **Build and hash** from a clean checkout of the candidate with the pins in
   `scripts/toolchain.env`: `scripts/install-sbf-toolchain.sh`, then
   `scripts/build-programs.sh`. It refuses anything but SBPF v3. Record the
   binary and IDL SHA-256. **Rehearse** with `scripts/snapshot-devnet.mjs` and
   `scripts/rehearse-sbpfv3-upgrade.sh`, on a fresh snapshot.
2. **Check size, and extend if the program grows by more than 10,240 bytes.** The
   upgrade resizes ProgramData itself (SIMD-0433), but inside a multisig's call an
   account can grow by only that much. Beyond it the proposal fails at execution,
   after the votes and the time lock. The verifier reports `programDataResizeBytes`
   and `extendFirst`. To extend, any funded wallet runs:

   ```
   solana program extend 7U1bCHQcr8Jg6J8G69JGaAWCRtsrZB1RYx4zo1sNEVF4 <programDataResizeBytes>
   ```

   It needs no authority and leaves the running bytes alone, but it is a live
   transaction: authorise it like the others. It moves the recorded deployment slot,
   so slot-based evidence changes. It works only while SIMD-0685
   (`646WmqJeuJ8HTPyt7dZ6nVsYPGm2ZtF7gC6K9WWdFtMY`) is inactive; check that first.
   **Rehearse** the multisig path with `scripts/rehearse-governance.sh`.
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
10. **Pause key.** Until one is named, nothing can be paused. Naming it is a separate
    founder decision (FD-LB-23) and its own multisig transaction (`create_pause`).
11. **Re-record.** Collect a new release record into `deployments/evidence/`,
    keep the old one, and run `verify-devnet-deployment.yml`. Publish the new
    hashes. Set `INTERFACE_RELEASE` in `scripts/devnet-escrow-custody.mjs` to the
    new release, in its own reviewed change. The custody gate and the client
    read-only flag stay unchanged.

## Stop conditions

Stop, propose nothing further and report both values when: the chain does not hold
the recorded release; a rebuild does not reproduce the approved hash; the buffer
differs; membership or threshold differ from the frozen record; the cluster is not
devnet; or an approver cannot independently verify what they are signing.

## Abort, rollback and incident

* **Before execution:** cancel the Squads proposal and close the buffer from the
  vault (`solana program close` needs the buffer authority's signature, so this is
  also a Squads transaction).
* **Rollback is another upgrade**, with the same checks and approvals, to bytes
  that must also be SBPF v3. The released binary `0acc61de…` is not, so it cannot
  be restored; see the candidate section.
  `PPV_ESCROW_UPGRADE_V1` approvals name the bytes being replaced, so a forward
  approval cannot authorise a rollback.
* **State compatibility:** re-check account layouts against `231dceb` for every
  candidate. Accounts created by the new program must remain readable by the
  rollback binary, or rollback is not available and the proposal must say so.
* **Incident after execution:** keep clients read-only, preserve logs, signatures
  and both binaries, and open a finding. If a pause key exists, it can stop new agreements and deposits
  for up to 72 hours; it touches no existing agreement. There is no recovery or seizure
  instruction, and this runbook adds none.

## Limits

* The workflow cannot see the Squads proposal. Step 7 is a human comparison.
* A member can execute in Squads without running the workflow. The multisig is the
  control; the workflow is evidence.
