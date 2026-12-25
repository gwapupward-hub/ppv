# Retention of agreement texts: specification

Default: **12 months** (FD-LB-73). Conditional: it needs legal review, and nothing is active. **This is an engineering rule, not a statement
that any law is met.** Entity and country are undecided.

## The clock

The period needs a moment to count from. Only the chain can prove one:

| Agreement | Ended? | Clock starts |
| --- | --- | --- |
| Open, still inside its signing period | no | – |
| Never signed by both in time | yes | end of the signing period |
| Cancelled | yes | the cancellation |
| **Signed by both** | **never, as far as the chain can tell** | **none** |

**This is the gap.** The Commerce program records that an agreement was signed. It does not record that the work was done or paid. "Completed" therefore has
no provable moment, and the tool leaves every signed agreement alone. The approved policy, taken literally, currently reaches only agreements that came to nothing.

| Way to close it (FD-LB-80) | For | Against |
| --- | --- | --- |
| **A. Both parties mark it as done in the app** | clear; no program change | a new function; some never will |
| B. Count from the signature | simple | erases texts of long contracts while they still run |
| C. Keep signed texts until a party deletes them | nothing is lost | no end date, which the policy wanted |
| D. Record it on chain | provable | program change, frozen |

**Recommended: C now, A when the product is built.** Ask counsel about long warranty and claim periods before either.

## Cases

| Case | Rule |
| --- | --- |
| Active agreement | kept |
| Shared agreement | one text for two people. Ending it by age erases it for both; one person's deletion ends only that person's access if the other wrote, stored or signed it |
| Deleted account | access ends at once; the clock does not matter. The [cleanup](README.md#cleanup) looks again later |
| Legal hold or dispute | listed by hand and left out. **There is no automatic hold**: whoever runs the command must ask first |
| Agreement the chain does not know | kept and reported |
| Backups | age by their own period, which is **not verified**. Until they expire an erased text still exists there, encrypted if made after the fix |
| Record on chain | hashes, wallets and times stay for ever. They contain no text |
| Records that exist today | **untouched.** A first run needs its own approval |

## How it runs

By hand, not on a schedule. First a report, which prints how many are due. Writing needs the storage name and exactly that number typed again. If the chain or
storage does not answer, nothing is erased.

| Before the first real run | |
| --- | --- |
| Counsel confirms the period and the exceptions | open |
| Privacy policy says it (FD-LB-79) | open |
| People are told before a text is erased | **not built** |
| Backup period known | open |
