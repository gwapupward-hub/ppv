# Escrow governance: moving to 3 of 5 with a time lock

**Plan. Nothing was signed, and no authority changed.** Each step on a real network needs
its own authorization.

## Today, read from devnet on 2026-12-24 (slot 536739719, one provider)

| | Core and Commerce | Escrow | Target for Escrow |
| --- | --- | --- | --- |
| Threshold | 2 of 3 | 2 of 3 | 3 of 5 |
| Time lock | 0 | 0 | 72 hours |
| Signers | `2FFVcm9…`, `58kuGbx…`, `BJmFM4k…` | `5y12g4G…`, `HDkMBuf…`, `BJmFM4k…` | five new ones, none shared |
| Proposals ever created | **0** | **0** | at least one test first |

* **Neither multisig has ever been used.** No proposal was ever created on either, so nothing
  shows that two signers can act through it. The release process collects approvals as signed
  messages, off chain, which proves a key exists but not that an upgrade would go through.
* **Two signers can replace the program at once, with no warning.** Rehearsed.
* **This pattern has been exploited.** Reports say Drift lost about 285 million dollars on
  2026-04-01: two of five signers were tricked into signing in advance, days after its time
  lock was removed ([BlockSec][b], [The Hacker News][h]; read as search extracts).
* **Squads:** its repository lists audits by OtterSec, Neodyme, Certora and Trail of Bits
  ([README][s]). Its documentation says the program has been unchangeable since November 2024.
  **On devnet it is not:** `HM5y4mz…` can still upgrade it. Mainnet was not checked: no
  mainnet access from here.

[b]: https://blocksec.com/blog/drift-protocol-incident-multisig-governance-compromise-via-durable-nonce-exploitation
[h]: https://thehackernews.com/2026/04/drift-loses-285-million-in-durable.html
[s]: https://github.com/Squads-Protocol/v4/blob/main/README.md

## Two ways to get there

Both rehearsed locally on the exact Squads program devnet runs, with throwaway keys
([tests](tests/governance-migration.ts), 5 of 5).

| | A. Change the existing multisig | B. New multisig, hand over the authority |
| --- | --- | --- |
| How | one proposal adds five, removes three, sets 3 of 5 and 72 hours, all or nothing | create it, then the old one hands over the upgrade authority |
| Program's upgrade authority | same address | new address; every record and manifest changes |
| If something is wrong | nothing changes | **a wrong address loses the program for good.** Solana's checked handover needs both sides to sign, and two vaults cannot sign together, so only the unchecked one works |
| Trap | an upgrade the *old* signers had approved survives the change. One new member could run it after the lock | none from the old one |

**Recommendation: A**, with one condition: no approved proposal may exist when it runs.
Today none exists on either multisig. If one does, cancel it first and check again after.

## Signer independence

Every line must be evidenced for each signer before the change, not promised.

| Rule | Evidence |
| --- | --- |
| Five different people, none a Core or Commerce signer, none a fee payer, treasury, automation or pause-only key | signed statement; keys compared on chain |
| At most two who work for, or are paid mainly by, the same organization or household | statement |
| A hardware wallet each, bought separately; backups in different places; no shared cloud account, password manager or phone | checklist, photo of the sealed backup |
| Separate computer for signing, not the one used to write or review code | checklist |
| Each can read and explain a proposal alone | a drill with one planted wrong hash, which must be refused |
| A backup way to reach every signer that is not one chat app | tested call |

The founder alone can name them (FD-LB-06). **If five independent people cannot be found,
real value should wait.** Five keys held by two people are a 2 of 2 in disguise.

## Signing rules

1. A proposal is announced with commit, binary and IDL hashes and buffer address *before* it opens.
2. Each signer rebuilds or compares the hash itself, on its own machine.
3. **Never sign a transaction that uses a durable nonce, and never sign ahead of time.**
   That is how Drift was reported to fall.
4. The time lock is never shortened "for now". Shortening it waits out the old lock (rehearsed).
5. Alerts to all five, outside the signers' computers, on every new proposal, approval,
   member, threshold or lock change, and on any nonce account tied to a signer.
6. A monthly check that every key still works, without sending a transaction.

## Emergencies

| Event | What works | What does not |
| --- | --- | --- |
| Bad program, keys safe | pause new deposits at once (not created yet, FD-LB-23), then a fix or the recovery build after the lock | a fix in under 72 hours |
| One or two keys stolen | the other three cancel and replace them; pending proposals become void | |
| **Three keys stolen** | everybody can see it for 72 hours | **the two honest signers cannot cancel it.** Cancelling also needs three. Rehearsed |
| Three keys lost | settlement, refund and expiry go on | the program can never be changed again |

**The time lock is a warning, not an exit.** Within 72 hours a buyer whose seller has not
delivered cannot get out, nor can anyone in a dispute. What they can do:

| Party | Way out within 72 hours |
| --- | --- |
| Seller | refund the buyer, always, unless disputed |
| Both, if they agree | dispute and divide, in minutes |
| Either, for approved money | pay it out at once |
| Buyer alone, undelivered or unanswered | **none** |

Options for founder and counsel: accept and disclose it; a longer lock, up to the 90 days
Squads allows, which also delays fixes; or give up upgrades once the program has proved
itself. Recommended now: 72 hours, exposure limits, disclosure (FD-LB-35).

## Qualification plan

| Step | What | Needs |
| --- | --- | --- |
| G1 | Local rehearsal of the change, the trap and the failures | done |
| G2 | Name five signers, collect the evidence above | founder |
| G3 | Update `verify-escrow-upgrade.mjs`: it still expects 2 of 3 and no lock | freeze exception; hashed by A7 |
| G4 | On devnet, a harmless proposal shows that the three *current* signers can act | authorization: live transactions |
| G5 | Drill with the five on a throwaway devnet multisig: create, approve, cancel, wait, replace one, refuse a bad hash | authorization |
| G6 | Change the devnet Escrow multisig (way A); read it back from two providers | authorization: authority change |
| G7 | One real upgrade through it, 72 hours, on devnet | authorization, after the audit |
| G8 | Same separation for Core and Commerce, 2 of 3, with a lock | founder |
| G9 | Mainnet: check that Squads there is unchangeable and matches its audited source | mainnet read access |

Stop at any failed step. Up to G6, going back means changing nothing.

| Kind | What |
| --- | --- |
| Verified in LB-07 | the devnet table; five migration tests; Squads' lock and cancel rules in its source |
| Inherited | the upgrade rehearsals of LB-06 |
| Search extracts only | Drift, Squads' statement that it is unchangeable |
| Assumption | that the program deployed on devnet matches the published source |
| Unresolved | FD-LB-06, 17, 23, 34 to 37 |
