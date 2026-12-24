# Entity, country and law: research for counsel (CR-07)

**This is research by engineers from search results. It is not legal advice, no lawyer has seen
it, and nobody was contacted.** Most sources are law-firm articles read as search extracts. It picks no entity and no country (FD-LB-28, 29). It adds to
the [legal brief](../../legal/escrow-legal-review-brief.md) and its 13 questions.

**The main point: choose the entity for the product that ships first.** Track A alone raises
mostly ordinary questions: contracts, consumers, privacy. Escrow raises financial licensing.
Whether both should sit in one company is itself a question for counsel.

## Where the two tracks differ

| Topic | Track A: records and signatures | Track B: Escrow |
| --- | --- | --- |
| **Money transmission** | nobody's money is touched. Direct-payment invoices only observe a payment; to be confirmed | the open question. FinCEN's [2019 guidance][fincen] looks at who controls the value. The program does; but GWAP's multisig can replace the program |
| **Custody rules in the EU** | software without control over assets is discussed as outside [MiCA][esma], recital 83 | [ESMA][esma] wants the "fully decentralised" exception narrow and points at powers to change or pause. The transition ended on 2026-07-01 |
| **UK** | technology alone is normally outside | final [FCA guidance][perg] looks at actual control, and a promise not to use it may not help. Applications: 30 September 2026 to 28 February 2027; [regime from 25 October 2027][fcagate] |
| **"Escrow" as a word** | do not use it | California licenses [internet escrow agents][dfpi] |
| **Contracts and e-signing** | central. US law accepts electronic signatures with [intent and, for consumers, a consent notice][adobe]. A wallet key shows control of a key, not who a person is | the same, plus silence and penalties |
| **Consumers** | clear terms, price, withdrawal rights where they apply | much heavier: [unfair terms do not bind consumers in the EU][eu]; money that can lock for good |
| **Privacy** | agreement texts and names are personal data. Wallet addresses and hashes on chain may be too, and cannot be erased. The [EDPB's 2026 guidelines][edpb] advise keeping personal data off chain | the same |
| **Sanctions** | screening of users and countries may still apply to a service | sharper. A US court held that *unchangeable* contracts are not property that can be sanctioned ([Van Loon][vanloon]). Ours can be changed, so that reasoning does not obviously help |
| **Disputes** | who decides if a record is challenged; support duty | arbitration, enforcement, unclaimed property |
| **Liability** | a wrong or missing record, a leaked contract, a misleading claim | loss of the whole amount held |

## Kinds of entity

| Kind | For | Against |
| --- | --- | --- |
| Single company, limited liability | simple, cheap, one contract partner | a claim from Escrow reaches everything else |
| **Two companies**: records in one, Escrow in another | limits damage; matches FD-LB-33 | more cost; must be truly separate |
| Company plus foundation | separates protocol from business | expensive; pointless while GWAP controls upgrades |
| Association or cooperative | shared control | slow; rarely fits a small product |
| No entity (person or informal group) | nothing to set up | **personal liability; nobody to sign terms with users. Not suitable for public use** |

## Countries

Not a ranking. Users' countries usually matter more than the company's: an offshore company still
meets US, EU and UK rules when it serves people there.

| Place | Cost to form and keep | Points for | Points against |
| --- | --- | --- | --- |
| US: Wyoming | [about 100, then from 60 dollars a year][wydE] | cheap, known | full US exposure; state money rules |
| US: Delaware | [about 110, then 400 a year][wydE] | investors know it | same |
| UK | not researched | clear new regime | the regime itself, if Escrow is offered |
| EU member state | not researched; differs | one licence serves all, if one is needed | MiCA, consumer and privacy law in full |
| Switzerland | company from [20,000 francs capital; set-up reported at 10,000 to 20,000 dollars][ch] | guides say non-custodial wallets [need no licence][chg] when the provider cannot dispose of assets | cost; upgrade power may count as control |
| Singapore | not researched | respected | since 30 June 2025, serving only foreigners needs a licence [granted rarely][mas]; there is an undefined exception for technical providers |
| UAE | licence [6 to 8 months][lb] | crypto-specific rules | time, cost, substance |
| Cayman, BVI | formation in days to a week; [licence fees 5,000 to 10,000][lb] | common for protocols | little help for consumer trust; BVI reported under FATF monitoring |

**What decides it:** where the founder lives and pays tax; where the first users are; whether Escrow
will be offered; whether outside investment is planned; banking. Only the founder can answer the first.

## Terms of service: what Track A needs

| Clause | Why |
| --- | --- |
| Who the contract is with, address, law, forum | missing today |
| What a record proves and does not | gate F3 |
| Agreement to sign electronically, and how to refuse | consumers |
| Test network notice while on devnet: records may vanish | honesty |
| The user has the right to submit the content; no unlawful content | |
| Records on chain cannot be deleted; what is stored off chain, for how long, how to delete it | privacy |
| Fees, renewal, cancellation, withdrawal | consumers |
| Limits of liability that hold for consumers; no waiver of rights that cannot be waived | |
| Businesses and consumers separated where the law differs | FD-LB-30 |
| Age, sanctioned persons and places | |
| Changes and end of service; what still works without GWAP | records stay on chain |

For Escrow, add the [FD-LB-27 disclosures](../lb07/fd-lb-27-user-protection.md) and the brief's 13 questions.

## Questions specific to Track A

1. Does recording hashes and signatures for others make GWAP a trust or e-signature service provider anywhere? What must it not claim?
2. Does showing that a direct payment happened, between two wallets we do not control, touch payment rules?
3. Is a wallet signature on two hashes enough assent, if the readable text was shown first?
4. Who is responsible for the personal data on chain? Is a hash of a contract personal data?
5. How long may and must agreement texts be kept?
6. If GWAP pays the network fee for a user, does anything change?
7. Can one set of terms serve businesses and consumers?
8. Can Track A start before the Escrow questions are answered, from the same entity?

## Intake questionnaire: the founder fills this in before any request goes out

| | Answer |
| --- | --- |
| Is there an existing company? Name, place, owners | |
| Founder's residence and tax country | |
| Who owns the PPV and GWAP names, code and domains? | |
| First countries to serve; countries to exclude | |
| Businesses, consumers, or both | both (FD-LB-30) |
| Which track first | |
| Expected users and values in the first year | |
| Any fee, and who pays it | |
| Tokens issued or planned | |
| Outside money or partners, now or planned | |
| Who can change or pause the programs | three signers, two needed; no time lock |
| Personal data stored, where, for how long | |
| Earlier legal advice, disputes, letters from authorities | |
| Budget and date | |

| Kind | What |
| --- | --- |
| Verified | what the software does, from source; what is missing in the published terms, at `518d425` |
| Search extracts only | every statement about law, cost and place |
| Assumption | the clause list; that Track A is mostly ordinary |
| Unresolved | FD-LB-28, 29, 39, 41; everything asked above. **Rules change quickly: counsel must check dates** |

[fincen]: https://www.fincen.gov/sites/default/files/2019-05/FinCEN%20Guidance%20CVC%20FINAL%20508.pdf
[esma]: https://www.esma.europa.eu/sites/default/files/2026-09/ESMA75-113276571-1721_Response_to_the_EC_consultation_MiCA_regulation_review.pdf
[perg]: https://handbook.fca.org.uk/handbook/perg18
[fcagate]: https://www.fca.org.uk/firms/new-regime-cryptoasset-regulation/how-gateway-will-operate
[dfpi]: https://dfpi.ca.gov/regulated-industries/escrow-law/
[adobe]: https://helpx.adobe.com/legal/esignatures/regulations/united-states.html
[eu]: https://europa.eu/youreurope/citizens/consumers/unfair-treatment/unfair-contract-terms/index_ga.htm
[edpb]: https://www.edpb.europa.eu/system/files/2026-07/edpb_guidelines_202502_blockchain_v2_en.pdf
[vanloon]: https://www.ca5.uscourts.gov/Opinions/pub/23/23-50669-CV0.pdf
[wydE]: https://www.rho.co/blog/delaware-vs-wyoming-llc
[ch]: https://lawsupport-ch.pages.dev/licensing/crypto-license-switzerland/
[chg]: https://practiceguides.chambers.com/practice-guides/blockchain-crypto-assets-2026/switzerland
[mas]: https://www.mas.gov.sg/news/media-releases/2025/mas-clarifies-regulatory-regime-for-digital-token-service-providers
[lb]: https://legalbison.com/blog/best-offshore-countries-for-crypto-business
