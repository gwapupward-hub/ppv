# PPV Protocol Events

An application must be able to reconstruct PPV history from chain data alone.
Events are the interface that makes that possible, so they are versioned,
normalized, and tested like any other protocol surface.

## Delivery

Every PPV program emits through Anchor's event CPI (`emit_cpi!`). The event is
an inner instruction targeting the emitting program, with data laid out as:

```text
[8 bytes event-ix tag][8 bytes event discriminator][borsh fields]
```

An event CPI survives log truncation, which a plain `emit!` does not, and it
carries the emitting program id in the inner instruction itself.

## Event identity is (program id, discriminator)

Anchor derives an event discriminator from the event *name* alone, with no
program id in the input. Two programs that pick the same name therefore produce
byte-identical prefixes over incompatible bodies, and a decoder keying on the
prefix does not merely misattribute the event — it mis-deserializes it.

`ppv_escrow` used to emit `AgreementCreated` and `AgreementCancelled`, as
`ppv_commerce` does. It now emits `AgreementOpened` and `AgreementAbandoned`:
`ppv_commerce` carries a permanent identity and is frozen for its first
deployment, so the escrow kernel — which is not deployed anywhere — is the side
that moved. `scripts/test/discriminators.test.mjs` fails if any two programs
pick the same event or account name again.

That is defence in depth. An indexer must still select its decoder by the
program the inner instruction targeted, because identity remains the pair
(program id, discriminator) and only the program id is authoritative. The SDK
exposes exactly that:

```ts
import { decodeEventForProgram } from "@gwap/ppv-sdk";

const decoded = decodeEventForProgram("ppv_escrow", innerInstructionData);
```

Decoding escrow bytes as a commerce event throws rather than returning a
plausible-looking event, and both facts are pinned by tests on the Rust and
TypeScript sides.

## ppv_escrow events

All four carry the agreement address, both parties, and the exact state
transition committed.

| Event | Emitted by | Transition |
| --- | --- | --- |
| `AgreementOpened` | `initialize_agreement` | → `Open` |
| `AgreementFunded` | `fund` | `Open` → `Funded` |
| `WorkCompleted` | `mark_completed` | `Funded` → `Completed` |
| `SettlementExecuted` | `settle` | `Completed` → `Settled` |
| `ProofSubmitted` | `submit_proof` | none — reports the state it saw |
| `ProofApproved` | `approve_proof` | none — reports the state it saw |
| `ProofRejected` | `reject_proof` | none — reports the state it saw |
| `AgreementAbandoned` | `cancel` | `Open` → `Cancelled` |
| `DisputeOpened` | `open_dispute` | `Funded`/`Completed` → `Disputed` |
| `DisputeResolved` | `resolve_dispute` | none — the custody event beside it carries the transition |
| `RefundExecuted` | `refund`, `resolve_dispute` | → `Refunded` |
| `MilestoneCreated` | `create_milestone` | none — reports the agreement state it saw |
| `MilestoneSubmitted` | `submit_milestone` | the tranche's, not the agreement's |
| `MilestoneApproved` | `approve_milestone` | the tranche's |
| `MilestoneRejected` | `reject_milestone` | the tranche's, back to `Pending` |
| `MilestoneSettled` | `settle_milestone` | the tranche's; the payment is a `SettlementExecuted` beside it |
| `CounterpartyAssigned` | `select_counterparty` | none — a bounty naming its payee |

Added by the LB-01 to LB-05 candidate. **Not emitted by the program on devnet today.**

| Event | Emitted by | State |
| --- | --- | --- |
| `SettlementApproved` | `approve_settlement` | → `Approved` |
| `MilestoneApprovalBound` | `approve_milestone` | none — what the approval was bound to |
| `TermsProposed`, `TermsAccepted`, `ExtensionProposed` | the terms instructions | none |
| `DeliveryRecorded` | `mark_completed`, `submit_milestone` | none — the evidence, submission and review deadline |
| `ObligationExpired` | `expire_agreement`, `expire_milestone` | the refund is a `RefundExecuted` beside it |
| `DisputeSplit` | `split_dispute` | `Disputed` → `Settled`; a `RefundExecuted` and a `SettlementExecuted` beside it |
| `PauseAuthoritySet`, `IngressPaused` | `create_pause`, `set_pause_authority`; `pause_ingress` | none — about the program; they name no agreement |
| `ObligationReleased` | `release_agreement`, `release_milestone` | the payment is a `SettlementExecuted` beside it |

