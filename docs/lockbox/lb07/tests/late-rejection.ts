/**
 * LB-07, FD-LB-24: what each party can still do after a rejection that came too
 * late. Verification only: it changes no program and is not part of F1.
 * To repeat: copy to tests/svm/ of a clean clone of 53d6e7a with the published
 * binaries in target/, then PPV_CHAIN=svm mocha it like closure.ts.
 */
import * as anchor from "@coral-xyz/anchor";
import assert from "node:assert/strict";
import { svmChain } from "../harness/litesvm";
import { AMOUNT, DAY, errorCode, harness, TRANCHE, type World } from "../harness/world";

const YEARS = 5 * 365 * DAY;
for (const release of [false, true]) {
  describe(`FD-LB-24 after a late rejection (${release ? "release agreed" : "manual"})`, () => {
    const chain = svmChain();
    const h = harness(chain);
    before(h.setup);
    const pass = async (seconds: number) => chain.setTime((await h.now()) + seconds);
    const refuses = async (w: World, run: () => Promise<unknown>, code: string) => {
      const before = await w.observe();
      await assert.rejects(run(), (e) => (assert.equal(errorCode(e), code, String(e)), true));
      assert.equal(await w.observe(), before, "a refused action changed state");
    };
    const holds = async (w: World, seller: bigint, buyer: bigint) =>
      assert.deepEqual(await w.balances(), { vault: AMOUNT - seller - buyer, buyer, seller, attacker: 0n });
    const tranche = (w: World, i = 0) => h.escrow.account.milestone.fetch(w.milestone(i), "confirmed");
    /** Tranche 0 delivered, review over, then rejected. Tranche 1 as `prepare` leaves it. */
    async function late(options: { count?: number; prepare?: (w: World) => Promise<void> } = {}) {
      const w = await h.open("milestone", { release, deadline: 60 * DAY, redelivery: { seconds: 7 * DAY, count: options.count ?? 2 } });
      await w.fund();
      await w.submitMilestone(0);
      // With a release, only dead evidence leaves the buyer's answer open. Refused by the buyer, so FD-LB-25 does not apply.
      if (release) await w.rejectProof(0);
      await options.prepare?.(w);
      await pass(w.review + 1);
      const signature: string = await w.rejectMilestone(0, undefined, release ? 0 : null);
      assert.equal((await tranche(w)).rejectedLate, true);
      return { w, signature };
    }
    const approveOther = async (w: World) => (await w.submitMilestone(1), await w.approveMilestone(1), undefined);

    it("control 1: one second earlier the rejection is in time and the refund clock runs", async () => {
      const w = await h.open("milestone", { release, deadline: 60 * DAY });
      await w.fund(); await w.submitMilestone(0); if (release) await w.rejectProof(0);
      await pass(w.review);
      await w.rejectMilestone(0, undefined, release ? 0 : null);
      assert.equal((await tranche(w)).rejectedLate, false);
      await pass(w.redelivery.seconds + 1);
      await w.expireMilestone(0); await holds(w, 0n, TRANCHE);
    });
    it("control 2: the seller's own withdrawal keeps the refund clock", async () => {
      const w = await h.open("milestone", { release, deadline: 60 * DAY });
      await w.fund(); await w.submitMilestone(0); await w.revoke(0);
      await pass(w.review + 1);
      await w.rejectMilestone(0, undefined, 0);
      await pass(w.redelivery.seconds + 1);
      await w.expireMilestone(0); await holds(w, 0n, TRANCHE);
    });
    it("control 3: the mark is on the account until the next delivery, and is not in the event", async () => {
      const { w, signature } = await late();
      const events = ((await chain.connection.getTransaction(signature)) as any).meta.innerInstructions
        .flatMap((x: any) => x.instructions)
        .map((ix: any) => h.escrow.coder.events.decode(Buffer.from(anchor.utils.bytes.bs58.decode(ix.data)).subarray(8).toString("base64")))
        .filter(Boolean);
      assert.deepEqual(events.map((e: any) => e.name.toLowerCase()), ["milestonerejected"]);
      assert.ok(!Object.keys(events[0].data).some((key) => /late/i.test(key)));
      await w.submitMilestone(0);
      assert.equal((await tranche(w)).rejectedLate, false);
    });
    it("control 4: five years later the seller can deliver again and be paid", async () => {
      const { w } = await late(); await pass(YEARS);
      await w.submitMilestone(0); await w.approveMilestone(0); await w.settleMilestone(0);
      await holds(w, TRANCHE, 0n);
    });
    it("control 4: once the count is used up the seller can only dispute or refund", async () => {
      const { w } = await late({ count: 0 });
      await refuses(w, () => w.submitMilestone(0), "RedeliveriesUsedUp");
      await refuses(w, () => w.expireMilestone(0), "NotExpirable");
      await w.dispute("seller", release ? 0 : null);
      await w.split(1n, AMOUNT - 1n); await holds(w, AMOUNT - 1n, 1n);
    });
    it("control 4: the seller's refund returns everything unpaid, an approved tranche included", async () => {
      const { w } = await late({ prepare: approveOther });
      await w.refund(); await holds(w, 0n, AMOUNT);
    });
    it("control 5: either party may dispute, either may concede", async () => {
      for (const opener of ["buyer", "seller"] as const) for (const giver of ["buyer", "seller"] as const) {
        const { w } = await late();
        await w.dispute(opener, release ? 0 : null);
        await w.concede(giver);
        await holds(w, giver === "buyer" ? AMOUNT : 0n, giver === "buyer" ? 0n : AMOUNT);
      }
    });
    it("control 5: an approved tranche is paid before or during that dispute", async () => {
      for (const disputed of [false, true]) {
        const { w } = await late({ prepare: approveOther });
        if (disputed) await w.dispute("buyer", release ? 0 : null);
        await w.settleMilestone(1); await holds(w, TRANCHE, 0n);
      }
    });
    it("control 5: another tranche still expires, or is released, on its own date", async () => {
      const { w } = await late(); await pass(60 * DAY);
      await w.dispute("seller", release ? 0 : null);
      await w.expireMilestone(1); await holds(w, 0n, TRANCHE);
      if (!release) return;
      const other = (await late({ prepare: async (x) => void (await x.submitMilestone(1)) })).w;
      await other.releaseMilestone(1, 1); await holds(other, TRANCHE, 0n);
    });
    it("RESIDUAL: alone, the buyer has no way out, and can no longer approve the tranche directly", async () => {
      const { w } = await late(); await pass(YEARS);
      for (const who of ["buyer", "attacker"] as const) await refuses(w, () => w.expireMilestone(0, who), "NotExpirable");
      await refuses(w, () => w.approveMilestone(0), "MilestoneBadState");
      await refuses(w, () => w.rejectMilestone(0, undefined, 0), "MilestoneBadState");
      await w.dispute("buyer", release ? 0 : null); await pass(YEARS);
      await refuses(w, () => w.expireMilestone(0), "NotExpirable");
      await holds(w, 0n, 0n);
    });
    it("the seller's withdrawal after a late rejection does not turn it into a refund", async () => {
      const { w } = await late(); await w.revoke(0); await pass(YEARS);
      await refuses(w, () => w.expireMilestone(0), "NotExpirable");
    });
  });
}
