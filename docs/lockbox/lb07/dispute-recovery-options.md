# Money that can lock for good: options

**Analysis only. No resolver, timer or fallback is implemented or activated.** An
independent resolver stays deferred until legal review and a separate authorization.

## The problem is two problems

| | Someone is **gone** | Someone **refuses** |
| --- | --- | --- |
| After delivery, `Manual` policy | buyer never answers: locked | buyer may dispute |
| In a dispute | locked | locked |
| After a late rejection | seller never answers: locked | locked |
| What could end it without a judge | **time** | only a rule fixed in advance |

**Either side can create the lock at will.** Shown on A7: a seller can send worthless evidence,
the delivery and a dispute in one transaction, before the buyer can reject. Under the
`Manual` policy it can even dispute before delivering anything, which stops every expiry
([R2](a7-review-report.md)). Allowing disputes only over delivered work, as the release policy
already does, closes the second case but not the first.

LOCK-FD11 asks for *bounded resolution for buyer silence after delivery*. That is the
top-left cell. It is bounded today only when both chose release after review.

Nobody can take the other's money in any of these states. A lock is still leverage: the
side that needs the money less can push the other into a poor division.

## Options

| | Ends a gone party? | Ends a refusal? | Needs a judge? | Main danger | Program change |
| --- | --- | --- | --- | --- | --- |
| 0. Nothing | no | no | no | permanent locks | no |
| 1a. Clients preselect release after review | silence only | no | no | a buyer who misses the review pays for poor work | **no** |
| 1b. The program requires it for every delivery | silence only | no | no | the same, for everyone, with no choice | small |
| **2. Standing offers with an answer period** | **yes** | no | no | an unaware party loses by silence | medium |
| 3. A division agreed in advance, after a long wait | yes | yes | no | pays the dishonest side its share (below) | small |
| 4. Both lose a deposit if a dispute never ends | no | pressure only | no | punishes the honest; legal risk | medium |
| 5. Named resolver | yes | yes | **yes** | a dishonest or absent resolver; licensing | large |
| 6. PPV decides | yes | yes | PPV | makes PPV a custodian or arbitrator | rejected |
| 7. Burn or give away locked money | yes | yes | no | destroys users' money | rejected |

**Option 3 in numbers** (from `tests/invariants/dispute-policy.test.ts`): refunding the buyer
by default gives a dishonest buyer 100%; paying the seller gives a dishonest seller 100%; an
even split gives either 50%. A fixed fallback therefore *pays* for bad disputes, while a
lock pays nobody.

## Option 2, in more detail

1. In a dispute, or after a late rejection, either party records an **offer** on chain: so
   much to the buyer, so much to the seller.
2. The other side has an agreed period, at least 14 days, to do *anything* on chain:
   accept, refuse, or make its own offer. Refusing is one signature and is always enough.
3. If it stays silent, the offer takes effect. Anyone may send the transaction.

| Question | Answer |
| --- | --- |
| Can it be abused? | Someone can offer itself everything and hope. The other needs one refusal. A limit on how often an offer can be repeated is needed, or it becomes harassment |
| Does it judge? | No. It treats silence as acceptance, as release and expiry already do |
| What stays locked? | Two parties who both answer and never agree |
| Extra benefit | The two sides need not sign the same transaction. Today a division needs both signatures on one transaction, which normally must land within about a minute or two |
| Legal question | the same as brief questions 4 and 5: may silence cost someone money, and with what notice? |

## Recommendation

1. **Now, no program change:** clients preselect release after review and warn whoever
   turns it off (1a). Together with UP-1 it covers new users of our own app. Treat FD11 as
   met *by default, not by force*, until counsel answers (FD-LB-28).
2. **Ask counsel** questions 4, 5, 7 and 8 before choosing 1b or 2.
3. **If silence may count, design option 2** (FD-LB-29). It is the only one that ends a
   gone party without a judge and without rewarding a refusal.
4. **Keep 3, 4 and 5 closed.** A resolver answers the refusal case only, brings the most
   risk, and stays deferred.
5. Until then: exposure limits, and the disclosure that a dispute can lock money for good.

| Kind | What |
| --- | --- |
| Verified in LB-07 | the standoff tests (11 of 11) and the late-rejection matrix, on A7's binary |
| Inherited | the fallback table (LB-05) |
| Assumption | that parties who are present usually answer; the 14-day figure |
| Unresolved | FD-LB-28, FD-LB-29, and whether silence is enforceable |