In a split only the `SettlementExecuted` carries the transition. The `RefundExecuted`
has equal states: the buyer's share came back, the agreement was not refunded.
`ObligationExpired.deliveries` is 0 when nothing was delivered, otherwise the
rejected delivery that went unanswered.

One transaction can carry several: a delivery sent with its evidence emits
`ProofSubmitted`, `DeliveryRecorded`, then `WorkCompleted`.

```rust
#[event]
pub struct SettlementExecuted {
    pub agreement: Pubkey,
    pub buyer: Pubkey,
    pub seller: Pubkey,
    pub amount: u64,
    pub mint: Pubkey,
    pub destination: Pubkey,
    pub proof: Option<Pubkey>,
    pub previous_state: AgreementState,
    pub new_state: AgreementState,
    pub timestamp: i64,
}
```

`proof` names the approved evidence a settlement cited, or is `None` when it
cited none. The field was present from the first release, before anything could
populate it, so adding proofs moved no byte for existing consumers.

`ProofApproved` and `ProofRejected` carry identical fields and differ only in
their discriminator, so a consumer never reconciles two layouts for one kind of
fact, and never has to guess which decision it is reading.

### Proof events span two programs

`submit_proof` mints the commitment in `ppv_core`, so one submission emits two
events in one transaction: `ppv_core::ProofCreated` and
`ppv_escrow::ProofSubmitted`. Both name the same `ppv_core` record —
`ProofCreated.proof` and `ProofSubmitted.core_proof` — and that address is the
join. Decode each by its emitting program id, as ever.

`ProofSubmitted` repeats `content_hash` and `metadata_hash` because the
instruction received them as arguments; an event is a projection, and repeating
a value minted atomically alongside it saves an indexer a cross-program read.
The decision events carry no hash: a decision is about a proof, and the hash is
an attribute of the proof, reachable through `core_proof`. The escrow `Proof`
account stores no hash at all — that is where a second copy would have been a
second source of truth.

## Reading events back

Decoding bytes is not the same as accepting history. An indexer must also
establish that the bytes came from a committed transaction, from an inner
instruction rather than a submitted one, and with the program's event authority
present. Those three rules, and the versioned-transaction account ordering that
trips up a naive reader, are in [indexing.md](indexing.md).

### One transition, one event

`resolve_dispute` emits two events: `DisputeResolved`, and the
`SettlementExecuted` or `RefundExecuted` that describes the money. Only the
custody event reports the state transition. If both claimed to leave
`Disputed`, a consumer rebuilding history would see two transitions out of one
state — a fork the program cannot produce — so `DisputeResolved` names the
resulting state instead and carries the reason and the concession.

The same principle keeps the custody events shared across paths: a settlement
reached through a dispute, or paid as one tranche of a milestone contract, emits
the same `SettlementExecuted` as an ordinary one. A consumer counting payments
has one event type to count however the payment came about.

That is also why a `SettlementExecuted` can report equal previous and new
agreement states. A milestone tranche moves money without ending the agreement,
and equal states is precisely how an event says so — which is why a receipt's
"is this a lifecycle step" follows from the states the event reports rather than
from its name.

## Design rules

1. **Facts, never judgements.** `SettlementExecuted`, not `SellerWasReliable`.
   PPV records what happened; GwapScore decides what it means. An event never
   contains a score, a rating, or a label like `good_user`.
2. **Self-contained.** Every event names both parties and the mint, so a
   stateless consumer can attribute it without reading the account. Webhook
   delivery is at-least-once and unordered; a consumer that must fetch state to
   understand an event is a consumer that breaks under replay.
3. **Both sides of the transition.** `previous_state` and `new_state` let a
   consumer verify that the history it holds chains, rather than trusting the
   order in which events arrived.
4. **No UI vocabulary.** Field names are protocol terms. A rename to match a
   screen is a breaking change to every integrator.
5. **Emitted last.** The event is the final statement of an instruction, after
   the CPI and after the state write. An event therefore cannot describe a
   transfer that did not happen — a failed transaction commits nothing.

## Adding an event

Appending a field to an existing event breaks every decoder; adding a new event
does not. New facts get new events. When a field genuinely must be added, it
gets a new event name and the old one keeps its layout until consumers migrate.

## Later phases

There are deliberately no `InvoiceCreated` or `InvoicePaid` events: an invoice
is a document carried by an ordinary escrow, and its creation and payment are
already `AgreementOpened` and `SettlementExecuted`. Nor is there a
`MilestoneFunded`: the budget is escrowed once for the
whole contract, so no tranche is ever funded on its own. Each is added to the
SDK decoder and the reputation contracts in the same change as the instruction,
never ahead of it.
