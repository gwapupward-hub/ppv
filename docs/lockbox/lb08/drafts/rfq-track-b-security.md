**DRAFT. NOT SENT. Sending needs the founder's authorization.** Do not send before amendment A8 is final. Blanks in [brackets] are open.

# Request for a nonbinding quotation: PPV Escrow

We ask for a written, nonbinding quotation. This is not an order, and it commits neither side.

**About it.** Two parties agree on an amount and milestones. The buyer's USDC waits in an account only the
program can move; fixed rules pay the seller or return it. Nobody at GWAP can move it, but a multisig can replace the
program. No real value has been held. Mainnet is not authorized.

**Scope**

| Lot | What | Size |
| --- | --- | --- |
| 1 | `ppv_escrow` and `ppv_core`, Anchor 0.30.1 | [about 5,200 code lines plus A8 and the binding], commit [final commit], binary [hash] |
| 2, optional | what a user signs: SDK, event decoder, indexer | about 4,800 lines with comments |

**Please examine first**

1. Both parties as attackers: evidence, disputes, late rejections, redelivery limits, and all of them combined.
2. Transaction order near deadlines.
3. The single payout function and every instruction that pays.
4. The hand-read Core record, every optional account, and the link to the signed contract.
5. Everything that can lock money for good. Is the list in our documents complete?
6. What the upgrade key, the pause key and *Core's* upgrade key could do.

**Please state in the quotation**

* At least two named reviewers for the whole engagement, with public reports on Solana programs that hold money.
* Method, including economic analysis and your own tests; whether formal verification is offered, and for what.
* That you rebuild the binary and name its hash.
* Price, currency, taxes; one fix check included; price of a second round and of a changed commit.
* Earliest start, length, and what happens if we are late.
* What is not covered; whether the report may be published; liability; interests in GWAP, Squads or token issuers.

**We provide:** source, reproducible build, about [number] tests, removed-guard results, threat model and known limits after
your first pass. **We never provide** keys, signing or devnet authorities. No part of the fee may depend on the result, and we do not pay in tokens.

Reply by [date] to [contact].
