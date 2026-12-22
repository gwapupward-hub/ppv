/**
 * OF-ESC-01 randomized extension. The model is written from the design note,
 * not from the program.
 *
 *   A1  success or refusal matches the model;
 *   A2  a refused action changes no observed account;
 *   A3  value is conserved and the vault holds exactly what was not paid out;
 *   A4  the seller is paid only after a buyer signature authorized that money:
 *       a settlement approval, a tranche approval or a concession.
 *
 * Deadlines are far away here; expiry is attacked in maep.invariant.ts.
 */
import assert from "node:assert/strict";
import fc from "fast-check";
import { AMOUNT, errorCode, harness, TRANCHE, type Actor, type Kind } from "../harness/world";

const SEQUENCES = Number(process.env.PPV_AUTH_SEQUENCES ?? 60);
const SEEDS = (process.env.PPV_INVARIANT_SEEDS || "20260912").split(",").map(Number);

type Wrong = "none" | "amount" | "recipient" | "terms";
type Action =
  | { kind: "fund" | "complete" | "refund" }
  | { kind: "approve"; actor: Actor; wrong: Wrong; cite: number | null }
  | { kind: "settle"; actor: Actor; cite: number | null }
  | { kind: "dispute"; actor: Actor }
  | { kind: "concede"; actor: "buyer" | "seller" }
  | { kind: "mSubmit" | "mApprove"; index: number }
  | { kind: "mSettle"; actor: Actor; index: number };

type Model = {
  type: Kind;
  state: "open" | "funded" | "completed" | "approved" | "disputed" | "settled" | "refunded";
  approved: null | { cite: number | null };
  tranches: ("pending" | "submitted" | "approved" | "settled")[];
  paid: bigint;
  buyerAuthorized: bigint;
};

/** Proof 0 is approved by the buyer; proof 1 is submitted only. */
function refusal(m: Model, a: Action): string | null {
  const party = (x: Actor) => x !== "attacker";
  switch (a.kind) {
    case "fund":
      return m.state === "open" ? null : "state";
    case "complete":
      return m.type !== "milestone" && m.state === "funded" ? null : "state";
    case "refund":
      return ["funded", "completed", "approved"].includes(m.state) ? null : "state";
    case "approve":
      if (a.actor !== "buyer") return "NotTheBuyer";
      if (m.state === "approved") return "SettlementAlreadyApproved";
      if (m.state !== "completed") return "state";
      if (a.wrong !== "none") return "ApprovalMismatch";
      return a.cite === 1 ? "ProofNotApproved" : null;
    case "settle":
      if (!party(a.actor)) return "state";
      if (m.state === "completed") return "SettlementNotApproved";
      if (m.state !== "approved") return "state";
      if (a.cite === 1) return "ProofNotApproved";
      return a.cite !== null && a.cite !== m.approved!.cite ? "ApprovedEvidenceMismatch" : null;
    case "dispute":
      if (party(a.actor) && m.state === "approved") return "ApprovalIsFinal";
      return party(a.actor) && (m.state === "funded" || m.state === "completed") ? null : "state";
    case "concede":
      return m.state === "disputed" ? null : "state";
    case "mSubmit":
    case "mApprove": {
      if (m.type !== "milestone" || m.state !== "funded") return "state";
      return m.tranches[a.index] === (a.kind === "mSubmit" ? "pending" : "submitted") ? null : "state";
    }
    case "mSettle":
      if (m.type !== "milestone" || (m.state !== "funded" && m.state !== "disputed")) return "state";
      return party(a.actor) && m.tranches[a.index] === "approved" ? null : "state";
  }
}

function apply(m: Model, a: Action): void {
  const remaining = AMOUNT - m.paid;
  switch (a.kind) {
    case "fund": m.state = "funded"; break;
    case "complete": m.state = "completed"; break;
    case "refund": m.state = "refunded"; break;
    case "approve": m.approved = { cite: a.cite }; m.state = "approved"; m.buyerAuthorized += remaining; break;
    case "settle": m.paid = AMOUNT; m.state = "settled"; break;
    case "dispute": m.state = "disputed"; break;
    case "concede":
      if (a.actor === "buyer") {
        // Tranches already approved were counted then; the concession covers the rest.
        m.buyerAuthorized = AMOUNT;
        m.paid = AMOUNT;
        m.state = "settled";
      } else m.state = "refunded";
      break;
    case "mSubmit": m.tranches[a.index] = "submitted"; break;
    case "mApprove": m.tranches[a.index] = "approved"; m.buyerAuthorized += TRANCHE; break;
    case "mSettle":
      m.tranches[a.index] = "settled";
      m.paid += TRANCHE;
      if (m.tranches.every((t) => t === "settled")) m.state = "settled";
      break;
  }
}

