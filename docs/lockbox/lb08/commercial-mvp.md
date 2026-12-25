# Track A as a product (CR-03)

**It can deliver value on its own, but nothing shows that anyone will pay for it.** The records
work. What is missing is the part a customer would notice: sending something to another
person who can check it. On careful assumptions, subscriptions alone would not pay for the
outside review and legal advice that a launch needs. **Test demand with about ten real users
before building much.**

Account data (site traffic, bills) is left out because this repository is public. The founder
has it in a private annex.

## Is there demand today?

On devnet, all time, read 2026-12-24 at slot 536746291:

| | Core | Commerce |
| --- | --- | --- |
| Records | 18 proofs, 3 revoked | 6 agreements: 3 executed, 2 cancelled, 1 pending |
| Different wallets | 6 | 7, of which 3 also used Core |
| Latest activity | 2026-12-13 | 2026-10-03 |

Whether any of these is an outside customer is not known. There is no revenue, and no measurement
inside the app, so nobody can say where a new user gives up.

## Who might want it

| Group | Their problem | Fit today | Would they pay? |
| --- | --- | --- | --- |
| **Freelancers and contractors** | scope arguments and late pay. [85 percent report late payment at least sometimes][remote]; [48 percent in a Dutch survey][nl] | agreement plus delivery proof fits; the other side needs a wallet | **unproven**. It documents the argument, it does not get them paid |
| **Digital service providers, small agencies** | sign-off on deliverables, repeated | best fit: repeated use, a named client | unproven; most likely to pay for templates and history |
| Independent creators | showing who had a file first | proof fits, but [OpenTimestamps][ots] is free | unlikely alone |
| Small businesses | contracts, invoices | invoices do not exist; e-signing is cheap elsewhere | unlikely until invoices exist |
| Web3 teams | contributor agreements, grant milestones; already have wallets | **lowest barrier** | plausible, small market |
| Consumers | rarely sign such agreements | poor | no |
| GWAP's own users | already have the login and names | easiest to reach | unproven |

**Start with freelancers and small digital agencies, reached through Web3 teams and GWAP's
community** (FD-LB-52). Consumers are served as the other party, not as the buyer of a plan.

## What others charge

Prices are from search extracts, not opened pages.

| Alternative | Price | What PPV adds | What PPV lacks |
| --- | --- | --- | --- |
| Dropbox Sign | [about 15 dollars a month][ds] | record outside the vendor's control; delivery proof tied to the contract | brand, email signing, legal track record |
| DocuSign | [from 10 dollars, 5 requests a month][docu] | same | same |
| PandaDoc | free tier, then [from 19][docu] | same | templates, payments |
| Bonsai, HoneyBook | [from 9][bonsai], [from 29][honey] | independent evidence | invoices, payments, clients |
| OpenTimestamps | [free][ots] | names, agreements, a readable receipt | price |
| Request Network | [0.05 percent, capped][req] | the agreement behind the invoice | invoices |

**What nobody else in this list combines:** the exact signed version, the delivered file and, later, the
payment, in one record that a third person can check without trusting GWAP. That is the
product. A timestamp alone is not.

## The first valuable moment

It comes when *the other side* opens a link and sees a match. Today it cannot happen.

| Step | Today | Target |
| --- | --- | --- |
| 1. Sign in | login and wallet | same |
| 2. Add the work | paste text | drop a file; it never leaves the device |
| 3. Name the client | paste a wallet address | send a link, or a .gwap name |
| 4. Both sign | both need an account and network fees | same, fees paid by GWAP within a limit |
| 5. Client checks | **not possible** | public page: drop the file, see match or no match |

Time was not measured. Target: under three minutes to step 2, under one minute for step 5.

## Smallest useful product

