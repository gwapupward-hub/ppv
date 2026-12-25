# Decisions for the founder

Nothing here is approved. Earlier open questions stay open in the [register](founder-decision-register.md).

## Decide first

| Id | Question | Recommendation | If nothing is decided |
| --- | --- | --- | --- |
| **FD-LB-68** | Who holds the ten interviews, and through which channel? | you or a named person, ten calls of 25 minutes; written answers as a fallback | demand stays unknown |
| **FD-LB-67** | Where do restricted reports live? | one private repository, `ppv-security` | they exist only as files you saved |
| **FD-LB-76** | Release the privacy fix? Needs: a key in the production settings, a pull request, a preview, and the migration steps in the private report | yes, as its own step with you present | production keeps the old behaviour |

## Needed for the privacy release

| Id | Question | Recommendation |
| --- | --- | --- |
| FD-LB-73 | How long are texts kept if nobody deletes them? | 12 months after a text was last stored, until counsel answers. **That can be before an agreement ends**; the setting cannot count from its end |
| FD-LB-74 | May the other party keep its copy when one side deletes its account? | yes, if it wrote, stored or signed that version |
| FD-LB-75 | Who holds the key and its second copy? | you, plus one offline copy. **If all copies are lost, the texts are gone** |
| FD-LB-77 | Update the privacy policy at release? | yes; counsel reads it when there is one |

## Product and price: after the interviews

| Id | Question | Recommendation |
| --- | --- | --- |
| FD-LB-69 | Build the public check of texts and files (parts A and B)? | only if the thresholds are met |
| FD-LB-70 | May one party share an agreement without the other's consent? | yes, with a notice in the terms; ask counsel |
| FD-LB-64 | Pricing | ask interviewees about 15 dollars for ten and 9 a month; decide nothing yet |
| FD-LB-63 | First customers | let the interviews decide |

## Exposure

| Id | Question | Recommendation |
| --- | --- | --- |
| FD-LB-71 | Repository visibility | in the private assessment |
| FD-LB-72 | Repository settings | in the private assessment |

## Order

1. FD-LB-67 and 72: minutes.
2. Interviews, and the privacy release, side by side. They do not depend on each other.
3. Read the interview result. Then decide on the first product, or stop.
4. Escrow (A8, binding, counsel, audit, signers) stays parked unless a real customer asks for it.
