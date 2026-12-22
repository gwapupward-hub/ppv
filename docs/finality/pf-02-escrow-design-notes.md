# PF-02 design notes: Escrow settlement authority, Commerce binding, abandonment

Design and threat analysis only. No program change is made or authorised here.

## OF-ESC-01: the seller can settle without the buyer

> **Superseded 2026-12-22** by
> [of-esc-01-remediation-design.md](of-esc-01-remediation-design.md): P0 blocker,
> explicit buyer approval instead of option B's review window.

`mark_completed` is signed by the seller alone. `settle` accepts either party once
the agreement is `Completed`. A seller can therefore send both in one transaction
and receive the whole vault. The buyer signs nothing after `fund`, and
`open_dispute` has no point at which to land. This applies to `Escrow` and
`Bounty`. Milestone contracts are not affected: each tranche needs the buyer's
`approve_milestone`. Reproduction: `tests/finality/seller-self-settlement.ts`.

`docs/state-machines.md` documents "either party" and justifies it by the case
where a buyer triggers settlement. It also says of concession that neither side
can take the vault. Both are accurate instruction by instruction; together they
do not give a plain-escrow buyer any protection against a dishonest seller.

**Severity:** critical for any use with value. Current exposure is limited:
devnet only, custody gate closed, app read-only for Escrow.

| Option | Change | Trade-off |
| --- | --- | --- |
| A | `settle` requires the buyer's signature | smallest; a silent buyer strands a delivered seller's funds, so it needs an abandonment rule |
| B | buyer may settle at once; seller only after a review window from `completed_at` | keeps liveness; adds a clock and a window parameter |
| C | keep the behaviour and state it plainly | plain escrow is then a timed or conditional payment in name only; not recommended |

**Recommendation:** B, with `open_dispute` halting the window. Until decided,
Escrow should not be activated and no product copy should say the buyer's funds
are held until the buyer approves. Any change is a new program version with its
own review, audit amendment and upgrade.

## RR-4: binding Escrow to Commerce

Today nothing on chain links an escrow to a Commerce agreement; `terms_hash` is
opaque to the program.

| Option | What it guarantees | Cost |
| --- | --- | --- |
| Off-chain binding check in the SDK and indexer (parties, terms hash, amount, mint) shown before funding | detects a mismatch for honest clients | no program change; not enforced |
| Escrow stores the Commerce agreement address and verifies owner, discriminator, status, parties and terms hash at `initialize` | enforced at creation | layout and interface change; couples the custody program to Commerce upgrades |
| CPI into Commerce | no more than the row above, since verification is a read | not justified |

**Recommendation:** the off-chain check first (no custody change), on-chain
binding only if a launch requirement needs enforcement. Founder decision
(FINAL-FD05).

## Abandonment and dispute deadlock

| Stuck case | Today | Candidate rule |
| --- | --- | --- |
| Seller never completes | funds stay until the seller refunds or concedes | buyer reclaim after a deadline fixed at creation |
| Dispute, neither side concedes | stays `Disputed` indefinitely | keep, or a pre-agreed default outcome after a long deadline |
| Bounty sponsor never selects | funds stay; no payee exists | sponsor reclaim after a deadline |
| Participant loses their key | permanent | none without a new authority |

Every candidate rule should be a deadline both parties accepted before funding.
None should introduce an administrator, arbiter or recovery key; that needs
explicit founder approval (FINAL-FD06). A deadline rule is itself a second way
for money to leave a vault: it needs its own invariants (no double payout with
`settle` or `refund`, exact boundary behaviour under validator clock drift,
dispute interaction) before implementation.