1. **Agreement both sign**, as it is, plus an invitation link.
2. **File proof**, hashed on the device, tied to that agreement.
3. **Public check page**, no account: the file, or a receipt number, gives match, no match, or revoked.
4. **Receipt** listing the version signed, the files, the times, and what this does not prove.
5. **Terms, privacy and text storage** fixed ([TA-9, TA-10](release-tracks.md#track-a-acceptance-matrix)).

Next, only if the pilot works: **direct-payment invoice.** The client pays the seller's own wallet
directly; PPV reads the finished transfer from the chain and records payer, payee, token,
amount, time and invoice. PPV never receives, routes or can stop the money. Counsel must
confirm that even this stays outside payment regulation.

| Keep | Improve | Remove from Track A | Defer |
| --- | --- | --- | --- |
| Agreement versions and signatures | Proof: files | Escrow page and wording | Direct-payment invoices |
| Text proofs and revocation | Verification: public | Milestone settlement language | GwapScore weighting |
| Receipts | Counterparty: invitation, name | Credential NFTs | Public SDK package and paid API |
| Per-layer switches and mainnet block | Text storage; independent readiness | | Consumer plans |

## Costs

| Item | Figure | Source |
| --- | --- | --- |
| One case on chain (agreement and two proofs) | 0.00326 SOL, about 0.19 to 0.24 dollars at 58 to 73 dollars per SOL | rent measured on devnet; SOL from [search extracts][sol] that disagree |
| Is it refundable? | **No.** Neither program can close a record, so it is a cost, not a deposit | source |
| Putting Core and Commerce on mainnet | about 1.05 SOL in rent, plus temporary buffers | file sizes at the current rate |
| RPC | free to [49 dollars a month][hel] at first | search extract |
| Login and wallets | free up to a limit reported as [499][priv] or 10,000 users, then 299 a month | sources disagree |
| Outside review and counsel | the large cost: see [external assurance](external-assurance.md) | |

## Pricing options

| | For | Against |
| --- | --- | --- |
| **Free checking, paid sending** | matches "access is free"; checks spread the product | needs volume |
| Monthly plan, about 9 dollars | simple, below e-sign brands | weak against free tools |
| Per completed agreement, about 1 to 2 dollars | pay for value | small sums, card fees |
| Paid pilot with an agency, set by hand | **tests willingness to pay now** | does not scale |
| API plan | uses the existing billing | no customer yet |
| Percentage of payments | "paid when value moves" | not without legal advice; not in Track A |

**Recommendation:** checking is always free. During the pilot, ask for money by hand; decide
on a plan only after someone has said yes (FD-LB-53).

## Conservative projection

Illustration, not a forecast. 9 dollars a month, 8 percent of customers leaving each month (my
assumption), card fees 2.9 percent plus 30 cents, starting from zero, twelve months.

| Case | Visitors a month | Sign up | Then pay | Paying after a year | Income in month 12 | Income, whole year |
| --- | --- | --- | --- | --- | --- | --- |
| Low | 100 | 2% | 2% | 0 | 3 dollars | 21 dollars |
| Middle | 500 | 3% | 3.5% | 4 | 37 dollars | 279 dollars |
| High | 2,000 | 5% | 5% | 40 | 356 dollars | 2,660 dollars |

Rates sit at or below published averages for [sign-up][klip] and [payment][fps]. **At 9 dollars, every
30,000 dollars spent on review and advice needs about 3,550 paid customer-months.** Track A
earns that back only through agencies or business contracts, or as the reason people later
use something else. It should be judged on proof of demand, not on income.

## The demand test

Ten outside users, one agreement each, on devnet, with worthless test data and a plain
notice that the records may vanish. Six weeks. Continue if **five finish**, **three come back
with a second case**, and **three agree to a price**. Otherwise stop or change the product.
Interviews can start before anything is built.

| Kind | What |
| --- | --- |
| Verified in LB-08 | devnet counts, rent, source of both programs and the web app, the arithmetic |
| Search extracts only | every competitor price, survey and conversion rate |
| Assumption | leaving rate, prices, fit and willingness to pay |
| Unresolved | whether anyone wants this enough to pay; FD-LB-51 to 55 |

[remote]: https://remote.com/blog/contractor-management/reversing-late-payment-culture
[nl]: https://nltimes.nl/2025/10/26/nearly-fifth-freelancers-face-financial-problems-due-late-payments
[ots]: https://en.wikipedia.org/wiki/OpenTimestamps
[ds]: https://signeasy.com/blog/business/dropbox-sign-pricing
[docu]: https://www.pandadoc.com/blog/docusign-pricing/
[bonsai]: https://www.g2.com/compare/bonsai-vs-honeybook
[honey]: https://www.activepieces.com/blog/honeybook-pricing-2026-plans-fees-and-total-cost
[req]: https://docs.request.network/api-features/protocol-fees
[sol]: https://blockchain.news/prediction/solana
[hel]: https://www.helius.dev/pricing
[priv]: https://markaicode.com/pricing/privy-pricing/
[klip]: https://www.klipfolio.com/blog/value-of-saas-sign-up-rate-benchmarks
[fps]: https://firstpagesage.com/seo-blog/average-saas-conversion-rates/
