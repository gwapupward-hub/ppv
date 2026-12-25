# LB-10: Trust

2026-12-25. Baseline A7 (`53d6e7a`), unchanged. **Sprint: PARTIAL.** Interviews and the hosted test are outstanding.
**PPV is not production-ready on either track. No verdict here allows a release.**

| Question | Verdict | Why |
| --- | --- | --- |
| Confidential artifact preservation | **GO WITH CONTROLS** | every LB-09 file found, unchanged, and now in the private repository; read back, all checksums match. Keep a second copy outside GitHub |
| Private repository readiness | **GO WITH CONTROLS** | created by the founder, private, filled. Branch protection needs a paid plan and was not bought. The founder still has to check who has access |
| Security disclosure readiness | **GO WITH CONTROLS** | assessed and reviewed before anything was published. The branch must not deploy |
| Hosted privacy qualification | **INCONCLUSIVE** | **blocked:** no test login exists, so no preview was made |
| Automated cleanup qualification | **GO FOR NEXT QUALIFICATION** | passes locally with invented records. Switched off, no schedule |
| Encryption recovery qualification | **GO WITH CONTROLS** | rehearsed with test keys only. No real key exists |
| Commercial demand | **INCONCLUSIVE** | 0 of 10 interviews |
| Track A controlled pilot | **NO-GO** | needs the hosted test, a release, terms and the interviews |
| Track B custody | **NO-GO** | 21 of 24 gates open; not touched |

## Deliverables

| | Where |
| --- | --- |
| 1. Decision register | [founder-decision-register.md](founder-decision-register.md) |
| 2. Artifact inventory and checksums | **private**, in the archive |
| 3. Private repository report | **private** |
| 4. A7 baseline | [baseline-verification.md](baseline-verification.md) |
| 5. Disclosure assessment | **private**; outcome [below](#draft-pull-request) |
| 6. Candidate report | **private**; totals [below](#privacy-work-in-numbers) |
| 7. Draft pull request | [below](#draft-pull-request) |
| 8. Cleanup evidence | [below](#cleanup) and [evidence](../evidence/lb10-checks.txt) |
| 9. Hosted preview isolation | **private**: blocked |
| 10. Login and storage tests | storage: [evidence](../evidence/lb10-checks.txt), local only. **Real login: no evidence exists** |
| 11. Retention policy | [retention-policy.md](retention-policy.md) |
| 12. Recovery rehearsal | **private**; summary [below](#recovery) |
| 13. Customer discovery | [customer-discovery-channels.md](customer-discovery-channels.md): **no evidence exists** |
| 14. Commercial assessment | [commercial-assessment.md](commercial-assessment.md) |
| 15. Separate review | **private**; summary [below](#separate-review) |
| 16. Gates | [release-gates.md](release-gates.md) |
| 17. Decisions | [next-sprint-decisions.md](next-sprint-decisions.md) |

## Draft pull request

[gwapspot-web #361](https://github.com/gwapupward-hub/gwapspot-web/pull/361), commit `779c1aa`. **A draft. Not to be merged.** The assessment came first, then the separate review, then the push.
The branch is set not to deploy. Checked after the push and after opening: no preview was built.

## Privacy work in numbers

For commit `779c1aa`, on web `518d425`. It follows `68f2b56`, the candidate reviewed in LB-09, which is kept unchanged.

| Check | Result |
| --- | --- |
| Web tests | 762 of 762, none skipped |
| Protections removed on purpose | **133 of 134 noticed.** The missed one is a second check for a wallet that is deleted from two accounts in the same instant: a gap in the tests |
| Same steps on three storage types | same results |
| Type check, lint, production build | pass; lint has 29 older warnings |
| Real login provider, hosted storage, load, production data | **not tested** |

## Cleanup

**Can the leftover be prevented instead?** Mostly. The LB-09 gap came from a deletion that was reported as failed and completed later. The inbox now stays closed to that account for ten minutes.
A second, narrow gap was found and closed as well.

What prevention does not cover:

| Case | Covered by |
| --- | --- |
| A save is cut off at the wrong moment | the cleanup finds it |
| The deletion completes more than ten minutes late, after the person used the inbox again | **only a monthly report**, by hand |

The cleanup reports by default. It ends a deleted account's access only to texts that account stored itself, never to the other party's copy, and waits if the login provider does not answer.
Its log holds counts, no texts or names. **Schedule, if released:** a week in report mode, then once a day. The remaining risk is rare; more often adds nothing.

**Before anyone uses the commands:** the "keep this text" option works only when erasing ended agreements. In the other two modes it is ignored.

## Recovery

Ten steps with test keys: a lost main key, a lost copy, a damaged copy, a wrong passphrase, key replacement, restoring a backup, a damaged backup, and the loss of everything.
All behaved as expected. **If every copy of a key is lost, the texts are gone for good.** Not shown: that a person can do it from paper on another computer.

## Separate review

A second AI session that wrote none of the code reviewed three versions. **It is not an independent external audit.** Four medium faults were found and fixed, all in cleanup and in the commands
that erase texts. The final version passed with one low fault open, the ignored option above. It also found that the first draft of the recruiting messages would have invited only people who
have the problem. That is corrected.

It could not check the hosted parts, which do not exist, or the private repository, which was created after the review.

## Findings by class

| Class | Finding |
| --- | --- |
| Verified | A7 intact; LB-09 archive complete and stored privately; privacy results above, local; no preview built |
| Inherited | A7 qualification; Track A runs without Escrow; gates not listed as changed |
| Estimated | all commercial figures |
| Inconclusive | demand; behaviour with the real login and hosted storage |
| Blocked | hosted preview, ten interviews: both need the founder |

**A correction to LB-09** is in [release-gates.md](release-gates.md#steps-inside-ta-9).
