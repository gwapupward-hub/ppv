/**
 * LB-04A randomized properties. The model below is written from
 * docs/lockbox/maep-specification.md, not from the program.
 *
 * The clock is part of the generated input: a run may wait to the last second
 * of a window, one second past it, or far beyond, before any action.
 *
 *   S1  success or refusal matches the model;
 *   S2  a refused action changes no observed account;
 *   S3  value is conserved and the vault holds exactly what is still owed;
 *   S4  the seller receives only what the buyer approved or conceded, or what
 *       both parties agreed to release and the buyer left unanswered;
 *   S5  the buyer receives only what the seller gave back, or what was never
 *       delivered.
 */
import assert from "node:assert/strict";
import fc from "fast-check";
import { svmChain } from "../harness/litesvm";
import { AMOUNT, DAY, errorCode, harness, MIN_REVIEW, TRANCHE, type Kind, type World } from "../harness/world";

const SEQUENCES = Number(process.env.PPV_CONDITIONAL_SEQUENCES ?? 200);
const SEEDS = (process.env.PPV_INVARIANT_SEED || process.env.PPV_INVARIANT_SEEDS || "20260912").split(",").map(Number);
const DEADLINE = 5 * DAY;

type Party = "buyer" | "seller";
type Wait = "lastSecond" | "justDue" | "step" | "deadline";
type Action =
  | { kind: "deliver" | "approve" | "reject" | "settle" | "expire" | "release"; index: number }
  | { kind: "refund" | "refuseEvidence" | "withdrawEvidence" }
  | { kind: "releaseOther"; index: number }
  | { kind: "deliverBare" | "deliverUsed"; index: number }
  | { kind: "dispute"; actor: Party; index: number }
  | { kind: "concede"; actor: Party }
  | { kind: "wait"; until: Wait };

type Obligation = {
  state: "pending" | "submitted" | "approved" | "paid" | "returned";
  submissions: number;
  deliveredAt: number;
  evidence: number | null;
};
type Evidence = { refusedAt: number | null; withdrawn: boolean; used: boolean };
type Model = {
  type: Kind;
  release: boolean;
  review: number;
  deadline: number;
  /** One for a single payment, one per tranche for a milestone contract. */
  items: Obligation[];
  value: bigint;
  disputedAt: number | null;
  evidence: Evidence[];
  seller: bigint;
  buyer: bigint;
  /** What S4 allows the seller to have received. */
  owedToSeller: bigint;
};

const closed = (m: Model) => m.seller + m.buyer === AMOUNT;
const contract = (m: Model) => m.type === "milestone";
const due = (m: Model, o: Obligation) => o.deliveredAt + m.review;
/** The buyer may still object. Without a release there is no end to it. */
const reviewOpen = (m: Model, o: Obligation, now: number) => !m.release || now <= due(m, o);

/** A dispute opened after a tranche fell due does not hold that tranche. */
const held = (m: Model, since: number) => m.disputedAt !== null && m.disputedAt <= since;

function releasable(m: Model, o: Obligation, evidence: number | null, now: number): boolean {
  if (!m.release || o.state !== "submitted" || now <= due(m, o)) return false;
  if (contract(m) ? held(m, due(m, o)) : m.disputedAt !== null) return false;
  if (evidence === null || evidence !== o.evidence) return false;
  const e = m.evidence[evidence]!;
  return !e.withdrawn && (e.refusedAt === null || e.refusedAt > due(m, o));
}

