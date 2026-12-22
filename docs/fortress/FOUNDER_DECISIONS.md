# Operation FORTRESS — founder decision register
Recorded 2026-12-21 ET. Source: explicit founder message in FORTRESS conversation following FT-00. This record controls the earlier proposed FORTRESS queue, not the separate FINALITY decision IDs.

| ID | Founder decision (verbatim) | Disposition |
|---|---|---|
| FT-FD01 | Authorize isolated FORTRESS engineering beyond FT-00. | Approve |
| FT-FD02 | Prioritize non-custodial proofs and agreements independently of custody. | Approve |
| FT-FD03 | Resolve buyer-only versus either-party settlement authorization. | Research |
| FT-FD04 | Require on-chain agreement binding before integrated real-value escrow. | Approve |
| FT-FD05 | Establish safe abandonment, expiry, dispute and recovery policies. | Approve |
| FT-FD06 | Authorize independent audit and legal-review sourcing. | Approve |
| FT-FD07 | Retain separate authorization for any future devnet Escrow upgrade. | Approve |
| FT-FD08 | Establish mainnet custody governance, supported assets and exposure limits. | Approve |
| FT-FD09 | Authorize planning for founder-only pilot acceptance. | Approve |
| FT-FD10 | Retain explicit founder control over mainnet deployment and custody activation. | Approve |

Founder constraint (verbatim): “Continue only authorized isolated engineering. Preserve existing work. No merges, deployments, fund transfers, signing or production changes.”

## Original binding interpretation (2026-12-21; qualified by the 2026-12-22 addendum below)
Nine approvals and one research-only disposition, not ten approvals. FT-FD03 neither changes settlement authorization nor approves the current policy for real value. Preserve current observed behavior pending explicit later decision; evaluate buyer consent vs seller exit/liveness and gated alternatives, with test cases and independent review. Other approved requirements permit design and isolated engineering after prerequisite reconciliation, not arbitrary policy values: exact supported mint list, numerical exposure ceilings, timeouts, governance member identities, dispute resolver/access policy and migration/compatibility need explicit approval before activation. Audit/legal sourcing is approved, paid engagement/contracts and external outreach beyond authorized scope are not inferred. Pilot planning only; no actual live test/invitation. Explicitly retain separate founder/threshold approval for any devnet upgrade, mainnet deployment, custody enablement, signing and value movement; no agent may bypass gates. Historical CI is not fresh qualification. FT-00 remains PARTIAL pending exact A1 candidate retrieval and live read-only governance/deployment reconciliation. Mainnet NO-GO; custody CLOSED.

## Original authorized continuation (historical)
Recover and validate A1 artifacts first; parallel desk research/design not dependent on the missing candidate may proceed, including FT-FD03 consent research, binding and recovery design, caps/governance design, external review scope/sourcing preparation, pilot checklist. No protocol change while exact candidate provenance unknown. FT-01 gate formal completion blocked by FT-00; isolated tickets conditional on reconciliation. Do not interpret a planning artifact as implementation, completed audit, risk acceptance or release authorization.

## Founder addendum — FINALITY OF-ESC-01 D1–D5, 2026-12-22 ET

Source: founder's explicit message: “This is the response from the last sprint. There are 5 decisions for me to make and my answer is YES to each one!” The five referenced decisions map exactly to the [OF-ESC-01 remediation design](https://github.com/gwapupward-hub/ppv/blob/5fc82e843a983f407f938977395f50f2c4f8d2cd/docs/finality/of-esc-01-remediation-design.md) and [FINALITY report](https://github.com/gwapupward-hub/ppv/blob/5fc82e843a983f407f938977395f50f2c4f8d2cd/docs/finality/operation-finality-report.md), immutable candidate 5fc82e843a983f407f938977395f50f2c4f8d2cd on claude/nifty-wright-g2f24i. No expansion to unrelated decision IDs.

| ID | Approved decision | Scope / acceptance |
|---|---|---|
| FINALITY D1 | YES — add a deadline both parties accept when the agreement is created, addressing buyer silence. | Pre-agreed, immutable, enforceable deadline design; no real-value custody without safe liveness. Specific duration, start trigger, timeout outcome (seller release/reclaim/dispute), contested deadlines, and legacy handling still require specification and approval. Do not infer silence is consent outside agreed terms or choose an arbitrary award. |
| FINALITY D2 | YES — make buyer payment approval final and block later disputes against that approved payment. | Buyer-only explicit approval bound to agreement, exact terms/revision, recipient, remaining amount and any cited evidence; payout may be triggered by either party only after approval or separately specified mutually accepted deadline rule. No self-approval, replay, substitution or unilateral seller payout. Preserve independently specified voluntary concession/refund semantics; no new arbitrary custody power. |
| FINALITY D3 | YES — approved milestones remain payable during a dispute. | OF-ESC-02: preserve previously approved tranche entitlement; no new unapproved tranche paid because of dispute. Define resolution/refund interaction so approved and disputed liabilities cannot be paid twice, swept inadvertently or stranded. |
| FINALITY D4 | YES — revoked evidence does not block an otherwise authorized payment; proceed without citing that revoked evidence. | Preserve RR13-001: invalid/revoked citation must be refused, no proof-backed receipt falsely recorded. Uncited payment still requires valid independent payment authorization; revocation alone must not release funds. |
| FINALITY D5 | YES — bind milestone approval to evidence and submission number. | Exact agreement/tranche, submission version, terms/amount/payee and applicable evidence; reject stale approvals after rejection/resubmission, foreign/revoked/substituted proof and replay. Specify whether evidence optional, ensure version increments and backward compatibility, update IDL and client contracts. |

