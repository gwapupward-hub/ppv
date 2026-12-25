/**
 * LB-02 randomized expiry and economic-adversary properties. The model is
 * written from the MAEP specification, not from the program.
 *
 * Time cannot be warped on a local validator, so each seed generates a batch of
 * agreements with near deadlines, acts inside every window, waits once, and
 * acts again after all of them have passed.
 *
 *   E1  success or refusal matches the model;
 *   E2  a refused action changes no observed account;
 *   E3  value is conserved and the vault holds exactly what is still owed;
 *   E4  expiry returns only what was never delivered, disputed or approved,
 *       and returns it once;
 *   E5  the seller receives only what the buyer approved or conceded.
 */
import assert from "node:assert/strict";
import fc from "fast-check";
import { AMOUNT, errorCode, harness, REDELIVERY, TRANCHE, type Kind, type World } from "../harness/world";

const SEQUENCES = Number(process.env.PPV_MAEP_SEQUENCES ?? 80);
const SEEDS = (process.env.PPV_INVARIANT_SEED || process.env.PPV_INVARIANT_SEEDS || "20260912")
  .split(",")
  .map(Number);
const WINDOW = 45;
const PARALLEL = 8;

type Action =
  | { kind: "select" | "accept" | "complete" | "approve" | "settle" | "refund" | "expire" }
  | { kind: "dispute" | "concede"; actor: "buyer" | "seller" }
  | { kind: "mSubmit" | "mApprove" | "mReject" | "mSettle" | "mExpire"; index: number };

type Tranche = { state: "pending" | "submitted" | "approved" | "settled" | "expired"; submissions: number };
type Model = {
  type: Kind;
  state: "funded" | "completed" | "approved" | "disputed" | "settled" | "refunded";
  assigned: boolean;
  accepted: boolean;
  tranches: Tranche[];
  seller: bigint;
  buyer: bigint;
  authorized: bigint;
  disputedLate?: boolean;
};

function allowed(m: Model, a: Action, late: boolean): boolean {
  const live = m.state === "funded";
  const tranche = "index" in a ? m.tranches[a.index]! : null;
  const contract = m.type === "milestone";
  switch (a.kind) {
    case "select":
      return m.type === "bounty" && !m.assigned && live && !late;
    case "accept":
      return m.assigned && !m.accepted && live && !late;
    case "complete":
      return !contract && m.assigned && m.accepted && live && !late;
    case "approve":
      return m.state === "completed";
    case "settle":
      return m.state === "approved";
    case "refund":
      return m.assigned && ["funded", "completed", "approved"].includes(m.state);
    case "expire":
      return !contract && live && late;
    case "dispute":
      // An undelivered single payment can no longer be disputed once it is late.
      return m.assigned && m.accepted && (m.state === "completed" || (live && (contract || !late)));
    case "concede":
      return m.state === "disputed";
    case "mSubmit":
      // Only the first submission is held to the deadline; later ones to the count.
      return (
        contract &&
        live &&
        tranche!.state === "pending" &&
        (tranche!.submissions === 0 ? !late : tranche!.submissions <= REDELIVERY.count)
      );
    case "mApprove":
    case "mReject":
      return contract && live && tranche!.state === "submitted";
    case "mSettle":
      return contract && (live || m.state === "disputed") && tranche!.state === "approved";
    case "mExpire":
      return (
        contract &&
        (live || (m.state === "disputed" && m.disputedLate === true)) &&
        late &&
        tranche!.state === "pending" &&
        // A rejected one has days left to be delivered again; see conditional.invariant.
        tranche!.submissions === 0
      );
  }
}

function apply(m: Model, a: Action, late: boolean): void {
  const remaining = () => AMOUNT - m.seller - m.buyer;
  const tranche = "index" in a ? m.tranches[a.index]! : null;
  const close = () => {
    if (remaining() === 0n) m.state = m.seller > 0n ? "settled" : "refunded";
  };
  switch (a.kind) {
    case "select": m.assigned = true; break;
    case "accept": m.accepted = true; break;
    case "complete": m.state = "completed"; break;
    case "approve": m.state = "approved"; m.authorized += remaining(); break;
    case "settle": m.seller += remaining(); m.state = "settled"; break;
    case "refund":
    case "expire": m.buyer += remaining(); m.state = "refunded"; break;
    case "dispute":
      m.state = "disputed";
      m.disputedLate = late;
      break;
    case "concede":
      if (a.actor === "buyer") {
        m.authorized = AMOUNT;
        m.seller += remaining();
        m.state = "settled";
      } else {
        m.buyer += remaining();
        m.state = "refunded";
      }
      break;
    case "mSubmit": tranche!.state = "submitted"; tranche!.submissions += 1; break;
    case "mApprove": tranche!.state = "approved"; m.authorized += TRANCHE; break;
    case "mReject": tranche!.state = "pending"; break;
    case "mSettle": tranche!.state = "settled"; m.seller += TRANCHE; close(); break;
    case "mExpire": tranche!.state = "expired"; m.buyer += TRANCHE; close(); break;
  }
}

