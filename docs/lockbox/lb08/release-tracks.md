# Two release tracks (CR-02)

**Track A can run without Escrow. That is shown, not assumed. Neither track is ready for the public.**

| | Track A: PPV Verification | Track B: PPV Escrow |
| --- | --- | --- |
| Promise | "this existed, these two signed exactly this" | "the money waits here until the rules say otherwise" |
| Holds customer money | never | yes |
| Programs | Core, Commerce | Escrow, and Core |
| If it fails | a wrong or missing record | lost or locked money |
| Gates | [TA-1 to TA-16](#track-a-acceptance-matrix) | [CG-1 to CG-24](custody-activation-gates.md) |

A pass on one track never counts for the other. "Escrow" and "custody" never appear in Track A.

## Can Track A run without Escrow?

Yes, at every layer that was checked:

| Layer | Evidence |
| --- | --- |
| Chain | [`track-a-isolation.ts`](tests/track-a-isolation.ts): on a chain that has **no Escrow program**, proofs are made, checked and revoked, and an agreement is revised, signed by both, executed and proved. 5 of 5, on the A7 programs *and* on the exact bytes devnet runs. Only Core, Commerce and the System Program were called: no token program |
| Source | Core and Commerce name no other PPV program and no token program. Neither has an instruction that moves money. Escrow depends on Core, not the other way round |
| Web code | nothing reachable from the proof, agreement or receipt pages and routes imports an Escrow module, apart from address helpers that arrive with the shared SDK and are not called |
| Switches | `PPV_CORE_ENABLED`, `PPV_COMMERCE_ENABLED` and `PPV_ESCROW_ENABLED` are separate. Any request that needs Escrow is refused in code (`CUSTODY_GATE_CLOSED`) |

Not shown: the deployed website itself, a real wallet, or mainnet.

## What the two still share

| Shared | Risk | Isolation needed |
| --- | --- | --- |
| **Core program** | an upgrade for Track A changes something Escrow trusts; a malicious Core could forge a withdrawal | Core changes only through its own review *and* Track B's regression suite |
| **Signers** | Core and Commerce are under one 2 of 3 multisig without a time lock, and one of its keys also signs for Escrow | separate signers and a lock (FD-LB-60) |
| **Readiness check** | one function reads all three programs together (`readiness.server.ts`, `observeEnvironment`). If reading *Escrow* fails, proofs and agreements stop too | read each layer on its own |
| **SDK, RPC provider, database, login** | one outage or leak hits both | separate keys and limits before Track B has any screen |
| **Words and brand** | a user who trusts a receipt may think money is protected | wording rules below |
| **GwapScore facts** | Escrow events could count toward reputation made for proofs | version the facts per track |

**Wording rules for Track A.** Say what a record shows: *this wallet recorded this exact
content no later than this time*. Never say that the content is true, that the work is good,
that someone was paid, or that a contract is enforceable. The public PPV page describes
Escrow as comparing proof with terms and releasing on a match; the program cannot judge content.
That page needs correcting before anyone is invited (FD-LB-59).

## Track A: what exists

Read at web commit `518d425`; everything is devnet only, enforced in code.

| Capability | State | Gap |
| --- | --- | --- |
| Proof registration | works, for typed or pasted **text** | no files |
| Verification | works, **only for the signed-in wallet's own proofs** | the person who receives a proof cannot check it in the app |
| Digital agreements | create, revise, sign, cancel, execute, with exact versions | the other side must be entered as a wallet address |
| Evidence integrity | hash made in the browser, tied to an executed agreement | only party A can add the agreement proof |
| Direct-payment invoices | **do not exist**: a proof type and an event name, no page, no payment check | build from zero |
| Receipts | public receipt page and API exist | filled by an outside webhook and a daily job; not run here |
| GNS names | shown on receipts | cannot yet be used to choose the other party |
| GwapScore | PPV publishes counts of facts | the scoring side is in another repository, not inspected |
| SDK and API | SDK in this repository; read API for receipts and facts | not published as a package; no customer docs |
| GwapSpot OS | screens and login integrated | |

## Track A acceptance matrix

| Gate | Requires | State 2026-12-24 |
| --- | --- | --- |
| TA-1 | Runs with no Escrow program and calls no token program | **pass** (local chain) |
| TA-2 | Core and Commerce tests pass on the exact release bytes | **pass** for A7 (inherited) and, here, for devnet's bytes |
| TA-3 | Reproducible build | **pass** for A7 (inherited) |
| TA-4 | An Escrow fault cannot stop Track A | **fails**: shared readiness check |
| TA-5 | Anyone who gets a proof or receipt can check it without an account | **fails** for proofs; receipts not run |
| TA-6 | Proofs of files, hashed on the user's device | **not built** |
| TA-7 | The other party can be invited without knowing a wallet address | **not built** |
| TA-8 | Every screen says what a record proves and does not (gate F3) | **not shown** |
| TA-9 | Agreement texts: encrypted, with an end date, removed when an account is deleted; described in the privacy policy | **fails** |
| TA-10 | Terms of use naming the entity, the law, consent to e-signing and limits | **fails**: waits for FD-LB-28, 29 and counsel |
| TA-11 | Outside security review of Core, Commerce and the app's signing path (gate F3) | **not engaged** |
| TA-12 | Upgrade keys separate from Escrow, with a lock; each signer shown able to act | **fails** |
| TA-13 | Monitoring, support, incident drill (gate F3) | **not shown** |
| TA-14 | Usage measured without collecting agreement content | **not in place** |
| TA-15 | At least five of ten invited outside users finish a real case, and three would pay | **not started** |
| TA-16 | Mainnet: programs deployed by the approved process, code block lifted on purpose | **not authorized** |

**3 of 16 pass.** TA-1 to TA-9 and TA-14 are engineering; the rest depend on people outside it.

Why TA-16 matters commercially: devnet is a test network that can be reset. **A proof there has
no lasting value, so Track A cannot honestly be sold until Core and Commerce run on mainnet.**

## Track B acceptance matrix

The 24 gates of the [custody register](custody-activation-gates.md), by area:

| Area | Gates | State |
| --- | --- | --- |
| Program-held USDC | CG-1, 6, 7, 19 | suites pass for A7; findings and limits open |
| Milestones, refunds, deadlines | CG-1, 2, 3 | R1 to R4 open; silence unbounded under `Manual` |
| Disputes | CG-4 | can lock money for good |
| Binding to the signed contract | CG-5, 18 | designed, not built; the web check fails |
| Multisig | CG-11 to 14, 16 | fails |
| Emergency safeguards | CG-15, 20, 21 | pause built, not created; no alerts |
| Outside review, law, release | CG-8 to 10, 17, 22 to 24 | none started |

**3 of 24 pass.**

| Kind | What |
| --- | --- |
| Verified in LB-08 | the isolation table; the capability table, from source; web unit tests 664 of 664 |
| Inherited | TA-2 and TA-3 for A7; CG-6, 7, 21 |
| Assumption | that the deployed site matches the commit read |
| Unresolved | every gate not marked pass |
