# Commerce–Escrow on-chain binding: proposal

**Proposal. Not implemented, not authorized (FD-LB-22, FD-LB-31).** It answers FT-FD04:
"Require on-chain agreement binding before integrated real-value escrow."

## Today

| | Commerce agreement | Escrow agreement |
| --- | --- | --- |
| Signed by both | yes, one version with two hashes | yes: the buyer creates and proposes, the seller accepts |
| Knows the money | no: only `terms_hash` | yes: parties, mint, amount, deadlines, milestones |
| Knows the other | no | no |

So a client can present an escrow as "the escrow for this contract" when it is not. Nobody
can be paid or charged wrongly by that: Escrow still needs both parties' own signatures.
The harm is a false claim, and disputes about which document governs.

## Options

| | What it adds | Cost | Verdict |
| --- | --- | --- | --- |
| A. Client check only (today's idea) | nothing on chain; today's check also has a hole (CA-1) | small | does not meet FT-FD04 |
| **B. Link account written by Escrow** | Escrow proves that the contract was executed, by the same two parties, over the same `terms_hash`, and is used by one escrow only | one instruction, one account, one flag; no change to Commerce | **recommended** |
| C. B, and `terms_hash` becomes a hash Escrow can recompute from its own accounts | also proves that amount, mint, deadlines and every milestone match the signed document | a new canonical format in every client, more code in custody paths | later, only if counsel or the auditor asks |
| D. Commerce creates the escrow by calling it | one step | Commerce becomes part of custody and of its trust | rejected |

Why B is enough: both parties already sign the exact amount, mint, parties, deadlines and
number of milestones *in Escrow*. B adds what is missing, that this escrow and that signed
contract belong together. The document's figures are then checked off chain by hashing it,
which anyone can repeat.

## Design of B

**Instruction `link_commerce`**, signed by the escrow's **seller**, after the terms are
accepted (one transaction with `accept_terms`) and before funding.

It requires all of:

1. The Commerce account is owned by the canonical `ppv_commerce` id, has its discriminator,
   and its address is the one derived from its own `party_a` and `agreement_id`.
2. Its state is `Executed`. That is final: Commerce revises or cancels only while pending.
3. `{party_a, party_b}` equals `{buyer, seller}`. Commerce does not say who buys, so either
   order is allowed; the roles are Escrow's.
4. `commerce.terms_hash == escrow.terms_hash`, neither zero.
5. The escrow is `Open`, version 2, terms accepted, seller known.

It writes a new account at `["commerce_link", commerce_agreement]` with the escrow's
address, the Commerce version, both hashes, and the time. One contract, one account, so one escrow.

**Flag.** One of the 22 spare bytes of the terms account becomes `commerce_required`. The
buyer proposes it, the seller accepts it with the other values, and `fund` then refuses
without the matching link. Existing accounts read zero: not required.

**Replacing a link.** Allowed only if the linked escrow is `Cancelled`, which means it was
never funded. Otherwise a mistake would use the contract up for good.

**The one rule that matters: a link never gives a right.** No payout, refund, dispute or
expiry reads it. If Commerce were broken or malicious, the worst it could do is block *new*
funding of agreements that asked for a link.

Bounties are out: they have no counterparty at the start.

## Threat model

| # | Threat | Answer | Left over |
| --- | --- | --- | --- |
| T1 | A look-alike Commerce account | owner, discriminator and address checks | none known |
| T2 | A pending, cancelled or older version | state must be `Executed`; the hash is the executed one | none known |
| T3 | One contract shown for two escrows | one account per contract | two contracts with the same text are two contracts |
| T4 | One party occupies the link to block the other | needs the buyer's escrow and the seller's signature | both can agree on a bad one; it is replaced after cancelling |
| T5 | Same hash, different meaning | clients must hash the document they show (CA-1) | a careless client; option C would close it |
| T6 | Commerce is upgraded by a stolen key | a link gives no right | false `Executed` records; blocks new linked funding |
| T7 | Leaving the account out to skip the rule | the flag lives in the accepted terms and `fund` reads it | must be a removed-guard test |
| T8 | A link made after funding to rewrite history | only while `Open` | none known |
| T9 | Buyer and seller swapped between the two | set equality on purpose, roles shown from Escrow | clients must show who pays |
| T10 | Link read as proof of quality or of payment | wording rules; state is always read from Escrow | user understanding |
| T11 | Program ids differ per cluster | the id is compiled in, as for Core | test builds use their own ids |

## Implementation plan (if authorized)

| Step | Work | Gate |
| --- | --- | --- |
| 1 | Founder decision, freeze exception for these files only | FD-LB-31 |
| 2 | `link_commerce`, the flag, the check in `fund`, read-only reader for Commerce | host tests |
| 3 | SDK, indexer and event; the web check hashes the document (CA-1) | unit tests |
| 4 | Fixed tests for T1 to T9; randomized model extended; one removed guard per condition | all guards caught |
| 5 | Version 1 and existing version 2 accounts still finish; upgrade and recovery rehearsals; new size | same suites as A7 |
| 6 | Amendment A8, new hashes, freeze again | full requalification |
| 7 | External audit covers it | auditor |

Expected size, an estimate: 250 to 400 lines of program code. A larger binary also raises
the bytes devnet's Escrow must be extended by (FD-LB-17).

**When.** Built after the audit, it needs a second one. Built before, one audit covers both.
See FD-LB-32.

| Kind | What |
| --- | --- |
| Verified in LB-07 | source of both programs at `53d6e7a`; that `Executed` is final (`ppv_commerce/src/state.rs`); 22 spare bytes; CA-1 |
| Assumption | the size estimate; that no other program needs the link |
| Unresolved | FD-LB-31, FD-LB-32; whether counsel wants option C |