const actor = fc.oneof(
  { weight: 5, arbitrary: fc.constant<Actor>("buyer") },
  { weight: 5, arbitrary: fc.constant<Actor>("seller") },
  { weight: 1, arbitrary: fc.constant<Actor>("attacker") },
);
const cite = fc.oneof(
  { weight: 4, arbitrary: fc.constant<number | null>(null) },
  { weight: 3, arbitrary: fc.constant<number | null>(0) },
  { weight: 1, arbitrary: fc.constant<number | null>(1) },
);
const wrong = fc.oneof(
  { weight: 4, arbitrary: fc.constant<Wrong>("none") },
  { weight: 3, arbitrary: fc.constantFrom<Wrong>("amount", "recipient", "terms") },
);
const index = fc.constantFrom(0, 1);
const approval = fc.record({ kind: fc.constant("approve" as const), actor, wrong, cite });
// A well-formed approval resting on evidence nobody approved: too rare by chance.
const unapprovedEvidence = fc.constant<Extract<Action, { kind: "approve" }>>({ kind: "approve", actor: "buyer", wrong: "none", cite: 1 });
const settlement = fc.record({ kind: fc.constant("settle" as const), actor, cite });
// Well-formed versions, so that the paying paths are reached on every seed.
const validApproval = fc.record({
  kind: fc.constant("approve" as const),
  actor: fc.constant<Actor>("buyer"),
  wrong: fc.constant<Wrong>("none"),
  cite: fc.constantFrom<number | null>(null, 0),
});
const plainSettlement = fc.record({
  kind: fc.constant("settle" as const),
  actor: fc.constantFrom<Actor>("buyer", "seller"),
  cite: fc.constant<number | null>(null),
});
const tranche = fc.record({ kind: fc.constant("mSettle" as const), actor, index });
const action: fc.Arbitrary<Action> = fc.oneof(
  { weight: 1, arbitrary: fc.record({ kind: fc.constantFrom("fund" as const, "complete" as const, "refund" as const) }) },
  { weight: 4, arbitrary: approval },
  { weight: 4, arbitrary: settlement },
  { weight: 2, arbitrary: fc.record({ kind: fc.constant("dispute" as const), actor }) },
  { weight: 1, arbitrary: fc.record({ kind: fc.constant("concede" as const), actor: fc.constantFrom("buyer" as const, "seller" as const) }) },
  { weight: 2, arbitrary: fc.record({ kind: fc.constantFrom("mSubmit" as const, "mApprove" as const), index }) },
  { weight: 3, arbitrary: tranche },
);
// What is tried between an approval and its payout: a second approval or a dispute.
const followUp: fc.Arbitrary<Action> = fc.oneof(
  { weight: 2, arbitrary: validApproval },
  { weight: 1, arbitrary: approval },
  { weight: 1, arbitrary: fc.record({ kind: fc.constant("dispute" as const), actor }) },
);
// Refusals each guard exists for, offered at the point where only that guard applies.
const approvalWith = (wrong: fc.Arbitrary<Wrong>, who: Actor = "buyer") =>
  fc.record({ kind: fc.constant("approve" as const), actor: fc.constant(who), wrong, cite: fc.constant<number | null>(null) });
const probes = fc.record({
  early: fc.option(approvalWith(fc.constant<Wrong>("none")), { nil: null, freq: 2 }),
  stranger: fc.option(approvalWith(fc.constant<Wrong>("none"), "seller"), { nil: null, freq: 2 }),
  wrong: fc.option(approvalWith(fc.constantFrom<Wrong>("amount", "recipient", "terms")), { nil: null, freq: 4 }),
  unapproved: fc.option(unapprovedEvidence, { nil: null, freq: 2 }),
});
// Tried after an approval and before its payout: evidence other than what the
// buyer approved, evidence nobody approved, and a late change of mind.
const settling = (cite: number): fc.Arbitrary<Action> =>
  fc.constantFrom<Actor>("buyer", "seller").map((who) => ({ kind: "settle", actor: who, cite }));
const lateProbes = fc.tuple(
  fc.option(settling(1), { nil: null, freq: 2 }),
  fc.option(settling(0), { nil: null, freq: 2 }),
  fc.option(
    fc.oneof(
      fc.constantFrom<Actor>("buyer", "seller").map((who): Action => ({ kind: "dispute", actor: who })),
      fc.constant<Action>({ kind: "refund" }),
    ),
    { nil: null, freq: 2 },
  ),
);
const scenario = fc.record({
  probes,
  lateProbes,
  followUp,
  type: fc.constantFrom<Kind>("escrow", "bounty", "milestone"),
  depth: fc.oneof({ weight: 2, arbitrary: fc.integer({ min: 1, max: 4 }) }, { weight: 1, arbitrary: fc.constant(4) }),
  strikes: fc.tuple(
    fc.oneof({ weight: 3, arbitrary: validApproval }, { weight: 2, arbitrary: approval }, { weight: 1, arbitrary: unapprovedEvidence }),
    fc.oneof({ weight: 2, arbitrary: plainSettlement }, { weight: 1, arbitrary: settlement }),
    tranche,
  ),
  tail: fc.array(action, { minLength: 2, maxLength: 12 }),
});

