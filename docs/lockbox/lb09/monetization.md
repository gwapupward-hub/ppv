# Monetization and unit economics (PD-08)

**No model is supported by customer evidence: nobody has been asked.** What follows compares arithmetic and
other people's prices. Billing stays off.

**Recommendation: checking is free. Test two offers in the interviews: 15 dollars for ten
agreements, and 9 dollars a month.** On paper the monthly plan earns more in every case below; the reason to test packs is that they would suit
irregular use, *if* interviews show it. If someone says yes, sell the first pilot by hand. Choose no plan before that.

## Cost of one unit

| Item | Figure | Class |
| --- | --- | --- |
| One case on chain: agreement and two proofs | 0.00326 SOL: **0.21 dollars** at 65.50 (0.19 to 0.24 at 58 to 73). Not refundable | size verified; **devnet's rent rate, mainnet not checked**; SOL price estimated |
| The same case at the older, higher rent rate | 0.0088 SOL: **0.58 dollars**. Ten credits would leave 8.50, not 12.13 | estimated |
| One proof | 0.00086 SOL: 0.06 dollars | same |
| The same case if SOL is 200, or 300 | 0.65, or 0.98 dollars | verified arithmetic |
| Card payment | [2.9 percent and 30 cents][stripe]; stablecoins [1.5 percent][stripe] | search extract |
| Storing one text | far below a cent | estimated |
| Fixed: hosting, RPC, login | 75 dollars a month | assumed |
| Support | **not included.** Ten minutes of a person's time costs more than any margin below | unknown |

The chain cost is in SOL and the price in dollars. **GWAP should sponsor fees only up to a limit.**

## Six models

Margin after card and chain cost, if GWAP pays the chain. "Fixed" covers 75 dollars a month; "review" repays an assumed 30,000 dollars.

| Model | Example | Left per sale | Fixed needs | Review needs | Fit |
| --- | --- | --- | --- | --- | --- |
| 1. Free plus subscription | 9 a month, 4 cases | 7.59 (84%) | 10 customers | 3,960 paid months | weak for people with few contracts |
| 2. Pay per agreement | 2 each | 1.43 (71%) | 53 a month | 21,000 | clear; card fees eat small sums. At 1 dollar only 0.46 is left |
| **3. Credits** | **15 for ten** | **12.13 (81%)** | **7 packs a month** | **2,470 packs** | would suit irregular use, if interviews show it; one card fee; no cancellations |
| 4. Business plan | 29 a month, 15 cases | 24.66 (85%) | 4 | 1,220 | needs team functions that do not exist |
| 5. API and SDK | 49 a month, 200 proofs | 36.01 (73%) | 3 | 830 | no customer documents, no package, no request yet |
| 6. Enterprise, by hand | 99 a month, 20 cases | 91.56 (92%) | 1 | 330 | **best test of willingness to pay**; support time decides |

Prepaid credits raise questions about refunds, expiry and tax. Ask counsel before selling them.

## What others charge

Search extracts; several disagree. Check before relying on one.

| Offer | Price |
| --- | --- |
| DocuSign Personal | [10 to 15 dollars a month, 5 envelopes][docu]: 2 to 3 dollars each |
| PandaDoc | [free tier][docu], then about 19 |
| Bonsai | [from 9 dollars][agi], sources differ |
| SignWell API | [25 free a month, then 0.85, falling to 0.20][sw] |
| BoldSign API | [30 dollars with 40, then 0.75][bs] |
| Dropbox Sign API | [75 dollars for 50 requests][geek] |
| Qualified time stamps | [about 14 euros for 100][disig]: 0.14 each |
| OpenTimestamps | free |

A price of 1.50 to 2 dollars per agreement sits between API and personal plans. **A bare proof cannot be sold at a
useful price:** the legally stronger time stamp costs 14 cents. The agreement, its delivered files and the outside check together might be; that is untested.

## First year, three cases

Illustration, not a forecast. Starts from zero. Nothing is spent on advertising.

| | Conservative | Base | Optimistic |
| --- | --- | --- | --- |
| Visitors a month; sign up; pay | 100; 2%; 2% | 500; 3%; 3.5% | 2,000; 5%; 5% |
| Customers leaving each month | 10% | 7% | 4% |
| **Subscription at 9:** paying after a year | 0 | 4 | 48 |
| Income; left after card and chain | 20; 17 | 289; 243 | 3,043; 2,565 |
| After 900 dollars fixed cost | **-883** | **-657** | **+1,665** |
| **Credits at 15,** two packs a year, counted from joining: income; left | 7; 6 | 94; 76 | 900; 728 |
| After 900 dollars fixed cost | **-894** | **-824** | **-172** |

Published figures for comparison: [3 to 5 percent of free users pay][cm] is called good; small businesses [leave at 3 to 7
percent a month][churn]. **None of the cases repays an outside review in the first year**, and credits do not even cover fixed cost. The hand-made offer needs the fewest customers.

The optimistic profit assumes fixed cost stays at 75 dollars. That case means about 1,200 sign-ups; one source puts the login provider's free limit at 499 users and the next step at 299 dollars a month. If that is right, the profit is gone.

## Acquisition and retention

* Acquisition cost: no reliable figure found. A 9 dollar customer who stays 14 months (base) leaves about 108 dollars. Paid advertising is unlikely to fit in that; referrals through the check page might.
* Every check shows PPV to someone new. That is the only built-in growth, and [it does not exist yet](third-party-verification.md).
* A record is used once. Repeated use needs repeated work with clients, which speaks for agencies.

## What would change the recommendation

| Interviews show | Then |
| --- | --- |
| fewer than three would pay | no pricing work; change the offer |
| agencies with ten or more jobs a month | monthly business plan by hand |
| occasional users | credits |
| someone asks for an API with a real use | API pilot |

[stripe]: https://stripe.com/pricing?goal=scale-support
[docu]: https://www.pandadoc.com/blog/docusign-pricing/
[agi]: https://agiled.app/blog/contract-and-invoice-software
[sw]: https://www.signwell.com/resources/?p=2968
[bs]: https://boldsign.com/pricing
[geek]: https://geekflare.com/guides/best-esignature-apis/
[disig]: https://eidas.disig.sk/en/qualified-electronic-time-stamps/pricelist
[cm]: https://chartmogul.com/reports/saas-conversion-report/
[churn]: https://www.vitally.io/post/saas-churn-benchmarks