async function execute(w: World, a: Action): Promise<unknown> {
  switch (a.kind) {
    case "select": return w.select();
    case "accept": return w.accept();
    case "complete": return w.complete();
    case "approve": return w.approve();
    case "settle": return w.settle();
    case "refund": return w.refund();
    case "expire": return w.expire();
    case "dispute": return w.dispute(a.actor);
    case "concede": return w.concede(a.actor);
    case "mSubmit": return w.submitMilestone(a.index);
    case "mApprove": return w.approveMilestone(a.index);
    case "mReject": return w.rejectMilestone(a.index);
    case "mSettle": return w.settleMilestone(a.index);
    case "mExpire": return w.expireMilestone(a.index);
  }
}

const party = fc.constantFrom("buyer" as const, "seller" as const);
const index = fc.constantFrom(0, 1);
const one = <K extends Action["kind"]>(kind: K) => fc.constant({ kind } as Action);
const withActor = (kind: "dispute" | "concede") => party.map((actor) => ({ kind, actor }) as Action);
const withIndex = (kind: "mSubmit" | "mApprove" | "mReject" | "mSettle" | "mExpire") =>
  index.map((i) => ({ kind, index: i }) as Action);

function actions(type: Kind): fc.Arbitrary<Action> {
  const common = [
    { weight: 1, arbitrary: withActor("dispute") },
    { weight: 1, arbitrary: withActor("concede") },
    { weight: 1, arbitrary: one("refund") },
    { weight: 1, arbitrary: one("expire") },
  ];
  if (type === "milestone") {
    return fc.oneof(
      ...common,
      { weight: 4, arbitrary: withIndex("mSubmit") },
      { weight: 3, arbitrary: withIndex("mApprove") },
      { weight: 1, arbitrary: withIndex("mReject") },
      { weight: 2, arbitrary: withIndex("mSettle") },
      { weight: 4, arbitrary: withIndex("mExpire") },
    );
  }
  return fc.oneof(
    ...common,
    { weight: 3, arbitrary: one("expire") },
    { weight: type === "bounty" ? 3 : 1, arbitrary: one("select") },
    { weight: type === "bounty" ? 3 : 1, arbitrary: one("accept") },
    { weight: 3, arbitrary: one("complete") },
    { weight: 2, arbitrary: one("approve") },
    { weight: 2, arbitrary: one("settle") },
  );
}

// Canonical lifecycles. A generated prefix of one is walked inside the window,
// so deep states exist before the random actions attack them.
const submitted = (i: number): Action[] => [{ kind: "mSubmit", index: i }, { kind: "mReject", index: i }, { kind: "mSubmit", index: i }];
function paths(type: Kind): Action[][] {
  const delivery: Action[] = [{ kind: "complete" }, { kind: "approve" }, { kind: "settle" }];
  const conceded: Action[] = [{ kind: "dispute", actor: "buyer" }, { kind: "concede", actor: "buyer" }];
  const claim: Action[] = [{ kind: "select" }, { kind: "accept" }];
  if (type === "escrow") return [delivery, conceded];
  if (type === "bounty") return [[...claim, ...delivery], [...claim, ...conceded]];
  return [0, 1].map((i) => [...submitted(i), { kind: "mApprove", index: i }, { kind: "mSettle", index: i }] as Action[]);
}

const scenario = fc.constantFrom<Kind>("escrow", "bounty", "milestone").chain((type) =>
  fc
    .record({
      path: fc.constantFrom(...paths(type)),
      depth: fc.oneof(
        { weight: 2, arbitrary: fc.constant(0) },
        { weight: 3, arbitrary: fc.integer({ min: 1, max: 5 }) },
        // The whole path, so every seed reaches a payout and not only the total.
        { weight: 2, arbitrary: fc.constant(5) },
      ),
      extra: fc.array(actions(type), { maxLength: 2 }),
      // Short, so that untouched obligations are common when the deadline passes.
      after: fc.array(actions(type), { minLength: 3, maxLength: 8 }),
    })
    .map(({ path, depth, extra, after }) => ({ type, before: [...path.slice(0, depth), ...extra], after })),
);

