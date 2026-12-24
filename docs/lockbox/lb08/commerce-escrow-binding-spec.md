# Commerce–Escrow binding: specification (CR-05)

**Specification only; not implemented.** It replaces the recommendation of the
[LB-07 proposal](../lb07/commerce-escrow-binding-proposal.md). That proposal compared two copies of a
hash. This one makes **Escrow compute the hash itself from what it will really do**, which the
frozen [canonicalization rule](../../canonicalization-v1.md) already demanded.

> *Escrow funds a linked agreement only if both parties signed, in Commerce, a hash that
> Escrow can rebuild from its own accounts.*

## The demonstrated discrepancy

Both signed 2,500,000. The web check accepted an escrow of 9,999,999, because
`assertCommerceEscrowBinding` is *handed* the signed hash and the terms and never checks that one
belongs to the other. Repeated on 2026-12-24 at web commit `518d425`. Rebuilding the hash from
the terms on screen refuses it. No live screen uses that check, and Escrow itself still needs
both signatures on the real amount.

## What is bound

Commerce already stores two signed hashes, so **Commerce does not change**:
`content_hash` is the readable contract; `terms_hash` becomes the commitment below.

| Item | Bound by | Checked against |
| --- | --- | --- |
| Agreement identity | Commerce account address | the account presented; derived from party A and its id |
| Version | version number | Commerce's current version, which is final once executed |
| Buyer, seller | both keys **in their roles** | escrow buyer and seller, and the two Commerce parties |
| Exact amount | base units | escrow amount |
| Token | mint and token program | escrow mint; Classic SPL only, as today |
| Milestones | number, order, amount, deadline and work hash of each | every milestone account |
| Delivery and review deadlines, grace | seconds | terms account |
| Refund conditions | agreement type, release policy, redelivery window and count, rules version | terms account, and a constant in the program |
| Evidence requirements | policy number (1: the seller's own live Core record), and each milestone's work hash | constant; milestone |
| Dispute policy | policy number (0: concession or a division both sign; no resolver) | constant |
| Readable contract | `content_hash` | must equal the escrow's own `terms_hash` |

A later program with other refund, evidence or dispute rules must use another number, so nobody
can be moved under new rules by an upgrade without a new signature. That is a promise of the
*format*. An upgrade key could still replace the program that keeps it.

## Exact bytes

`terms_hash = SHA-256(message)`, 310 bytes, fixed order and widths, little-endian, no separators needed.

| Field | Bytes | | Field | Bytes |
| --- | --- | --- | --- | --- |
| SHA-256 of `ppv:escrow-terms:v1` | 32 | | amount | 8 |
| Escrow program id | 32 | | agreement type | 1 |
| Commerce account | 32 | | release policy | 1 |
| Commerce version | 4 | | evidence policy | 1 |
| rules version | 1 | | dispute policy | 1 |
| buyer | 32 | | delivery deadline, grace, review, redelivery window | 4 × 8 |
| seller | 32 | | redelivery count | 1 |
| token program | 32 | | number of milestones | 4 |
| mint | 32 | | schedule hash | 32 |

Schedule hash: start with `SHA-256(tag "ppv:escrow-schedule:v1" ‖ Commerce account)`; for each milestone in order,
`SHA-256(tag "ppv:escrow-milestone:v1" ‖ previous ‖ index (4) ‖ amount (8) ‖ deadline (8) ‖ work hash (32))`. A tag is the SHA-256 of its name.

**Why not the JSON format v1?** It stays frozen and keeps serving `content_hash`. Rebuilding sorted JSON with
base58 keys inside a custody program is more code and more ways to differ. Fixed bytes have
one form. This is a new, separately named format, as the frozen rule requires for any change.

**Test vectors:** [`binding-vectors.json`](tests/binding-vectors.json), 26 cases: a base, each of 18 fields changed, roles
swapped, milestones reordered, removed, and one unit moved between two with the same total. Made by
[TypeScript](tests/binding-vectors.mts), recomputed by [Python](tests/binding_vectors.py) with only its standard library: 26 of 26
agree, all different. Both were written by the same author, so an auditor should write a third.

## Protections

| Danger | Answer |
| --- | --- |
| **Reading bytes two ways** | fixed widths; numbers have one form; the number of milestones is explicit |
| **A hash from one purpose used for another** | the three tags; the Escrow program id |
| **Replay in another contract** | the Commerce address and version are inside the hash |
| **Replay on another network** | the signature is a Solana transaction on one network and the record exists only there. The program id does *not* separate networks if it is reused; clients must show the network, and the readable contract should name it |
| **One contract, two escrows** | the link account is derived from the Commerce address, so there is one |
| **Swapped accounts** | Commerce: owner, type, derived address, state `Executed`. Milestones: derived address and strict order. Terms: derived address |
| **Swapped roles** | roles are inside the hash; and `{party A, party B}` must be the same two people |
| **Skipping the check** | the flag is in the terms both accept, and `fund` reads it |
| **Changing something after linking** | milestones cannot be added once the total is reached; terms cannot change after acceptance except a longer grace that both sign. The link records what was agreed *at funding* |
| **Commerce upgraded by a stolen key** | a link never gives a right to money. At worst new linked funding is wrong or blocked, and Escrow's own two signatures still hold |

## How it works on chain (if authorized)

1. The parties agree on terms; the client computes the commitment and the readable hash. Both sign in Commerce.
2. The buyer creates the escrow with `terms_hash = content_hash`, the milestones and the terms, and sets the flag. The seller accepts.
3. `begin_link`: checks Commerce, the parties, `content_hash`; creates the link account.
4. `fold_milestone`: once per milestone, in order. The size of a transaction then does not limit the number of milestones.
5. `finish_link`: requires every milestone, rebuilds the 310 bytes from accounts, compares with Commerce.
6. `fund` refuses a flagged agreement without a finished link.

Steps 3 to 5 need no authority over money; the seller signs them so that nobody else can occupy the link. A link
may be replaced only if its escrow was cancelled, which means never funded. No payout, refund,
dispute or expiry ever reads the link. Bounties are excluded.

*Compatibility:* existing accounts read "not required". One spare byte of the terms account; one new
account type; no migration. A signed contract that uses today's `terms_hash` cannot be linked; it
is signed again as a new version.

## Stronger acceptance

Today's test C03 passes on *any* error, a network failure included, and no test hashes the terms.

| Rule | Detail |
| --- | --- |
| Exact failure | each refusal names one expected code, for example `TermsHashMismatch` or `NotAParty`. Any other error fails the test |
| Refusal happened on chain | the program's log line is required; a timeout, a missing account and a client-side throw are failures |
| Nothing changed | every account and balance is read before and after |
| Independent hash | the test computes both hashes with its own code, never the app's, and compares with the *chain* |
| Fixed vectors | the 26 cases run in TypeScript, Rust and Python |
| One case per field | for each row of the table above: sign one value, open another, expect refusal at `finish_link` |
| The 9,999,999 case | permanent regression test in the app and on chain |
| Removed guards | one for every condition; each must be caught |
| Exact programs | binary hashes checked before and after; the current package, not `7c4ea67` |

The [Track A test](tests/track-a-isolation.ts) already follows the first two rules for Commerce.

## Decision

| | LB-07 option B | This specification |
| --- | --- | --- |
| Proves the amounts match on chain | no | **yes** |
| Meets the frozen rule | no | **yes** |
| Program change | about 250 to 400 lines (estimate) | about 400 to 650 lines (estimate) |
| Needed before Escrow holds real value with a Commerce contract | | **yes** (FT-FD04) |

**Recommend this one** (FD-LB-48), in the same change as A8 so that one audit covers both. If Escrow
first runs without Commerce, it can wait. **The web check can be fixed at once and separately** (FD-LB-50):
compute the commitment from the terms on screen, inside the function, and compare.

| Kind | What |
| --- | --- |
| Verified in LB-08 | the discrepancy; 26 vectors in two languages; that Commerce accepts any non-zero hash and that execution is final; that milestones have no edit instruction |
| Assumption | size estimates; that computing cost per step is small. Nothing was run on chain |
| Unresolved | FD-LB-48, 50; review by someone other than the author |
