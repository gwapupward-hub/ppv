# Reconciled founder decision register

One register for FINALITY, FORTRESS and LOCKBOX. It cross-references the original
records and replaces none of them.

## Settlement authorization (one set of decisions, three names)

| FINALITY | FORTRESS (FT-FD03 addendum) | LOCKBOX | Decision: YES | Implemented at `a7eea7e` |
| --- | --- | --- | --- | --- |
| D1 | D1 | LOCK-FD01 | deadline both parties accept at creation | yes, MAEP; buyer-silence outcome still open |
| D2 | D2 | LOCK-FD02 | approval final, blocks later disputes | yes |
| D3 | D3 | LOCK-FD03 | approved milestones payable in a dispute | yes |
| D4 | D4 | LOCK-FD04 | revoked evidence does not block payment | yes |
| D5 | D5 | LOCK-FD05 | milestone approval bound to evidence and submission | yes |

## LOCK-FD06 to LOCK-FD14

Recorded as **approved** by the founder's 2026-12-22 message. Their individual
texts are not in this repository or session, so no number is mapped to a
requirement. The LB-02 commission was used as the authorized scope. Please add
the texts so each can be traced.

## Other registers, unchanged

* FINALITY: FD01 (with conditions), FD13 to FD17 approved; FD18 deferred.
* FORTRESS: FT-FD01 to FT-FD10 as recorded at `e70a732` on
  `fortress/ft-00-governance` (not merged here). FT-FD03's research status is
  superseded by D1 to D5.

## Not approved

Buyer-silence automatic payout or refund; a pause, resolver or other new
authority; acceptance of A1, A2, A3 or A4; merge; deployment; upgrade; mainnet;
custody activation; live transactions; authority changes; archive deletion;
history rewriting.

## Open decisions

| Id | Question | Recommendation |
| --- | --- | --- |
| FD-LB-01 | Outcome when the buyer is silent after timely delivery | opt-in release to the seller after the review period unless disputed |
| FD-LB-02 | Bounded dispute resolution | design a pre-accepted resolver with a fallback; approve separately |
| FD-LB-03 | Ingress-only pause and its authority | approve design work; authority held by the custody multisig, self-expiring |
| FD-LB-04 | 365-day maximum horizon | accept |
| FD-LB-05 | Stop empty delivery claims, empty submissions and early disputes from blocking expiry, e.g. require a proof | yes, as the next hardening step |
| FD-LB-06 | Five custody signers and their environments | name them |
| FD-LB-07 | Ownership of `9D2J…` | confirm or disclaim; never reuse the ID |
| FD-LB-08 | May unfunded v1 agreements stop being fundable? | yes; devnet held 4 on 2026-12-22 |
| FD-LB-09 | Require expiry to pay the buyer's associated token account | yes |
| FD-LB-10 | Provide the LOCK-FD06 to LOCK-FD14 texts | needed for traceability |
| FD-LB-11 | Adopt the SBPF v3 toolchain (Agave 4.5.2, platform-tools v1.58) as the release toolchain, keeping Anchor 0.30.1 | yes; devnet accepts nothing older |
| FD-LB-12 | Move the SkillSpector pin from 2.11.2 to 2.14.0 | yes; the current pin cannot pass its own gate |
| FD-LB-13 | Accept that an Escrow upgrade on devnet cannot be rolled back to the released bytes | yes, and plan to roll forward |
| FD-LB-14 | Publish the two proposed plugin skill updates | yes, after reading them |
