/**
 * The recovery build, swapped in under live agreements.
 *
 * Every world below is created and funded by the normal build. The program is
 * then replaced, as an upgrade would, and each agreement must still reach a
 * payout or a refund. Run by scripts/build-recovery.sh.
 */
import { address } from "@solana/kit";
import assert from "node:assert/strict";
import { svmChain } from "../harness/litesvm";
import { AMOUNT, DAY, errorCode, harness, TRANCHE, type World } from "../harness/world";

describe("recovery build", () => {
  const chain = svmChain();
  const h = harness(chain);
  const w: Record<string, World> = {};
  const path = process.env.PPV_RECOVERY_SO;
  const refused = (run: Promise<unknown>) =>
    assert.rejects(run, (error) => (assert.equal(errorCode(error), "IngressClosed", String(error)), true));
  const ends = async (world: World, seller: bigint, buyer: bigint) =>
    assert.deepEqual(await world.balances(), { vault: 0n, buyer, seller, attacker: 0n });

  before(async () => {
    assert.ok(path, "PPV_RECOVERY_SO names the recovery build");
    await h.setup();
    for (const name of ["refund", "settle", "expire", "dispute", "buyerConcedes"]) {
      w[name] = await h.open("escrow");
      await w[name]!.fund();
    }
    w.release = await h.open("escrow", { release: true, deadline: 5 * DAY });
    w.tranches = await h.open("milestone", { deadline: 5 * DAY });
    w.unfunded = await h.open("escrow");
    await w.release.fund();
    await w.tranches.fund();
    await w.dispute!.complete();
    chain.connection.svm.addProgramFromFile(address(h.escrow.programId.toBase58()), path);
  });

  it("refuses new agreements and new deposits", async () => {
    await refused(h.open("escrow"));
    const before = await w.unfunded!.observe();
    await refused(w.unfunded!.fund());
    assert.equal(await w.unfunded!.observe(), before);
  });

  it("still delivers, approves and pays", async () => {
    await w.settle!.complete();
    await w.settle!.approve();
    await w.settle!.settle();
    await ends(w.settle!, AMOUNT, 0n);
  });

  it("still opens disputes and lets either side concede", async () => {
    await w.dispute!.dispute("buyer");
    await w.dispute!.concede("seller");
    await ends(w.dispute!, 0n, AMOUNT);
    await w.buyerConcedes!.dispute("seller");
    await w.buyerConcedes!.concede("buyer");
    await ends(w.buyerConcedes!, AMOUNT, 0n);
  });

  it("still refunds, and expires what was never delivered", async () => {
    await w.refund!.refund();
    await ends(w.refund!, 0n, AMOUNT);
    await h.waitPast(w.expire!.deadline);
    await w.expire!.expire();
    await ends(w.expire!, 0n, AMOUNT);
  });

  it("still releases after an unanswered review", async () => {
    await w.release!.complete();
    await h.waitPast((await h.now()) + w.release!.review);
    await w.release!.release();
    await ends(w.release!, AMOUNT, 0n);
  });

  it("still pays one tranche and expires the other", async () => {
    chain.setTime(w.tranches!.deadline - 10);
    await w.tranches!.submitMilestone(0);
    await w.tranches!.approveMilestone(0);
    await w.tranches!.settleMilestone(0);
    await h.waitPast(w.tranches!.deadline);
    await w.tranches!.expireMilestone(1);
    await ends(w.tranches!, TRANCHE, TRANCHE);
  });
});