function allowed(m: Model, a: Action, now: number): boolean {
  if (a.kind === "wait") return true;
  if (closed(m)) return a.kind === "withdrawEvidence" ? m.evidence.some((e) => !e.withdrawn) && !m.evidence.at(-1)!.withdrawn : false;
  const o = "index" in a ? m.items[a.index]! : m.items[0]!;
  const quiet = m.disputedAt === null;
  switch (a.kind) {
    case "deliver":
      // Only a first delivery is held to the deadline.
      return quiet && o.state === "pending" && (o.submissions > 0 || now <= m.deadline);
    case "deliverBare":
    case "deliverUsed":
      return false;
    case "approve":
      return quiet && o.state === "submitted";
    case "reject":
      return contract(m) && quiet && o.state === "submitted" && reviewOpen(m, o, now);
    case "settle":
      return o.state === "approved" && (quiet || contract(m));
    case "expire":
      return o.state === "pending" && o.submissions === 0 && now > m.deadline && (contract(m) ? !held(m, m.deadline) : quiet);
    case "release":
      return releasable(m, o, o.evidence, now);
    case "releaseOther":
      return releasable(m, o, otherEvidence(m, o), now);
    case "refund":
      return quiet;
    case "refuseEvidence": {
      const e = m.evidence.at(-1);
      return e !== undefined && e.refusedAt === null;
    }
    case "withdrawEvidence": {
      const e = m.evidence.at(-1);
      return e !== undefined && !e.withdrawn;
    }
    case "dispute": {
      if (!quiet) return false;
      if (!contract(m)) {
        if (o.state === "approved") return false;
        if (o.state === "submitted") return a.actor === "seller" || reviewOpen(m, o, now);
        // Undelivered: nothing to dispute once a release was agreed.
        return !m.release && now <= m.deadline;
      }
      if (!m.release) return true;
      // Name a tranche that was delivered, and rejected or still under review.
      if (o.state === "submitted") return a.actor === "seller" || reviewOpen(m, o, now);
      return o.state === "pending" && o.submissions > 0;
    }
    case "concede":
      return m.disputedAt !== null;
  }
}

/** Evidence that exists but was not offered for this delivery. */
function otherEvidence(m: Model, o: Obligation): number | null {
  const i = m.evidence.findIndex((_, i) => i !== o.evidence);
  return i === -1 ? null : i;
}

function apply(m: Model, a: Action, now: number): void {
  const rest = () => AMOUNT - m.seller - m.buyer;
  const o = "index" in a ? m.items[a.index]! : m.items[0]!;
  const finish = (state: "paid" | "returned") => m.items.forEach((x) => { if (x.state !== "paid" && x.state !== "returned") x.state = state; });
  switch (a.kind) {
    case "deliver":
      Object.assign(o, { state: "submitted", submissions: o.submissions + 1, deliveredAt: now, evidence: m.evidence.length });
      m.evidence.push({ refusedAt: null, withdrawn: false, used: true });
      break;
    case "approve": o.state = "approved"; m.owedToSeller += m.value; break;
    case "reject": o.state = "pending"; break;
    case "release":
    case "releaseOther": m.owedToSeller += m.value; // falls through
    case "settle": o.state = "paid"; m.seller += m.value; break;
    case "expire": o.state = "returned"; m.buyer += m.value; break;
    case "refund": m.buyer += rest(); finish("returned"); break;
    case "refuseEvidence": m.evidence.at(-1)!.refusedAt = now; break;
    case "withdrawEvidence": m.evidence.at(-1)!.withdrawn = true; break;
    case "dispute": m.disputedAt = now; break;
    case "concede":
      if (a.actor === "buyer") { m.owedToSeller = AMOUNT; m.seller += rest(); finish("paid"); }
      else { m.buyer += rest(); finish("returned"); }
      break;
  }
}

const index = fc.constantFrom(0, 1);
const party = fc.constantFrom<Party>("buyer", "seller");
const on = (weight: number, ...kinds: Array<"deliver" | "approve" | "reject" | "settle" | "expire" | "release" | "releaseOther" | "deliverBare" | "deliverUsed">) => ({
  weight,
  arbitrary: fc.record({ kind: fc.constantFrom(...kinds), index }) as fc.Arbitrary<Action>,
});
const action: fc.Arbitrary<Action> = fc.oneof(
  on(5, "deliver"),
  on(1, "approve"),
  on(1, "reject"),
  on(2, "settle"),
  on(2, "expire"),
  on(5, "release"),
  on(1, "releaseOther"),
  on(1, "deliverBare", "deliverUsed"),
  { weight: 1, arbitrary: fc.constant<Action>({ kind: "refund" }) },
  { weight: 1, arbitrary: fc.constantFrom<Action>({ kind: "refuseEvidence" }, { kind: "withdrawEvidence" }) },
  { weight: 2, arbitrary: fc.record({ kind: fc.constant("dispute" as const), actor: party, index }) },
  { weight: 1, arbitrary: fc.record({ kind: fc.constant("concede" as const), actor: party }) },
  { weight: 5, arbitrary: fc.record({ kind: fc.constant("wait" as const), until: fc.constantFrom<Wait>("lastSecond", "justDue", "step", "deadline") }) },
);