### Reconciliation and engineering authorization

FT-FD03's historical research-only disposition now has a founder-approved design direction (D1–D5) for isolated engineering: separate seller delivery, buyer approval, and either-party execution of authorized payout, with a pre-agreed deadline/liveness policy. The detailed timeout and recovery contract remains unresolved; no authorization to invent open parameters or change live behavior. D1/D5 extend beyond the existing prototype. FT-FD04 and FT-FD05 remain binding: on-chain Commerce agreement binding before integrated real-value escrow, safe abandonment/expiry/dispute/recovery. FT-FD07/10 remain binding: no upgrade, deployment or real-value activation without separate authorization. Preserve permanent program IDs and existing work; no merges, deployments, fund transfers, signing or production changes.

### Existing sprint evidence (recorded, not re-executed)

Candidate 5fc82e8 is verified as present and the [prototype patch](https://github.com/gwapupward-hub/ppv/blob/5fc82e843a983f407f938977395f50f2c4f8d2cd/docs/finality/patches/ppv-of-esc-01-prototype.patch) remains unapplied at that commit. Reported 17/17 deterministic regressions, three randomized seeds (2,113 actions, all floors), 11/11 guard mutants detected by each suite, clean rerun; original F-06 proof suite three seeds (1,998 actions), 4/4 guard mutations; property mutation 4/4 detected and clean rerun; Commerce C01–C04 pass at both SDK pins. Existing suites against prototype 85 pass, 15 fail as expected under changed policy; these are not an acceptance pass. Custody/lifecycle/proof-lifecycle property suites not run against prototype. Report records no candidate hosted CI. No new execution evidence obtained in this decision-recording turn. Historical A1 proposed inventory remains distinct from A2; OF-ESC-01 P0 and OF-ESC-02 OPEN; RR13-001 source fixed but not deployed; entire RR-13, external audit/legal and mainnet/custody holds remain.

### Next isolated engineering commission (authorized design, gated execution)

1. COMMAND/VERDICT pin 5fc82e8 and preserve A1/patch; independently inspect source and reconcile exact candidate artifacts before applying the patch in a new isolated worktree/branch. No edit to frozen target or FINALITY branch; no merge.
2. JUSTICE/LEDGER/FORGE define D1 deadline semantics and disputed/abandoned funds exits, D2 final approval, D3 approved vs unapproved tranche allocation and resolution ordering, D4 citation revocation and D5 submission-bound approval. Propose concrete bounds, compatibility and state/event/IDL contract for founder review before fixing unapproved policy values. No new admin seizure or silent migration; verify actual account layout including deadline and submission fields (prototype's size-neutral claim does not establish D1/D5 size neutrality).
3. FORGE/CIPHER apply reviewed minimal changes after prerequisite gates, preserve RR13-001, exact proof/terms binding and terminality; CHAOS updates the existing independent models and 15 affected expectations explicitly, not by removing coverage. Test D1 boundary/race/abandonment/dispute, D2 duplicate/replay/forged and stale approvals, D3 partial payout/dispute/concession/refund/accounting, D4 proof invalidation and uncited exit, D5 reject/resubmit/stale authorization. Run all deterministic, lifecycle, custody, proof-lifecycle, property and mutation tests; only semantic invariant failure counts as a detected mutant. Require clean restored rerun and all coverage floors; no overlap of validators/worktrees.
4. NEXUS updates isolated SDK/IDL/events/indexer/receipt decoder and proposed GWAP OS adapter; no web push/preview or live pilot. Retain separate noncustodial path; no client-only protection substituted for on-chain constraints.
5. SENTINEL/AEGIS/VERDICT prepare reproducible hashes, full local/CI qualification as authorized, A2 change-control inventory and independently reviewed candidate, written compatibility and incident/recovery plan. Do not re-freeze or upgrade; outside independent external review and legal clearance required. Report PASS/PARTIAL/BLOCKED per gate with actual logs.

### Not approved by this message

The separate report rows A1 acceptance/re-freeze, invoice/storage policy, web patch push, archive deletion, RustSec access permission, external audit engagement/spend, live transactions, devnet upgrade or mainnet activation were not included in the five approvals. Existing approved on-chain binding policy remains controlling; do not infer other FINALITY decisions. Ownership of the separately referenced devnet program 9D2JUUB2vUTtfxSZNGzrUXk1AFmvvqSbxZiXWLBYaBHB and its single-key authority remains UNCONFIRMED; request founder confirmation/independent read-only verification separately, no key access, authority changes or signing.

PF-05 NOT READY; FT-00/FT-01 qualification remains PARTIAL; mainnet NO-GO; custody CLOSED. Policy approval is not a verified fix or release authorization.
