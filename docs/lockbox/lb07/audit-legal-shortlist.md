# External audit and legal counsel: shortlist

**No one was contacted and nothing was bought.** FT-FD06 allows sourcing; an engagement needs
your approval.

**How far to trust this page.** Most of these sites cannot be opened from here, so prices and
rankings come from *search extracts*, many from marketing blogs that disagree with each
other. Use them for a budget range. Only written quotes count.

## Audit scope

Counted on 2026-12-24, code lines without comments or unit tests:

| | Lines | In scope |
| --- | --- | --- |
| `ppv_escrow` | 4,995 | yes |
| `ppv_core` | 167 | yes |
| `ppv_commerce` | 415 | only if the binding is built first |
| SDK and indexer | about 4,760, comments included | what a user signs; optional second lot |

### Firms

| Firm | Why | Evidence it does this work | Caution |
| --- | --- | --- | --- |
| **OtterSec** | Solana specialist; audited the multisig PPV relies on | three Squads v4 reports in [Squads' repository][sq] | directories suggest booking [4 to 8 weeks ahead][od] |
| **Neodyme** | Solana specialist; the same | three Squads v4 reports, [same place][sq] | answer times of 5 to 10 working days reported |
| **Zellic** | many published Solana reports | its [public list][z] names Solana or Anchor on 32 lines | reported at the higher end |
| **Trail of Bits** | broad, strong on process and tools | Squads v4 report; its [public list][tob] names them on 11 lines | no price found |
| Certora | formal verification of money rules | Squads v4 audit *and* verification, [same place][sq] | a second step, not a replacement |
| Accretion, Ackee | smaller, possibly faster | [publishes its prices][ac]; [public reports][ak] | check recent custody work |

Ask **OtterSec, Neodyme and Zellic** first, plus Accretion for comparison.

### Cost

| Source | Says |
| --- | --- |
| [Accretion][ac] | 500 to 2,000 lines of Anchor: 7,000 to 20,000 dollars |
| [An auditor's calculator][dc] | 3,000 lines, 23 days: 37,000 to 64,500 |
| [One 2026 roundup][fl] | OtterSec 15,000 to over 100,000; Zellic 30,000 to 150,000 |
| [Another guide][wb] | 20,000 to 150,000; its example prices 2,000 lines at 80,000 |

**My estimate for 5,162 lines: 60,000 to 150,000 dollars, 4 to 7 weeks, after a wait of 4 to
10 weeks.** The calculator scaled up gives about 63,000 to 111,000; the dearest source would
give about 200,000. Add 10 to 20 percent for checking the fixes.

*Subsidy:* Areta's Solana audit programme reportedly covers up to [30 percent, 5,000 to
50,000 dollars][ar]. The last round found closed on 2026-03-07. Worth asking.

### Engagement requirements

* The exact commit and binary hash, named in the report; the firm rebuilds the binary itself.
* At least two named reviewers with Solana custody work, for the whole engagement.
* Escrow and Core in full; the [six priorities](a7-review-report.md#what-an-external-auditor-should-get).
* Severity, reproduction and a list of what was *not* covered. Report may be published.
* One review of fixes included. No fee that depends on the result.
* Conflicts disclosed: token holdings, work for Squads or for GWAP.
* Source and local evidence only. **No keys, no signing, no access to devnet authorities.**

## Legal counsel

**First needed from you:** the operating entity, where it is registered, where users will be, and
whether consumers may use it. Nobody can quote without that. This page assumes the United
States only because FinCEN and state rules came up first; correct it if wrong.

| Firm | Why | Caution |
| --- | --- | --- |
| **Hodder Law** | advertises money-transmitter opinion letters [from 7,500 dollars][ho] | small firm; check state coverage |
| **Ashurst Perkins Coie** | reported [Band 1, Chambers FinTech 2026][pc], blockchain | large-firm prices |
| **Cahill (CahillNXT)** | reported [Band 1][ca], same category | large-firm prices |
| McDermott | says it obtains [money transmitter licences][mw] | large-firm prices |
| Ballard Spahr | [consumer finance and money transmission][bs] | confirm smart-contract work |

Davis Polk, Latham, Paul Hastings and Sidley are also in the [Chambers table][ch].

**Cost.** Only one price was found: 7,500 dollars and up. *My assumption, no source:* a first
written opinion on the [13 questions](../../legal/escrow-legal-review-brief.md) for one
jurisdiction costs 10,000 to 30,000 at a small firm and 30,000 to 80,000 at a large one. Terms
of use, more states or licences cost extra.

**Requirements:** an engagement letter naming the entity; written answers to the 13 questions;
experience with money transmission *and* smart contracts; no payment in tokens; a view on
release by silence *before* the program is audited, because the answer may change it.

### What counsel should look at first

| Topic | What was found | Strength |
| --- | --- | --- |
| Money transmission | FinCEN's [2019 guidance][fi] applies by facts and circumstances | official document, not opened |
| A federal safe harbour for developers | the CLARITY Act stalled in the Senate, [49 to 50 on 2026-09-15][cl], and reportedly lapses on 2027-01-03. **Do not count on it** | several extracts agree |
| Prosecution of developers | one Tornado Cash developer was convicted in 2025 on one count; retrial of the others reportedly [set for April 2027][st] | extracts |
| A ruling of 2026-08-30 that even non-custodial protocols are money transmitters | reported by [one briefing site][bb], with no court or case name | **unconfirmed; do not rely on it** |
| The word "escrow" | California requires a licence for [internet escrow agents][df], also when serving Californians from outside | regulator's site, extract. Whether a program qualifies is a question for counsel |

[sq]: https://github.com/Squads-Protocol/v4/blob/main/README.md
[od]: https://www.smartcontractaudit.com/auditors/ottersec
[z]: https://github.com/Zellic/publications
[tob]: https://github.com/trailofbits/publications
[ak]: https://github.com/Ackee-Blockchain/public-audit-reports
[ac]: https://accretion.xyz/blog/solana-audit-cost
[dc]: https://dev.to/jakemalarczyk/how-much-does-a-solana-smart-contract-audit-cost-numbers-by-project-size-53ck
[fl]: https://flexe.io/blog/best-smart-contract-audit-firms/
[wb]: https://weiblocks.io/smart-contract-audit-cost-guide-2026/
[ar]: https://areta.market/solana
[ho]: https://hodder.law/money-transmitter-msb-legal-opinion-letters/
[pc]: https://www.ashurstperkinscoie.com/en/who-we-are/our-news-work-market-recognition/perkins-coie-highlighted-for-industryleading-fintech-and-blockchain-capabilities-in-2026-chambers-fi/
[ca]: https://www.mondaq.com/pressrelease/182978/cahillnxt-recognized-in-chambers-fintech-2026
[mw]: https://www.mwe.com/?p=317689
[bs]: https://www.ballardspahr.com/services/initiatives/blockchain-technology-and-cryptocurrency
[ch]: https://chambers.com/legal-rankings/fintech-legal-blockchain-cryptocurrencies-usa-nationwide-49:2804:12788:1?l=en-GB
[fi]: https://www.fincen.gov/sites/default/files/2019-05/FinCEN%20Guidance%20CVC%20FINAL%20508.pdf
[cl]: https://bsc.news/news/clarity-act-stalled-senate-sec-cftc-rulemaking
[st]: https://cryptounfolded.com/roman-storm-retrial-delayed-to-april-2027-as-acquittal-motion-remains-pending/
[bb]: https://betabriefing.ai/channels/the-wrapper/briefings/2026-08-31/
[df]: https://dfpi.ca.gov/regulated-industries/escrow-law/

| Kind | What |
| --- | --- |
| Verified in LB-07 | line counts; the GitHub lists (Squads, Zellic, Trail of Bits, Ackee) |
| Search extracts only | every price, ranking and legal item |
| Assumption | the legal cost range; the scaling to 5,162 lines; the jurisdiction |
| Unresolved | jurisdiction, budget, availability, quotes |