// Openings that reach the review quickly; the random actions attack from there.
const deliver = (i: number): Action => ({ kind: "deliver", index: i });
const wait = (until: Wait): Action => ({ kind: "wait", until });
const release = (i: number): Action => ({ kind: "release", index: i });
const OPENINGS: Action[][] = [
  [],
  [deliver(0)],
  [deliver(0), wait("lastSecond")],
  [deliver(0), wait("justDue")],
  [deliver(0), wait("justDue"), release(0)],
  [deliver(0), { kind: "approve", index: 0 }],
  [deliver(0), { kind: "refuseEvidence" }, wait("justDue"), release(0)],
  [deliver(0), { kind: "withdrawEvidence" }, wait("justDue"), release(0)],
  [deliver(0), wait("step"), deliver(1), wait("justDue"), { kind: "dispute", actor: "buyer", index: 1 }, release(0)],
  [deliver(0), { kind: "reject", index: 0 }, deliver(0), wait("justDue")],
];

const scenario = fc.record({
  type: fc.constantFrom<Kind>("escrow", "bounty", "milestone"),
  release: fc.oneof({ weight: 5, arbitrary: fc.constant(true) }, { weight: 1, arbitrary: fc.constant(false) }),
  extraReview: fc.constantFrom(0, 1, 3600, 30 * DAY),
  opening: fc.constantFrom(...OPENINGS),
  actions: fc.array(action, { minLength: 3, maxLength: 12 }),
});