describe("LB-02 MAEP invariants", () => {
  const h = harness();
  const coverage = new Map<string, number>();
  const count = (name: string) => coverage.set(name, (coverage.get(name) ?? 0) + 1);
  before(async () => {
    // Agreements run side by side here, and the in-process chain retires its
    // blockhash with every transaction, so they would fail before reaching the program.
    assert.notEqual(process.env.PPV_CHAIN, "svm", "needs a validator: scripts/verify-invariants.sh");
    await h.setup();
  });

  async function step(w: World, m: Model, a: Action, late: boolean, where: string) {
    const expected = allowed(m, a, late);
    const before = await w.observe();
    let error: any = null;
    try {
      await execute(w, a);
    } catch (caught) {
      error = caught;
    }
    const label = `${where} ${JSON.stringify(a)} late=${late} model=${JSON.stringify(m, (_, v) => (typeof v === "bigint" ? `${v}` : v))}`;
    count("attempted");
    assert.equal(error === null, expected, `E1 ${label}: program ${error ? `refused ${errorCode(error) ?? error}` : "accepted"}`);
    if (!expected) {
      assert.equal(await w.observe(), before, `E2 ${label}`);
      if (a.kind === "expire" || a.kind === "mExpire") count(late ? "refused:expiry:late" : "refused:expiry:early");
      return;
    }
    apply(m, a, late);
    count(`ok:${a.kind}`);
    const b = await w.balances();
    assert.equal(b.vault, AMOUNT - m.seller - m.buyer, `E3 vault ${label}`);
    assert.equal(b.seller, m.seller, `E3 seller ${label}`);
    assert.equal(b.buyer, m.buyer, `E4 buyer ${label}`);
    assert.equal(b.vault + b.buyer + b.seller + b.attacker, AMOUNT, `E3 conservation ${label}`);
    assert.ok(b.seller <= m.authorized, `E5 ${label}`);
  }

  for (const seed of SEEDS) {
    it(`holds E1 … E5 (seed ${seed})`, async () => {
      const samples = fc.sample(scenario, { seed, numRuns: SEQUENCES });
      const runs: Array<{ w: World; m: Model; after: Action[]; where: string }> = [];
      for (let start = 0; start < samples.length; start += PARALLEL) {
        await Promise.all(
          samples.slice(start, start + PARALLEL).map(async ({ type, before, after }, offset) => {
            const where = `seed ${seed} scenario ${start + offset} ${type}`;
            const w = await h.open(type, { deadline: WINDOW });
            await w.fund();
            const m: Model = {
              type,
              state: "funded",
              assigned: type !== "bounty",
              accepted: type !== "bounty",
              tranches: [{ state: "pending", submissions: 0 }, { state: "pending", submissions: 0 }],
              seller: 0n,
              buyer: 0n,
              authorized: 0n,
            };
            for (const a of before) await step(w, m, a, false, where);
            assert.ok((await h.now()) <= w.deadline, `harness too slow: ${where} overran its window`);
            runs.push({ w, m, after, where });
          }),
        );
      }
      await h.waitPast(Math.max(...runs.map((r) => r.w.deadline)) + 1);
      for (let start = 0; start < runs.length; start += PARALLEL) {
        await Promise.all(
          runs.slice(start, start + PARALLEL).map(async ({ w, m, after, where }) => {
            for (const a of after) await step(w, m, a, true, where);
          }),
        );
      }
    });
  }

  after(() => {
    const got = Object.fromEntries([...coverage].sort());
    console.log(`MAEP_COVERAGE ${JSON.stringify(got)}`);
    const floors = [
      "ok:expire", "ok:mExpire", "ok:complete", "ok:approve", "ok:settle", "ok:refund", "ok:dispute",
      "ok:concede", "ok:select", "ok:accept", "ok:mSubmit", "ok:mApprove", "ok:mReject", "ok:mSettle",
      "refused:expiry:early", "refused:expiry:late",
    ];
    assert.deepEqual(floors.filter((name) => !got[name]), [], "expiry paths never reached");
  });
});
