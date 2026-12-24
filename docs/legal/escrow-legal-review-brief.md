# Legal-review brief: PPV Escrow

Prepared 2026-12-23 for counsel, updated 2026-12-24 for LB-06. **Written by engineers. It is not legal advice, and no
lawyer has reviewed it.** It says what the software does and asks questions. No
jurisdiction, operating entity or user base is assumed; we need those from the founder
first. Nothing described here is live or holds real value.

## What it does

* Two parties agree on an amount, a deadline and what happens after delivery. The buyer
  puts tokens in an account that only the program can move. The program pays the seller
  or returns the money by fixed rules.
* PPV holds no key to that money and no instruction lets PPV move it. **But** whoever
  controls program upgrades could replace the rules. Today that is a 2 of 3 multisig on a
  test network.
* A planned second key can stop *new* agreements and deposits for up to 72 hours. It
  cannot touch existing ones.
* There is no fee, no interest, and nobody judges a dispute.

## Rules users agree to that can cost them money

| Rule | Who can lose |
| --- | --- |
| If both chose it, a buyer who does not answer within the review period (72 hours at least) pays the seller, even for poor work | buyer |
| A seller who does not answer a rejection, made within the buyer's review, inside the agreed window (seven days by default) loses payment for that part, even for good work | seller |
| A seller who misses the delivery deadline can be refunded away by anyone | seller |
| Without the option above, a buyer who never answers leaves the money locked | seller |
| A rejection sent after the review ended returns nothing; the money waits for the seller to act or agree. The exception: the seller took back its evidence and the buyer shows it | buyer |
| A seller who takes back its evidence can no longer be paid for that delivery, and loses the part if it then does not answer a rejection | seller |
| A dispute ends only if one side gives up everything or both sign a division. Otherwise the money stays locked, possibly for good | both |
| The token's issuer can freeze the money | both |
| Transactions cannot be reversed by PPV | both |

## Questions

**Status**
1. Does publishing or operating this make GWAP a custodian, escrow agent, payment or
   money-transmission business, or crypto-asset service provider, given that it controls
   upgrades? Does the pause key change that? Would a longer time lock, or giving up
   upgrades?
2. Does "escrow" as a product word need a licence or a disclaimer?
3. Is running the website, the indexer or a future automatic executor treated differently
   from publishing the program?

**Terms**
4. Is silence as acceptance enforceable? What notice, wording and minimum period does it
   need, and for consumers?
5. The same for losing payment after a missed redelivery window. Could it be a penalty or
   an unfair term?
6. What must each side be shown before signing? Is a wallet signature on the exact terms
   enough assent?
7. Money locked for good after a dispute: what duties, if any, does GWAP have? Do
   unclaimed-property rules apply?

**Disputes**
8. If a named third party could later divide disputed money, is that arbitration, expert
   determination or something else? What licence, neutrality, appeal and insurance would it
   need, and is PPV liable for listing or recommending one?
9. An automatic even split if that person does not act: enforceable?

**Tokens and people**
10. Is limiting the app to USDC enough, given that the program accepts any token through
    other software?
11. Which sanctions, identity or tax-reporting duties apply, and to whom?
12. "PPV Verified" means evidence was committed and approved, not that the work is good.
    What may we claim ([credentials](../credentials.md))?

**Evidence**
13. Only hashes go on chain, permanently. Could a hash be personal data? What must we say?

## What an answer changes

| Answer | Effect |
| --- | --- |
| A resolver is acceptable, and how | opens FD-LB-02 parts 2 and 3; otherwise they stay closed |
| Silence or a missed window needs longer notice | the minimums in the program change, so ask **before** the external audit ends |
| Upgrade control creates custody | governance design (FD-LB-06, FD-LB-23) |
| Required wording | app and terms of use, not the program |

Background: [specification](../lockbox/maep-specification.md),
[dispute policy](../lockbox/dispute-policy-proposal.md),
[economic analysis](../lockbox/economic-security-analysis.md).