describe("LB-04A conditional settlement invariants", () => {
  const chain = svmChain();
  const h = harness(chain);
  const coverage = new Map<string, number>();
  const count = (name: string) => coverage.set(name, (coverage.get(name) ?? 0) + 1);
  before(h.setup);

  function waitUntil(m: Model, until: Wait, now: number): number {
    const open = m.items.filter((o) => o.state === "submitted" && due(m, o) >= now).map((o) => due(m, o));
    const next = open.length > 0 ? Math.min(...open) : null;
    if (until === "deadline") return Math.max(now, m.deadline + 1);
    if (until === "step" || next === null) return now + 997;
    return Math.max(now, until === "lastSecond" ? next : next + 1);
  }

  function execute(w: World, m: Model, a: Exclude<Action, { kind: "wait" }>): Promise<unknown> {
    const single = !contract(m);
    const i = "index" in a ? a.index : 0;
    const evidence = m.items[i]!.evidence ?? 0;
    const last = Math.max(0, m.evidence.length - 1);
    switch (a.kind) {
      case "deliver": return single ? w.complete() : w.submitMilestone(i);
      case "deliverBare": return single ? w.complete(null) : w.submitMilestone(i, null);
      // Evidence 0 has carried a delivery whenever it exists at all.
      case "deliverUsed": return single ? w.complete(0) : w.submitMilestone(i, 0);
      case "approve": return single ? w.approve() : w.approveMilestone(i);
      case "reject": return w.rejectMilestone(i);
      case "settle": return single ? w.settle() : w.settleMilestone(i);
      case "expire": return single ? w.expire() : w.expireMilestone(i);
      case "release": return single ? w.release(evidence) : w.releaseMilestone(i, evidence);
      case "releaseOther": {
        const other = otherEvidence(m, m.items[i]!) ?? m.evidence.length;
        return single ? w.release(other) : w.releaseMilestone(i, other);
      }
      case "refund": return w.refund();
      case "refuseEvidence": return w.rejectProof(last);
      case "withdrawEvidence": return w.revoke(last);
      case "dispute": return w.dispute(a.actor, single ? null : i);
      case "concede": return w.concede(a.actor);
    }
  }

  for (const seed of SEEDS) {
    it(`holds S1 … S5 (seed ${seed})`, async () => {
      await fc.assert(
        fc.asyncProperty(scenario, async ({ type, release, extraReview, opening, actions }) => {
          const review = MIN_REVIEW + extraReview;
          const w = await h.open(type, { release, review, deadline: DEADLINE });
          if (type === "bounty") {
            await w.select();
            await w.accept();
          }
          await w.fund();
          const blank = (): Obligation => ({ state: "pending", submissions: 0, deliveredAt: 0, evidence: null });
          const m: Model = {
            type, release, review, deadline: w.deadline,
            items: type === "milestone" ? [blank(), blank()] : [blank()],
            value: type === "milestone" ? TRANCHE : AMOUNT,
            disputedAt: null, evidence: [], seller: 0n, buyer: 0n, owedToSeller: 0n,
          };
          for (const [step, raw] of [...opening, ...actions].entries()) {
            const a: Action = "index" in raw && !contract(m) ? { ...raw, index: 0 } : raw;
            const now = await h.now();
            if (a.kind === "wait") {
              chain.setTime(waitUntil(m, a.until, now));
              continue;
            }
            const expected = allowed(m, a, now);
            const before = await w.observe();
            let error: any = null;
            try {
              await execute(w, m, a);
            } catch (caught) {
              error = caught;
            }
            const where = `step ${step} t=${now} ${JSON.stringify(a)} model=${JSON.stringify(m, (_, v) => (typeof v === "bigint" ? `${v}` : v))}`;
            count("attempted");
            assert.equal(error === null, expected, `S1 ${where}: program ${error ? `refused ${errorCode(error) ?? error}` : "accepted"}`);
            if (!expected) {
              assert.equal(await w.observe(), before, `S2 ${where}`);
              count(`refused:${a.kind}`);
              if (a.kind === "release") count(`refused:release:${errorCode(error)}`);
              if (a.kind === "dispute") count(`refused:dispute:${errorCode(error)}`);
              continue;
            }
            apply(m, a, now);
            count(`ok:${a.kind}${a.kind === "release" ? `:${type}` : ""}`);
            if (a.kind === "release" && m.disputedAt !== null) count("ok:release:despiteLateDispute");
            const b = await w.balances();
            assert.equal(b.vault, AMOUNT - m.seller - m.buyer, `S3 vault ${where}`);
            assert.equal(b.seller, m.seller, `S3 seller ${where}`);
            assert.equal(b.buyer, m.buyer, `S5 buyer ${where}`);
            assert.equal(b.vault + b.buyer + b.seller + b.attacker, AMOUNT, `S3 conservation ${where}`);
            assert.ok(b.seller <= m.owedToSeller, `S4 ${where}`);
          }
        }),
        { seed, numRuns: SEQUENCES, endOnFailure: true },
      );
    });
  }

  after(() => {
    const got = Object.fromEntries([...coverage].sort());
    console.log(`CONDITIONAL_COVERAGE ${JSON.stringify(got)}`);
    const floors = [
      "ok:deliver", "ok:approve", "ok:reject", "ok:settle", "ok:expire", "ok:refund", "ok:dispute", "ok:concede",
      "ok:release:escrow", "ok:release:bounty", "ok:release:milestone", "ok:release:despiteLateDispute",
      "refused:release:ReviewNotEnded", "refused:release:BadState", "refused:release:ReleaseNotAuthorized",
      "refused:release:EvidenceRejected", "refused:release:CoreProofRevoked", "refused:releaseOther",
      "refused:dispute:ReviewEnded", "refused:dispute:NothingDelivered", "refused:deliverBare", "refused:deliverUsed",
    ];
    assert.deepEqual(floors.filter((name) => !got[name]), [], "conditional settlement paths never reached");
  });
});
