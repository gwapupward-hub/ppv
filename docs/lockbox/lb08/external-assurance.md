# External assurance: two scopes (CR-09)

**Drafts only. No firm was contacted, nothing was sent, bought or promised.** Firms and their
evidence are in the [LB-07 shortlist](../lb07/audit-legal-shortlist.md).

**Splitting the tracks makes the first review much smaller: 582 lines of program code instead of 5,162.**

| | Track A | Track B |
| --- | --- | --- |
| Programs | Core 167 and Commerce 415 code lines | Escrow 4,995 and Core 167, plus A8 and the binding |
| Also | what the user signs, the hashing, login, stored agreement texts, the public check | SDK and indexer as a second lot |
| Main question | can a record be forged, misread, leaked or wrongly tied to someone? | can money be taken, paid wrongly or trapped? |
| Skills | Solana review **and** ordinary web security, probably two firms | Solana custody and economic attack experience |
| When | after file proofs and the public check exist | **after A8, not before** |
| Program review | 7,000 to 20,000 dollars, 1 to 2 weeks | 60,000 to 150,000 dollars, 4 to 7 weeks, plus the additions |
| Web review | **no price found; ask** | |
| Fix check | often [one round included][quill], otherwise [5,000 to 20,000 a round][spark] | same; plan two rounds |
| Legal | terms, privacy, e-signing, consumers: narrower | licensing opinion, consumers, disputes |

The Track A program price is [one firm's published range][acc] for 500 to 2,000 lines of Anchor code. The time
for Track A and all totals are my estimates. Rush work is reported to cost [25 to 50 percent more][spark].

## Saving money without lowering the bar

| | Saves | Condition |
| --- | --- | --- |
| Review Track A first, alone | postpones the large cost until demand is shown | Escrow stays closed |
| Put A8 *and* the binding in one Track B audit | one full second look | decide FD-LB-38 and 48 first |
| One fixed commit, reproducible build, known findings listed | auditors' time | done for A7 |
| Core reviewed once, reused for Track B | small | only if Core's bytes do not change |
| Ask about [subsidies][areta] | reported up to 30 percent | last round found was closed |
| **Do not save on** | the fix check, named senior reviewers, the economic part | |

## What makes a firm suitable

| Must | Track A | Track B |
| --- | --- | --- |
| Named people, at least two, for the whole job | yes | yes |
| Published Anchor or Solana reports | one or more | three or more, at least one holding user money |
| Reads a program without being told the findings first, then gets the list | yes | yes |
| Rebuilds the binary and names its hash in the report | yes | yes |
| Writes its own tests; does not only run ours | yes | yes, including two dishonest parties and transaction order |
| Attacks sign-in, access to other people's agreements, and what the wallet shows | **yes** | second lot |
| Severity rules, list of what was *not* covered, report can be published | yes | yes |
| No fee depending on the result; interests declared | yes | yes |
| Receives keys or signs anything | **never** | **never** |

**Counsel** must have: written answers in scope; contract and consumer law in the countries chosen; for Track B,
payment *and* smart-contract experience; no payment in tokens; fixed or capped fee.

## Comparing the answers

Fill in from written quotes only. Weights are a proposal.

| Criterion | Weight | Firm 1 | Firm 2 | Firm 3 |
| --- | --- | --- | --- | --- |
| Reviewers named, relevant reports read by us | 30 | | | |
| Method, and what is left out | 20 | | | |
| Track B: custody and economic attacks; Track A: program *and* web | 20 | | | |
| Fix check: rounds, price, time | 10 | | | |
| Price for the exact scope | 10 | | | |
| Start date and length | 5 | | | |
| Independence, publication, liability | 5 | | | |

Refuse, whatever the score: no named reviewers, no fix check, a guarantee of safety, or a request for keys.

| Counsel | Weight | Firm 1 | Firm 2 | Firm 3 |
| --- | --- | --- | --- | --- |
| Answers our questions in writing, for the chosen countries | 35 | | | |
| Shown experience with this kind of product | 25 | | | |
| Consumer and privacy law in the same team | 15 | | | |
| Price fixed or capped | 15 | | | |
| Time | 10 | | | |

## Drafts

* [Track A security review](drafts/rfq-track-a-security.md)
* [Track B security audit](drafts/rfq-track-b-security.md)
* [Legal counsel](drafts/rfq-legal-counsel.md)

They leave blanks where the founder must decide. Sending them needs a new authorization.

| Kind | What |
| --- | --- |
| Verified | line counts (LB-07) |
| Search extracts only | every price |
| Assumption | totals, time, weights |
| Unresolved | FD-LB-41, 42; permission to contact |

[quill]: https://www.quillaudits.com/pricing
[spark]: https://www.spark.money/tools/crypto-smart-contract-audit-cost-comparison
[acc]: https://accretion.xyz/blog/solana-audit-cost
[areta]: https://areta.market/solana
