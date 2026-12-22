/**
 * LB-04A: delivery evidence, and payment after an unanswered review.
 *
 * Runs in process so the 72-hour review is really waited out. [Cn] tags name
 * the guard each test protects; mutation qualification removes a guard and
 * expects its test to fail.
 */
import * as anchor from "@coral-xyz/anchor";
import assert from "node:assert/strict";
import { svmChain } from "../harness/litesvm";
import { AMOUNT, DAY, errorCode, harness, MIN_REVIEW, TRANCHE, type Kind, type Options, type World } from "../harness/world";

const YEAR = 365 * DAY;

describe("LB-04A conditional settlement", () => {
  const chain = svmChain();
  const h = harness(chain);
  before(h.setup);

  async function refuses(world: World, run: () => Promise<unknown>, code: string) {
    const before = await world.observe();
    await assert.rejects(run(), (error) => (assert.equal(errorCode(error), code, String(error)), true));
    assert.equal(await world.observe(), before, "a refused action changed state");
  }
  /** Funded, with both parties having agreed to a release after review. */
  async function agreed(kind: Kind = "escrow", options: Options = {}) {
    const w = await h.open(kind, { release: true, ...options });
    await w.fund();
    return w;
  }
  async function delivered() {
    const w = await agreed();
    await w.complete();
    return w;
  }
  const due = (w: World) => h.now().then((now) => now + w.review);
  const at = (time: number) => chain.setTime(time);
  const stateOf = async (w: World) => Object.keys((await w.account()).state)[0];
  const paid = async (w: World, seller: bigint, buyer = 0n) =>
    assert.deepEqual(await w.balances(), { vault: AMOUNT - seller - buyer, buyer, seller, attacker: 0n });

  function eventsOf(signature: string): Promise<Array<{ name: string; data: any }>> {
    return chain.connection.getTransaction(signature).then((tx: any) =>
      tx.meta.innerInstructions
        .flatMap((inner: any) => inner.instructions)
        .map((ix: any) => Buffer.from(anchor.utils.bytes.bs58.decode(ix.data)).subarray(8))
        .map((data: Buffer) => h.escrow.coder.events.decode(data.toString("base64")))
        .filter(Boolean),
    );
  }

  describe("agreeing to it", () => {
    it("[C1] the review that may end in a release is at least 72 hours", async () => {
      const w = await h.open("escrow", { propose: false, release: true });
      await refuses(w, () => w.propose("buyer", w.deadline, 0, MIN_REVIEW - 1), "ReviewTooShort");
      await w.propose("buyer", w.deadline, 0, MIN_REVIEW);
      const manual = await h.open("escrow", { propose: false });
      await manual.propose("buyer", manual.deadline, 0, 0);
    });

    it("[C2] the seller signs the policy it saw", async () => {
      const w = await h.open("escrow", { accept: false, release: true });
      await refuses(w, () => w.accept("seller", { policy: "manual" }), "TermsMismatch");
      const manual = await h.open("escrow", { accept: false });
      await refuses(manual, () => manual.accept("seller", { policy: "release" }), "TermsMismatch");
    });

    it("[C3] both parties agree before the money arrives, a bounty included", async () => {
      const bounty = await h.open("bounty", { release: true });
      await refuses(bounty, () => bounty.fund(), "TermsNotAccepted");
      await bounty.select();
      await refuses(bounty, () => bounty.fund(), "TermsNotAccepted");
      await bounty.accept();
      await bounty.fund();
    });

    it("[C4] nothing is released unless they agreed to it", async () => {
      const w = await h.open("escrow", { review: MIN_REVIEW });
      await w.fund();
      await w.complete();
      at((await due(w)) + 365 * DAY);
      await refuses(w, () => w.release(), "ReleaseNotAuthorized");
    });
  });

  describe("delivery evidence", () => {
    for (const release of [true, false]) {
      const name = release ? "release after review" : "manual";
      it(`[C5] ${name}: a delivery without evidence is refused`, async () => {
        const w = await agreed("escrow", { release });
        await refuses(w, () => w.complete(null), "EvidenceRequired");
        const m = await agreed("milestone", { release });
        await refuses(m, () => m.submitMilestone(0, null), "EvidenceRequired");
      });
    }

    it("[C6] the evidence is the seller's own", async () => {
      const w = await agreed();
      const p = await w.submitProof("buyer");
      await refuses(w, () => w.complete(p, "buyer"), "EvidenceNotFromSeller");
    });

    it("[C7] evidence already refused cannot carry a delivery", async () => {
      const w = await agreed();
      const p = await w.submitProof();
      await w.rejectProof(p);
      await refuses(w, () => w.complete(p), "EvidenceRejected");
    });

    it("[C8] evidence already withdrawn cannot carry a delivery", async () => {
      const w = await agreed();
      const p = await w.submitProof();
      await w.revoke(p);
      await refuses(w, () => w.complete(p), "CoreProofRevoked");
    });

    it("[C9] evidence carries one delivery, once", async () => {
      const m = await agreed("milestone");
      const p = await m.submitProof();
      await m.submitMilestone(0, p);
      await refuses(m, () => m.submitMilestone(1, p), "EvidenceAlreadyUsed");
      await m.rejectMilestone(0);
      await refuses(m, () => m.submitMilestone(0, p), "EvidenceAlreadyUsed");
      await m.submitMilestone(0);
    });

    it("[C10] evidence from another agreement is refused", async () => {
      const other = await agreed();
      const p = await other.submitProof();
      const w = await agreed();
      const builder = h.escrow.methods.markCompleted().accountsPartial({
        seller: h.wallets.seller.publicKey,
        agreement: w.agreement,
        evidence: other.proof(p),
        coreProof: other.coreProof(p),
      });
      await refuses(w, () => builder.signers([h.wallets.seller]).rpc(), "ProofAgreementMismatch");
    });

    it("records which submission the evidence was for", async () => {
      const m = await agreed("milestone");
      await m.submitMilestone(1);
      await m.rejectMilestone(1);
      await m.submitMilestone(1);
      const proof = await h.escrow.account.proof.fetch(m.proof(1));
      assert.deepEqual([proof.deliveredMilestone, proof.deliveredSubmission], [1, 2]);
    });
  });

  describe("the review", () => {
    it("[C11] nothing is released while the buyer may still object, to the second", async () => {
      const w = await delivered();
      const deadline = await due(w);
      await refuses(w, () => w.release(), "ReviewNotEnded");
      at(deadline);
      await refuses(w, () => w.release(), "ReviewNotEnded");
      at(deadline + 1);
      await w.release();
      await paid(w, AMOUNT);
      assert.equal(await stateOf(w), "settled");
      assert.equal((await w.account()).settlementProof.toBase58(), w.proof(0).toBase58());
    });

    it("[C12] the buyer can dispute up to the last second, and not after", async () => {
      const intime = await delivered();
      const late = await delivered();
      const deadline = await due(late);
      at(deadline);
      await intime.dispute("buyer");
      at(deadline + 1);
      await refuses(late, () => late.dispute("buyer"), "ReviewEnded");
      await late.release();
    });

    it("[C13] a dispute opened in time stops the release for good", async () => {
      const w = await delivered();
      await w.dispute("buyer");
      at((await due(w)) + 365 * DAY);
      await refuses(w, () => w.release(), "BadState");
      await paid(w, 0n);
    });

    it("[C14] evidence the buyer refused in time is not paid against", async () => {
      const w = await delivered();
      const late = await delivered();
      const deadline = await due(w);
      at(deadline);
      await w.rejectProof(0);
      at(deadline + 1);
      await late.rejectProof(0);
      await refuses(w, () => w.release(), "EvidenceRejected");
      // The seller still has somewhere to take it.
      await w.dispute("seller");
      // A refusal after the payment fell due does not take it back.
      await late.release();
    });

    it("[C15] evidence the seller withdrew is not paid against", async () => {
      const w = await delivered();
      await w.revoke(0);
      at((await due(w)) + 1);
      await refuses(w, () => w.release(), "CoreProofRevoked");
      // The buyer may still choose to pay.
      await w.approve();
      await w.settle();
    });

    it("[C16] only the evidence that was delivered is paid against", async () => {
      const w = await agreed();
      const decoy = await w.submitProof();
      const p = await w.submitProof();
      await w.complete(p);
      at((await due(w)) + 1);
      await refuses(w, () => w.release(decoy), "EvidenceMismatch");
      await w.release(p);
    });

    it("[C26] the buyer who refused the evidence in time can still finish its objection", async () => {
      const w = await delivered();
      const m = await agreed("milestone");
      await m.submitMilestone(0);
      const deadline = await due(m);
      at(deadline);
      await w.rejectProof(0);
      await m.rejectProof(0);
      at(deadline + YEAR);
      await refuses(w, () => w.dispute("buyer"), "ReviewEnded");
      await w.dispute("buyer", null, 0);
      assert.equal(await stateOf(w), "disputed");
      await refuses(m, () => m.rejectMilestone(0), "ReviewEnded");
      await m.rejectMilestone(0, undefined, 0);
      // Which lets the seller deliver again.
      await m.submitMilestone(0);
      at((await due(m)) + 1);
      await m.releaseMilestone(0, 1);
      await paid(m, TRANCHE);
    });

    it("[C27] the buyer can still object to a delivery whose evidence was withdrawn", async () => {
      const w = await delivered();
      const m = await agreed("milestone");
      await m.submitMilestone(0);
      await w.revoke(0);
      await m.revoke(0);
      at((await due(m)) + YEAR);
      await w.dispute("buyer", null, 0);
      await m.dispute("buyer", 0, 0);
    });

    it("[C28] evidence that still stands does not reopen a review", async () => {
      const w = await delivered();
      const m = await agreed("milestone");
      await m.submitMilestone(0);
      const deadline = await due(m);
      at(deadline + 1);
      await refuses(w, () => w.dispute("buyer", null, 0), "ReviewEnded");
      await refuses(m, () => m.rejectMilestone(0, undefined, 0), "ReviewEnded");
      await refuses(m, () => m.dispute("buyer", 0, 0), "ReviewEnded");
      // Nor does refusing it now: the payment is already due.
      await w.rejectProof(0);
      await m.rejectProof(0);
      await refuses(w, () => w.dispute("buyer", null, 0), "ReviewEnded");
      await refuses(m, () => m.rejectMilestone(0, undefined, 0), "ReviewEnded");
      await w.release();
      await m.releaseMilestone(0, 0);
    });

    it("[C29] dead evidence of something else does not reopen a review", async () => {
      const w = await agreed();
      const decoy = await w.submitProof();
      await w.revoke(decoy);
      const p = await w.submitProof();
      await w.complete(p);
      const m = await agreed("milestone");
      await m.submitMilestone(0);
      await m.revoke(0);
      await m.submitMilestone(1);
      at((await due(m)) + 1);
      await refuses(w, () => w.dispute("buyer", null, decoy), "EvidenceMismatch");
      await refuses(m, () => m.rejectMilestone(1, undefined, 0), "EvidenceMismatch");
      await refuses(m, () => m.dispute("buyer", 1, 0), "EvidenceMismatch");
      await w.release(p);
      await m.releaseMilestone(1, 1);
    });

    it("[C30] nor does a revoked record that is not the evidence's own", async () => {
      const w = await agreed();
      const decoy = await w.submitProof();
      await w.revoke(decoy);
      const p = await w.submitProof();
      await w.complete(p);
      at((await due(w)) + 1);
      const builder = h.escrow.methods.openDispute(Array(32).fill(5)).accountsPartial({
        party: h.wallets.buyer.publicKey, agreement: w.agreement, milestone: null, evidence: w.proof(p), coreProof: w.coreProof(decoy),
      });
      await refuses(w, () => builder.signers([h.wallets.buyer]).rpc(), "CoreProofMismatch");
    });

    it("an answer ends it: approval pays through the ordinary path only", async () => {
      const w = await delivered();
      await w.approve();
      at((await due(w)) + 1);
      await refuses(w, () => w.release(), "BadState");
      await w.settle();
      await paid(w, AMOUNT);
    });

    it("the seller can still give the money back, before or after the review", async () => {
      const w = await delivered();
      at((await due(w)) + 1);
      await w.refund();
      await paid(w, 0n, AMOUNT);
    });
  });

  describe("the payment", () => {
    it("[C17] pays the seller and nobody else", async () => {
      const w = await delivered();
      at((await due(w)) + 1);
      await refuses(w, () => w.release(0, "attacker", w.attackerTokens), "DestinationNotOwnedBySeller");
      await refuses(w, () => w.release(0, "buyer", w.buyerTokens), "DestinationNotOwnedBySeller");
    });

    it("[C18] a stranger pays the seller's canonical account; the seller may choose", async () => {
      const w = await delivered();
      at((await due(w)) + 1);
      await refuses(w, () => w.release(0, "attacker", w.sellerTokens), "DestinationNotCanonical");
      await refuses(w, () => w.release(0, "buyer", w.sellerTokens), "DestinationNotCanonical");
      await w.release(0, "seller", w.sellerTokens);
      await paid(w, AMOUNT);
    });

    it("[C18] the same holds for an expiry refund", async () => {
      const w = await agreed();
      at(w.deadline + 1);
      await refuses(w, () => w.expire("attacker", w.buyerTokens), "DestinationNotCanonical");
      await w.expire("buyer", w.buyerTokens);
      const m = await agreed("milestone");
      at(m.deadline + 1);
      await refuses(m, () => m.expireMilestone(0, "seller", m.buyerTokens), "DestinationNotCanonical");
      await m.expireMilestone(0, "attacker");
    });

    it("[C19] happens exactly once", async () => {
      const w = await delivered();
      at((await due(w)) + 1);
      await w.release();
      for (const actor of ["attacker", "seller", "buyer"] as const) {
        await refuses(w, () => w.release(0, actor), "BadState");
      }
      await refuses(w, () => w.settle(), "BadState");
      await refuses(w, () => w.refund(), "BadState");
      await paid(w, AMOUNT);
    });

    it("is reported as a release, with the evidence and the caller", async () => {
      const w = await delivered();
      const deadline = await due(w);
      at(deadline + 1);
      const events = await eventsOf(await w.release());
      const released = events.find((e) => /obligationReleased/i.test(e.name))!.data;
      const settled = events.find((e) => /settlementExecuted/i.test(e.name))!.data;
      assert.equal(released.executedBy.toBase58(), h.wallets.attacker.publicKey.toBase58());
      assert.equal(released.reviewDeadline.toNumber(), deadline);
      assert.equal(released.proof.toBase58(), w.proof(0).toBase58());
      assert.equal(settled.proof.toBase58(), w.proof(0).toBase58());
      assert.equal(settled.amount.toString(), AMOUNT.toString());
    });
  });

  describe("disputes before a delivery", () => {
    it("[C20] there is nothing to dispute, so neither party can hold the money that way", async () => {
      const w = await agreed();
      await refuses(w, () => w.dispute("seller"), "NothingDelivered");
      await refuses(w, () => w.dispute("buyer"), "NothingDelivered");
      const m = await agreed("milestone");
      await refuses(m, () => m.dispute("seller", 0), "NothingDelivered");
      await refuses(m, () => m.dispute("seller"), "NothingDelivered");
      at(m.deadline + 1);
      await m.expireMilestone(0);
      await m.expireMilestone(1);
      await paid(m, 0n, AMOUNT);
    });

    it("[C21] a tranche of another agreement cannot be used to open one", async () => {
      const other = await agreed("milestone");
      await other.submitMilestone(0);
      const m = await agreed("milestone");
      const builder = h.escrow.methods
        .openDispute(Array(32).fill(5))
        .accountsPartial({ party: h.wallets.buyer.publicKey, agreement: m.agreement, milestone: other.milestone(0), evidence: null, coreProof: null });
      await refuses(m, () => builder.signers([h.wallets.buyer]).rpc(), "ConstraintSeeds");
    });
  });

  describe("tranches", () => {
    it("[C11] each has its own review", async () => {
      const m = await agreed("milestone");
      await m.submitMilestone(0);
      const first = await due(m);
      at((await h.now()) + 1000);
      await m.submitMilestone(1);
      at(first);
      await refuses(m, () => m.releaseMilestone(0, 0), "ReviewNotEnded");
      at(first + 1);
      await m.releaseMilestone(0, 0);
      await refuses(m, () => m.releaseMilestone(1, 1), "ReviewNotEnded");
      await paid(m, TRANCHE);
      assert.equal(await stateOf(m), "funded");
      at(first + 1001);
      await m.releaseMilestone(1, 1);
      await paid(m, AMOUNT);
      assert.equal(await stateOf(m), "settled");
    });

    it("[C22] a tranche due for release cannot be rejected or disputed any more", async () => {
      const m = await agreed("milestone");
      await m.submitMilestone(0);
      at((await due(m)) + 1);
      await refuses(m, () => m.rejectMilestone(0), "ReviewEnded");
      await refuses(m, () => m.dispute("buyer", 0), "ReviewEnded");
      await m.releaseMilestone(0, 0);
    });

    it("[C23] a rejection in time restarts the review with the next submission", async () => {
      const m = await agreed("milestone");
      await m.submitMilestone(0);
      const first = await due(m);
      at(first);
      await m.rejectMilestone(0);
      at(first + 1);
      await refuses(m, () => m.releaseMilestone(0, 0), "MilestoneBadState");
      await m.submitMilestone(0);
      const second = await due(m);
      // The evidence of the rejected submission does not carry the new one.
      at(second + 1);
      await refuses(m, () => m.releaseMilestone(0, 0), "EvidenceMismatch");
      await m.releaseMilestone(0, 1);
      await paid(m, TRANCHE);
    });

    it("[C24] evidence for one tranche does not release another", async () => {
      const m = await agreed("milestone");
      await m.submitMilestone(0);
      await m.submitMilestone(1);
      at((await due(m)) + 1);
      await refuses(m, () => m.releaseMilestone(0, 1), "EvidenceMismatch");
    });

    it("[C25] a dispute in time holds the tranches still under review, not those already due", async () => {
      const m = await agreed("milestone", { deadline: 10 * DAY });
      await m.submitMilestone(0);
      const first = await due(m);
      at(first - 10);
      await m.submitMilestone(1);
      const second = await due(m);
      at(first + 1);
      await m.dispute("buyer", 1);
      await m.releaseMilestone(0, 0);
      at(second + 1);
      await refuses(m, () => m.releaseMilestone(1, 1), "BadState");
      await paid(m, TRANCHE);
      await m.concede("seller");
      await paid(m, TRANCHE, TRANCHE);
    });

    it("[C19] a released tranche is not paid twice, by any path", async () => {
      const m = await agreed("milestone");
      await m.submitMilestone(0);
      at((await due(m)) + 1);
      await m.releaseMilestone(0, 0);
      await refuses(m, () => m.releaseMilestone(0, 0), "MilestoneBadState");
      await refuses(m, () => m.settleMilestone(0), "MilestoneBadState");
      await refuses(m, () => m.approveMilestone(0), "MilestoneBadState");
      await refuses(m, () => m.expireMilestone(0), "NotExpirable");
    });

    it("[C17] pays the seller's canonical account", async () => {
      const m = await agreed("milestone");
      await m.submitMilestone(0);
      at((await due(m)) + 1);
      await refuses(m, () => m.releaseMilestone(0, 0, "attacker", m.attackerTokens), "DestinationNotOwnedBySeller");
      await refuses(m, () => m.releaseMilestone(0, 0, "attacker", m.sellerTokens), "DestinationNotCanonical");
    });

    it("released, approved and expired tranches add up to the agreement", async () => {
      const m = await agreed("milestone");
      await m.submitMilestone(0);
      at((await due(m)) + 1);
      await m.expireMilestone(1);
      await m.releaseMilestone(0, 0);
      await paid(m, TRANCHE, TRANCHE);
      assert.equal(await stateOf(m), "settled");
    });
  });

  it("the wrong instruction for the agreement type is refused", async () => {
    const m = await agreed("milestone");
    await m.submitMilestone(0);
    at((await due(m)) + 1);
    await refuses(m, () => m.release(0), "WrongAgreementType");
  });
});
