/** OF-ESC-01 deterministic regressions. The [Gn] tag names the guard each one protects. */
import assert from "node:assert/strict";
import { AMOUNT, errorCode, harness, TERMS, TRANCHE, type Kind } from "./harness/world";

describe("LB-01 settlement authorization (OF-ESC-01, OF-ESC-02, D5)", () => {
  const h = harness();
  before(h.setup);

  async function delivered(kind: Kind = "escrow") {
    const w = await h.open(kind);
    await w.fund();
    if (kind === "bounty") {
      await w.select();
      await w.accept();
    }
    await w.complete();
    return w;
  }
  async function refuses(world: { observe(): Promise<string> }, run: () => Promise<unknown>, code: string) {
    const before = await world.observe();
    await assert.rejects(run(), (error) => (assert.equal(errorCode(error), code, String(error)), true));
    assert.equal(await world.observe(), before, "a refused action changed state");
  }

  for (const kind of ["escrow", "bounty"] as const) {
    it(`[G1] ${kind}: neither party can settle without the buyer's approval`, async () => {
      const w = await delivered(kind);
      await refuses(w, () => w.settle("seller"), "SettlementNotApproved");
      await refuses(w, () => w.settle("buyer"), "SettlementNotApproved");
    });

    it(`${kind}: approval then payout happens exactly once, by either party`, async () => {
      const w = await delivered(kind);
      await w.approve();
      assert.equal((await w.balances()).seller, 0n, "approval moved money");
      await w.settle("seller");
      assert.equal((await w.balances()).seller, AMOUNT);
      await refuses(w, () => w.settle("seller"), "BadState");
      await refuses(w, () => w.approve(), "BadState");
    });
  }

  it("[G2] only the buyer can approve", async () => {
    const w = await delivered();
    await refuses(w, () => w.approve("seller"), "NotTheBuyer");
    await refuses(w, () => w.approve("attacker"), "NotTheBuyer");
  });

  it("[G3] nothing can be approved before delivery", async () => {
    const w = await h.open("escrow");
    await w.fund();
    await refuses(w, () => w.approve(), "BadState");
  });

  it("[G4] an approval cannot be replaced or repeated", async () => {
    const w = await delivered();
    await w.submitProof(0);
    await w.approveProof(0);
    await w.approve();
    await refuses(w, () => w.approve("buyer", { cite: 0 }), "SettlementAlreadyApproved");
  });

  it("[G5] the approval is bound to the amount", async () => {
    const w = await delivered();
    await refuses(w, () => w.approve("buyer", { amount: AMOUNT - 1n }), "ApprovalMismatch");
  });

  it("[G6] the approval is bound to the recipient", async () => {
    const w = await delivered();
    await refuses(w, () => w.approve("buyer", { recipient: h.wallets.attacker.publicKey }), "ApprovalMismatch");
  });

  it("[G7] the approval is bound to the terms", async () => {
    const w = await delivered();
    await refuses(w, () => w.approve("buyer", { terms: Array(32).fill(8) }), "ApprovalMismatch");
  });

  it("[G8] settlement cannot cite evidence the buyer did not name", async () => {
    const w = await delivered();
    for (const i of [0, 1]) {
      await w.submitProof(i);
      await w.approveProof(i);
    }
    await w.approve("buyer", { cite: 0 });
    await refuses(w, () => w.settle("seller", 1), "ApprovedEvidenceMismatch");
    await w.settle("seller", 0);
  });

  it("[G9] approval cannot rest on unapproved or revoked evidence", async () => {
    const w = await delivered();
    await w.submitProof(0);
    await refuses(w, () => w.approve("buyer", { cite: 0 }), "ProofNotApproved");
    await w.approveProof(0);
    await w.revoke(0);
    await refuses(w, () => w.approve("buyer", { cite: 0 }), "CoreProofRevoked");
  });

  it("revoking approved evidence removes the citation, not the payment", async () => {
    const w = await delivered();
    await w.submitProof(0);
    await w.approveProof(0);
    await w.approve("buyer", { cite: 0 });
    await w.revoke(0);
    await refuses(w, () => w.settle("seller", 0), "CoreProofRevoked");
    await w.settle("seller");
  });

  it("[G10] approval cannot be taken back by opening a dispute", async () => {
    const w = await delivered();
    await w.approve();
    await refuses(w, () => w.dispute("buyer"), "BadState");
    await w.settle("seller");
  });

  it("[G11] an approved tranche survives a later dispute", async () => {
    const w = await h.open("milestone");
    await w.fund();
    await w.submitMilestone(0);
    await w.approveMilestone(0);
    await w.dispute("buyer");
    await w.settleMilestone(0);
    assert.equal((await w.balances()).seller, TRANCHE);
    await refuses(w, () => w.settleMilestone(0), "MilestoneBadState");
  });

  it("an unapproved tranche is still not payable, disputed or not", async () => {
    const w = await h.open("milestone");
    await w.fund();
    await w.submitMilestone(0);
    await refuses(w, () => w.settleMilestone(0), "MilestoneBadState");
    await w.dispute("buyer");
    await refuses(w, () => w.settleMilestone(0), "MilestoneBadState");
  });

  it("keeps the seller's refund and both concessions", async () => {
    const refunded = await delivered();
    await refunded.approve();
    await refunded.refund();
    const sellerConcedes = await delivered();
    await sellerConcedes.dispute("buyer");
    await sellerConcedes.concede("seller");
    const buyerConcedes = await delivered();
    await buyerConcedes.dispute("seller");
    await buyerConcedes.concede("buyer");
    assert.equal((await buyerConcedes.balances()).seller, AMOUNT);
  });

  async function submitted() {
    const w = await h.open("milestone");
    await w.fund();
    await w.submitMilestone(0);
    return w;
  }

  it("[G12] an approval cannot answer a submission that was since rejected", async () => {
    const w = await submitted();
    await w.rejectMilestone(0);
    await w.submitMilestone(0);
    await refuses(w, () => w.approveMilestone(0, { submission: 1 }), "SubmissionMismatch");
    await w.approveMilestone(0, { submission: 2 });
  });

  it("[G13] a tranche approval is bound to amount, recipient and terms", async () => {
    const w = await submitted();
    await refuses(w, () => w.approveMilestone(0, { amount: TRANCHE - 1n }), "ApprovalMismatch");
    await refuses(w, () => w.approveMilestone(0, { recipient: h.wallets.attacker.publicKey }), "ApprovalMismatch");
    await refuses(w, () => w.approveMilestone(0, { terms: Array(32).fill(8) }), "ApprovalMismatch");
    await refuses(w, () => w.approveMilestone(0, { actor: "seller" }), "NotTheBuyer");
  });

  it("[G14] a rejection cannot answer an earlier submission", async () => {
    const w = await submitted();
    await w.rejectMilestone(0);
    await w.submitMilestone(0);
    await refuses(w, () => w.rejectMilestone(0, 1), "SubmissionMismatch");
  });

  it("[G15] a tranche payout cites only the evidence its approval named", async () => {
    const w = await h.open("milestone");
    await w.fund();
    for (const i of [0, 1]) {
      await w.submitProof(i);
      await w.approveProof(i);
    }
    await w.submitMilestone(0);
    await w.approveMilestone(0, { cite: 0 });
    await refuses(w, () => w.settleMilestone(0, "seller", 1), "ApprovedEvidenceMismatch");
    await w.settleMilestone(0, "seller", 0);
  });
});
