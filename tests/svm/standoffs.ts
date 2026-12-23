/**
 * LB-04B: who can end a standoff, and in whose favour.
 *
 * Every case is left for five years first, so "locked" here means locked for
 * good: nothing a stranger, a keeper or time itself can do will move the money.
 * These are the facts docs/lockbox/dispute-policy-proposal.md is written from.
 * If one of them changes, that document is wrong.
 */
import assert from "node:assert/strict";
import { svmChain } from "../harness/litesvm";
import { AMOUNT, DAY, harness, TRANCHE, type World } from "../harness/world";

const YEARS = 5 * 365 * DAY;

describe("LB-04B standoffs", () => {
  const chain = svmChain();
  const h = harness(chain);
  before(h.setup);

  const open = async (kind: "escrow" | "milestone", release: boolean) => {
    const w = await h.open(kind, { release });
    await w.fund();
    return w;
  };
  const later = async () => chain.setTime((await h.now()) + YEARS);
  const held = async (w: World) => (await w.balances()).vault;

  /** Everything that needs no signature from either party. */
  const byAnyone = (w: World): Array<() => Promise<unknown>> => [
    () => w.expire(),
    () => w.release(0),
    ...[0, 1].flatMap((i) => [() => w.expireMilestone(i), () => w.releaseMilestone(i, i), () => w.releaseMilestone(i, 0)]),
  ];
  async function attempt(actions: Array<() => Promise<unknown>>) {
    let ended = 0;
    for (const action of actions) await action().then(() => (ended += 1), () => undefined);
    return ended;
  }
  /** Locked: no stranger can move it, and neither party can take it. */
  async function locked(w: World, amount: bigint) {
    assert.equal(await attempt(byAnyone(w)), 0, "someone could end it");
    // The buyer has no instruction that pays itself, and the seller cannot settle.
    assert.equal(await attempt([() => w.settle("seller"), () => w.settleMilestone(0), () => w.settleMilestone(1)]), 0);
    assert.equal(await held(w), amount);
  }

  describe("ends without the missing party", () => {
    it("the buyer never answers a delivery it agreed to release", async () => {
      const w = await open("escrow", true);
      await w.complete();
      await later();
      await w.release(0);
      assert.deepEqual(await w.balances(), { vault: 0n, buyer: 0n, seller: AMOUNT, attacker: 0n });
    });

    it("the seller never delivers", async () => {
      for (const release of [true, false]) {
        const w = await open("escrow", release);
        await later();
        await w.expire();
        assert.deepEqual(await w.balances(), { vault: 0n, buyer: AMOUNT, seller: 0n, attacker: 0n });
      }
    });

    it("a tranche the buyer rejected and the seller abandoned", async () => {
      const w = await open("milestone", true);
      await w.submitMilestone(0);
      await w.rejectMilestone(0);
      await later();
      await w.expireMilestone(0);
      await w.expireMilestone(1);
      assert.deepEqual(await w.balances(), { vault: 0n, buyer: AMOUNT, seller: 0n, attacker: 0n });
    });

    it("no keeper runs for five years: nothing expires, and any wallet can still finish it", async () => {
      const w = await open("milestone", true);
      await w.submitMilestone(0);
      await later();
      await w.releaseMilestone(0, 0, "buyer");
      await w.expireMilestone(1, "seller");
      assert.deepEqual(await w.balances(), { vault: 0n, buyer: TRANCHE, seller: TRANCHE, attacker: 0n });
    });
  });

  describe("locks until one side gives in", () => {
    it("a buyer who disputes in time and disappears", async () => {
      const w = await open("escrow", true);
      await w.complete();
      await w.dispute("buyer");
      await later();
      await locked(w, AMOUNT);
      await w.concede("seller");
      assert.equal((await w.balances()).buyer, AMOUNT, "the seller can only give it all back");
    });

    it("a false delivery the buyer disputes: the buyer can only pay for it", async () => {
      const w = await open("escrow", true);
      await w.complete();
      await w.dispute("buyer");
      await later();
      await locked(w, AMOUNT);
      await w.concede("buyer");
      assert.equal((await w.balances()).seller, AMOUNT, "the buyer can only give it all away");
    });

    it("a delivery nobody answers, when no release was agreed", async () => {
      const w = await open("escrow", false);
      await w.complete();
      await later();
      await locked(w, AMOUNT);
      await w.refund();
    });

    it("a seller who disputes undelivered work early, when no release was agreed", async () => {
      const w = await open("escrow", false);
      await w.dispute("seller");
      await later();
      await locked(w, AMOUNT);
      // The same move is refused when a release was agreed.
      const agreed = await open("escrow", true);
      await assert.rejects(agreed.dispute("seller"));
    });

    it("one disputed tranche also holds the one never delivered", async () => {
      const w = await open("milestone", true);
      await w.submitMilestone(0);
      await w.dispute("buyer", 0);
      await later();
      await locked(w, AMOUNT);
    });

  });

  it("a locked dispute ends the moment both agree on a division, five years later too", async () => {
    const w = await open("escrow", true);
    await w.complete();
    await w.dispute("buyer");
    await later();
    await locked(w, AMOUNT);
    await w.split(AMOUNT / 4n, AMOUNT - AMOUNT / 4n);
    assert.deepEqual(await w.balances(), { vault: 0n, buyer: AMOUNT / 4n, seller: AMOUNT - AMOUNT / 4n, attacker: 0n });
  });

  it("what is already approved is never part of the standoff", async () => {
    const w = await open("milestone", true);
    await w.submitMilestone(0);
    await w.approveMilestone(0);
    await w.submitMilestone(1);
    await w.dispute("buyer", 1);
    await later();
    await w.settleMilestone(0);
    assert.deepEqual(await w.balances(), { vault: TRANCHE, buyer: 0n, seller: TRANCHE, attacker: 0n });
    await locked(w, TRANCHE);
  });
});