describe("OF-ESC-01 authorization invariants", () => {
  const h = harness();
  const coverage = new Map<string, number>();
  const count = (name: string) => coverage.set(name, (coverage.get(name) ?? 0) + 1);
  before(h.setup);

  for (const seed of SEEDS) {
    it(`holds A1 … A4 (seed ${seed})`, async () => {
      await fc.assert(
        fc.asyncProperty(scenario, async ({ type, depth, strikes, probes, lateProbes, followUp, tail }) => {
          const w = await h.open(type);
          await w.fund();
          if (type === "bounty") {
            await w.select();
            await w.accept();
          }
          await w.submitProof(0);
          await w.approveProof(0);
          await w.submitProof(1);
          const m: Model = { type, state: "funded", approved: null, tranches: ["pending", "pending"], paid: 0n, buyerAuthorized: 0n };
          const [approve, settle, pay] = strikes;
          const delivery = [probes.early, { kind: "complete" }, probes.stranger, probes.wrong, probes.unapproved]
            .filter((x): x is Action => x !== null);
          const prefix: Action[] = type === "milestone"
            ? ([{ kind: "mSubmit", index: pay.index }, { kind: "mApprove", index: pay.index }, { kind: "dispute", actor: "buyer" }] as Action[]).slice(0, depth).concat(pay)
            : delivery.concat(([approve, followUp, settle] as Action[]).slice(0, depth - 1), lateProbes.filter((x): x is Action => x !== null), settle);

          for (const [step, a] of [...prefix, ...tail].entries()) {
            const expected = refusal(m, a);
            const before = await w.observe();
            let error: any = null;
            try {
              if (a.kind === "approve") {
                await w.approve(a.actor, {
                  cite: a.cite,
                  amount: a.wrong === "amount" ? AMOUNT - 1n : AMOUNT,
                  recipient: a.wrong === "recipient" ? h.wallets.attacker.publicKey : h.wallets.seller.publicKey,
                  terms: Array(32).fill(a.wrong === "terms" ? 8 : 7),
                });
              } else if (a.kind === "settle") await w.settle(a.actor, a.cite);
              else if (a.kind === "dispute") await w.dispute(a.actor);
              else if (a.kind === "concede") await w.concede(a.actor);
              else if (a.kind === "mSubmit") await w.submitMilestone(a.index);
              else if (a.kind === "mApprove") await w.approveMilestone(a.index);
              else if (a.kind === "mSettle") await w.settleMilestone(a.index, a.actor);
              else await w[a.kind]();
            } catch (caught) {
              error = caught;
            }
            const where = `step ${step} ${JSON.stringify(a)} ${type} model=${expected}`;
            count("attempted");
            assert.equal(error === null, expected === null, `${where}: program ${error ? `refused ${errorCode(error) ?? error}` : "accepted"}`);
            if (expected !== null) {
              assert.equal(await w.observe(), before, `${where}: A2`);
              if (expected !== "state") count(`refused:${a.kind}:${expected}`);
              continue;
            }
            apply(m, a);
            count(`ok:${a.kind}${type === "bounty" && a.kind === "settle" ? ":bounty" : ""}`);
            const { vault, seller: paidToSeller, buyer: returnedToBuyer } = await w.balances();
            const held = m.state === "refunded" ? 0n : AMOUNT - m.paid;
            assert.equal(vault, held, `${where}: A3 vault`);
            assert.equal(paidToSeller, m.paid, `${where}: A3 seller`);
            assert.equal(paidToSeller + returnedToBuyer + vault, AMOUNT, `${where}: A3 conservation`);
            assert.ok(paidToSeller <= m.buyerAuthorized, `${where}: A4`);
          }
        }),
        { seed, numRuns: SEQUENCES, endOnFailure: true },
      );
    });
  }

  after(() => {
    const got = Object.fromEntries([...coverage].sort());
    console.log(`AUTH_COVERAGE ${JSON.stringify(got)}`);
    const floors = [
      "ok:approve", "ok:settle", "ok:settle:bounty", "ok:mSettle", "ok:dispute", "ok:concede", "ok:refund",
      "refused:approve:NotTheBuyer", "refused:approve:ApprovalMismatch", "refused:approve:ProofNotApproved",
      "refused:approve:SettlementAlreadyApproved", "refused:settle:SettlementNotApproved",
      "refused:settle:ApprovedEvidenceMismatch", "refused:settle:ProofNotApproved",
      "refused:dispute:ApprovalIsFinal",
    ];
    assert.deepEqual(floors.filter((name) => !got[name]), [], "authorization paths never reached");
  });
});
