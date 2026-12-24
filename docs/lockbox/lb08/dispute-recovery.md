# Getting out of a dispute (CR-06)

**Analysis only. The independent resolver stays deferred until legal review and a separate
authorization.** It extends the [LB-07 analysis](../lb07/dispute-recovery-options.md).

**New proposal: let either side give up *part* of its claim, alone.** Today a party can concede
everything or nothing. Partial concession needs no judge, no deadline and no legal reading of silence,
takes nothing from anyone who does not give it, and shrinks what is locked.

## Comparison

| | Ends it if one side is gone? | If one side refuses? | Seizure or judge? | Built? |
| --- | --- | --- | --- | --- |
| **1. Bilateral settlement** | no | no | none | yes: full concession, or a division both sign in one transaction |
| **1a. Recorded offers, accepted later** | no | no | none | no |
| **1b. Partial concession** | shrinks it | shrinks it | none: each gives only its own claim | no |
| **2. Conditional settlement agreed in advance** (after N days, X to one and Y to the other) | yes | yes | agreed beforehand | no |
| **3. Time-bounded negotiation**: an unanswered offer takes effect after at least 14 days | **yes** | no | silence decides | no |
| **4. Independent person both accepted** | yes | yes | **a judge** | deferred |
| **5. A court or arbitrator outside the program** orders a party to sign | if it can be found | yes, slowly | the law | works today |
| 6. A backup key each side names for itself | lost key only | no | none | no |
| 7. PPV decides, or locked money is burned | yes | yes | administrative | rejected |

"Time-bounded negotiation" with nothing at the end is only a reminder. The end has to be 2, 3 or 4.

## How each behaves under attack

| | Dishonest buyer | Dishonest seller | Someone disappears | Junk evidence | Enforceable? | Cost to run |
| --- | --- | --- | --- | --- | --- | --- |
| 1, 1a | waits for the other to need the money | same | locked | irrelevant | ordinary settlement | none |
| **1b** | gains nothing from conceding; the honest side can release what it accepts | same | the present side can only give, so it helps the *absent* one | irrelevant | each gives up its own claim; counsel to confirm | none |
| 2 | gets X by doing nothing | gets Y by doing nothing | ends | irrelevant | possible penalty or unfair term, above all for consumers | none |
| 3 | makes greedy offers and hopes | same | **ends; the present side decides the terms** | irrelevant | is silence consent? Weak for consumers | notices |
| 4 | tries to sway or bribe | same | ends | **decisive** | arbitration or expert law; licence, neutrality | fees; not found for small cases |
| 5 | avoids being identified | same | judgment by default possible | a court weighs it | yes, where the person can be found | high against small sums |

**Incentives.** With a fixed rule, disputing pays: a refund by default gives a dishonest buyer everything,
payment by default gives it to a dishonest seller, an even split gives either half
([test](../../../tests/invariants/dispute-policy.test.ts)). A lock pays nobody but helps whoever can wait longer.
Option 1b does not change who can wait; it only shrinks the amount they fight over.

**Example.** 1,000 locked. The buyer thinks the work is worth at least 300, the seller admits at least 200 is
not earned. Each releases that alone: 300 to the seller, 200 to the buyer. 500 stays locked instead of 1,000.

**What the law seems to say** (search extracts, not advice):

* Marketplaces do treat silence as acceptance: Upwork releases [after 14 days][up]. That is a contract with a company, not a program.
* Terms that are unfair to a consumer [do not bind the consumer in the EU][eu]; Australia has warned about [deemed acceptance][au].
* Whether decentralised arbitration can be enforced under the New York Convention is [not settled][ny].

[up]: https://support.upwork.com/hc/en-us/articles/360000990208
[eu]: https://europa.eu/youreurope/citizens/consumers/unfair-treatment/unfair-contract-terms/index_ga.htm
[au]: https://webiis08.mondaq.com/australia/contracts-and-commercial-law/1702472/unfair-contract-terms-and-deemed-acceptance-the-enforceability-of-clauses
[ny]: https://legalblogs.wolterskluwer.com/arbitration-blog/decentralised-justice-and-the-new-york-convention/

## Partial concession, in outline

* In a dispute, a party signs `concede_part(amount, expected_remaining)`. The money goes at once to the *other* party's account.
* Limits: more than zero, less than what remains; the expected remainder must be exact, so a race fails safely. The last part uses the existing full concession.
* State stays `Disputed`. A buyer's concession counts as paid, a seller's as returned ([R6](a8-remediation-design.md#7-smaller-items-r6-r7-r8)).
* Approved and already due tranches stay reserved: neither side may give away money that is already owed. *This is the hard part to design and test.*
* No admin, no timer, nothing for a third person to call. The app must say it cannot be undone.

## Recommendation

1. **Consider 1a and 1b for A8** (FD-LB-46). They raise no question of silence, but they add custody code; say no if the audit must stay as small as possible.
2. **Ask counsel** about 2 and 3, for businesses and consumers separately. Build neither before the answer.
3. **Keep 4 deferred.** If ever built: named and accepted by both at signing, limited to dividing between the two, no power over anything else.
4. **Now, without code:** the contract text should name the law and the forum (5), and the app should let the two sides exchange real contact details if they wish. A wallet address alone cannot be taken to court.
5. **Limits and disclosure stay necessary under every option.** Two people who both refuse can still lock what neither concedes.

| Kind | What |
| --- | --- |
| Verified | today's exits and the lock (`standoffs.ts`, `closure.ts`, run again); the fallback incentives (inherited test) |
| Search extracts only | every legal statement |
| Assumption | that people will concede part; the 14 days |
| Unresolved | FD-LB-45, 46; every question for counsel |
