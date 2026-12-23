/**
 * LB-02 deterministic regressions: accepted deadlines and permissionless expiry.
 * [Gn] / [Mn] tags name the guard each test protects; mutation qualification
 * removes a guard and expects its test to fail.
 */
import * as anchor from "@coral-xyz/anchor";
import assert from "node:assert/strict";
import { PublicKey } from "@solana/web3.js";
import { AMOUNT, DAY, errorCode, harness, TRANCHE, type Kind, type Options, type World } from "./harness/world";

/** Long enough to set up and act inside the window, short enough to wait out. */
const SOON = 20;

describe("LB-02 MAEP and permissionless expiry", () => {
  const h = harness();
  before(h.setup);

  async function refuses(world: World, run: () => Promise<unknown>, code: string | RegExp) {
    const before = await world.observe();
    await assert.rejects(run(), (error) => {
      if (typeof code === "string") assert.equal(errorCode(error), code, String(error));
      else assert.match(String(error), code);
      return true;
    });
    assert.equal(await world.observe(), before, "a refused action changed state");
  }
  async function funded(kind: Kind = "escrow", options: Options = {}) {
    const w = await h.open(kind, options);
    await w.fund();
    return w;
  }
  const past = (w: World, grace = w.grace) => h.waitPast(w.deadline + grace);
  const stateOf = async (w: World) => Object.keys((await w.account()).state)[0];

  describe("agreeing the deadlines", () => {
    it("[M1] no money enters before both parties agreed an exit", async () => {
      const bare = await h.open("escrow", { propose: false });
      await refuses(bare, () => bare.fund(true), "TermsRequired");
      await refuses(bare, () => bare.fund(), "AccountNotInitialized");
      const proposed = await h.open("escrow", { accept: false });
      await refuses(proposed, () => proposed.fund(), "TermsNotAccepted");
    });

    it("[M20] only the buyer proposes, once, before funding", async () => {
      const w = await h.open("escrow", { propose: false });
      await refuses(w, () => w.propose("seller"), "NotTheBuyer");
      await w.propose();
      await refuses(w, () => w.propose("buyer", w.deadline + DAY), /already in use|custom program error: 0x0/);
    });

    it("[M5] only the named seller accepts", async () => {
      const w = await h.open("escrow", { accept: false });
      await refuses(w, () => w.accept("buyer"), "NotTheSeller");
      await refuses(w, () => w.accept("attacker"), "NotTheSeller");
    });

    it("[M6] acceptance is bound to the deadlines the seller saw, and happens once", async () => {
      const w = await h.open("escrow", { accept: false, grace: 10, review: 20 });
      await refuses(w, () => w.accept("seller", { deadline: w.deadline + 1 }), "TermsMismatch");
      await refuses(w, () => w.accept("seller", { grace: 11 }), "TermsMismatch");
      await refuses(w, () => w.accept("seller", { review: 21 }), "TermsMismatch");
      await w.accept();
      await refuses(w, () => w.accept(), "TermsAlreadyAccepted");
    });

    it("[M7] acceptance is bound to the amount and the written terms", async () => {
      const w = await h.open("escrow", { accept: false });
      await refuses(w, () => w.accept("seller", { amount: AMOUNT - 1n }), "TermsMismatch");
      await refuses(w, () => w.accept("seller", { terms: Array(32).fill(8) }), "TermsMismatch");
    });

    it("[M8] a schedule is accepted only when complete", async () => {
      const w = await h.open("milestone", { accept: false, tranches: 1 });
      await refuses(w, () => w.accept("seller", { milestones: 1 }), "MilestonesNotFullyScheduled");
      await w.createMilestone(1);
      await w.accept();
    });

    it("[M28] an acceptance of one schedule cannot land on a longer one", async () => {
      const w = await h.open("milestone", { accept: false, tranches: 1 });
      const seen = { milestones: 1 };
      await w.createMilestone(1);
      await refuses(w, () => w.accept("seller", seen), "TermsMismatch");
      await w.accept("seller", { milestones: 2 });
    });

    it("[M14] no tranche may fall due before the accepted date", async () => {
      const w = await h.open("milestone", { accept: false, tranches: 1 });
      await refuses(w, () => w.createMilestone(1, w.deadline - 1), "InvalidDeadline");
    });

    it("[M21] deadlines are in the future and at most a year away", async () => {
      const w = await h.open("escrow", { propose: false });
      const now = await h.now();
      await refuses(w, () => w.propose("buyer", now - 1), "InvalidDeadline");
      await refuses(w, () => w.propose("buyer", now + 366 * DAY), "InvalidDeadline");
      await refuses(w, () => w.propose("buyer", now + DAY, -1), "InvalidDeadline");
    });
  });

  describe("a bounty winner who has not accepted", () => {
    async function selected() {
      const w = await funded("bounty");
      await w.select();
      return w;
    }
    it("[M4] cannot deliver", async () => {
      const w = await selected();
      await refuses(w, () => w.complete(), "TermsNotAccepted");
    });
    it("[M17] cannot open a dispute that would block the sponsor's exit", async () => {
      const w = await selected();
      await refuses(w, () => w.dispute("seller"), "TermsNotAccepted");
    });
  });

  describe("disputes opened after a default", () => {
    let single: World, early: World, late: World;
    before(async () => {
      single = await funded("escrow", { deadline: SOON });
      early = await funded("milestone", { deadline: SOON });
      late = await funded("milestone", { deadline: SOON });
      await early.dispute("seller");
      await h.waitPast(late.deadline);
      await late.dispute("seller");
    });

    it("[M25] a defaulting seller cannot block the refund by disputing", async () => {
      await refuses(single, () => single.dispute("seller"), "DeadlinePassed");
      await single.expire();
    });

    it("[M26] a late dispute does not hold tranches that had already expired", async () => {
      await late.expireMilestone(0);
      await late.expireMilestone(1);
      assert.equal((await late.balances()).buyer, AMOUNT);
    });

    it("[M24] a dispute opened in time holds its tranches, even past the date", async () => {
      await refuses(early, () => early.expireMilestone(0), "BadState");
    });
  });

  describe("extensions", () => {
    it("[M15] grace only grows, and only the buyer proposes it", async () => {
      const w = await funded("escrow", { grace: 100 });
      await refuses(w, () => w.proposeExtension(200, "seller"), "NotTheBuyer");
      await refuses(w, () => w.proposeExtension(100), "InvalidDeadline");
      await refuses(w, () => w.proposeExtension(99), "InvalidDeadline");
    });

    it("[M16] the seller accepts exactly the pending proposal, once", async () => {
      const w = await funded();
      await refuses(w, () => w.acceptExtension(1, 100), "TermsMismatch");
      await w.proposeExtension(100);
      await refuses(w, () => w.acceptExtension(1, 100, "buyer"), "NotTheSeller");
      await refuses(w, () => w.acceptExtension(2, 100), "TermsMismatch");
      await refuses(w, () => w.acceptExtension(1, 101), "TermsMismatch");
      await w.acceptExtension(1, 100);
      const terms = await h.escrow.account.agreementTerms.fetch(w.terms, "confirmed");
      assert.deepEqual([terms.version, terms.acceptedVersion, terms.graceSeconds.toNumber()], [2, 2, 100]);
      await refuses(w, () => w.acceptExtension(2, 100), "TermsMismatch");
    });
  });

  describe("after the deadline", () => {
    let late: World, unaccepted: World, open: World, delivered: World, approved: World, disputed: World;
    let graced: World, extended: World, winnerless: World, silent: World, stale: World;

    before(async () => {
      late = await funded("escrow", { deadline: SOON });
      // Expiry is not available one moment early.
      await refuses(late, () => late.expire(), "DeadlineNotReached");
      unaccepted = await h.open("escrow", { deadline: SOON, accept: false });
      open = await h.open("escrow", { deadline: SOON });
      delivered = await funded("escrow", { deadline: SOON });
      await delivered.complete();
      approved = await funded("escrow", { deadline: SOON });
      await approved.complete();
      await approved.approve();
      disputed = await funded("escrow", { deadline: SOON });
      await disputed.dispute("seller");
      graced = await funded("escrow", { deadline: SOON, grace: DAY });
      extended = await funded("escrow", { deadline: SOON });
      await extended.proposeExtension(DAY);
      await extended.acceptExtension(1, DAY);
      stale = await funded("escrow", { deadline: SOON });
      await stale.proposeExtension(DAY);
      winnerless = await funded("bounty", { deadline: SOON });
      silent = await funded("bounty", { deadline: SOON });
      await silent.select();
      await h.waitPast(silent.deadline + 1);
    });

    it("[M2] funding is refused", async () => {
      await refuses(open, () => open.fund(), "DeadlinePassed");
    });

    it("[M3] late delivery is refused", async () => {
      await refuses(late, () => late.complete(), "DeadlinePassed");
      await refuses(unaccepted, () => unaccepted.accept(), "DeadlinePassed");
    });

    it("[M22] an expired obligation cannot be extended back to life", async () => {
      await refuses(open, () => open.proposeExtension(DAY), /BadState|DeadlinePassed/);
      await refuses(stale, () => stale.proposeExtension(2 * DAY), "DeadlinePassed");
    });

    it("[M23] a proposal left pending cannot be accepted after expiry", async () => {
      await refuses(stale, () => stale.acceptExtension(1, DAY), "DeadlinePassed");
    });

    it("[M18] nobody is selected into an expired bounty", async () => {
      await refuses(winnerless, () => winnerless.select(), "DeadlinePassed");
    });

    it("[M11] expiry pays the buyer and nobody else", async () => {
      await refuses(late, () => late.expire("attacker", late.sellerTokens), "DestinationNotOwnedByBuyer");
      await refuses(late, () => late.expire("attacker", late.attackerTokens), "DestinationNotOwnedByBuyer");
    });

    it("[M19] anyone returns the exact principal, exactly once", async () => {
      await late.expire("attacker");
      assert.deepEqual(await late.balances(), { vault: 0n, buyer: AMOUNT, seller: 0n, attacker: 0n });
      assert.equal(await stateOf(late), "refunded");
      await refuses(late, () => late.expire(), "BadState");
      await refuses(late, () => late.expire("buyer"), "BadState");
      await refuses(late, () => late.refund(), "BadState");
    });

    it("[M27] an expiry is not recorded as anyone's voluntary refund", async () => {
      const connection = h.escrow.provider.connection;
      const w = await funded("escrow", { deadline: SOON });
      await h.waitPast(w.deadline);
      const signature = await w.expire("seller");
      const transaction = await connection.getTransaction(signature, {
        commitment: "confirmed",
        maxSupportedTransactionVersion: 0,
      });
      const events = transaction!.meta!.innerInstructions!
        .flatMap((inner: any) => inner.instructions)
        .map((instruction: any) => Buffer.from(anchor.utils.bytes.bs58.decode(instruction.data)).subarray(8))
        .map((data: Buffer) => h.escrow.coder.events.decode(data.toString("base64")))
        .filter(Boolean);
      const refunded = events.find((event: any) => /refundExecuted/i.test(event.name));
      const expired = events.find((event: any) => /obligationExpired/i.test(event.name));
      assert.ok(refunded && expired, "both events");
      assert.equal(refunded.data.refundedBy.toBase58(), PublicKey.default.toBase58());
      assert.equal(expired.data.executedBy.toBase58(), h.wallets.seller.publicKey.toBase58());
    });

    it("[M9] delivered, approved and disputed obligations do not expire", async () => {
      for (const w of [delivered, approved, disputed]) await refuses(w, () => w.expire("buyer"), "BadState");
    });

    it("[M10] grace holds the window open, and so does an accepted extension", async () => {
      for (const w of [graced, extended]) {
        await refuses(w, () => w.expire("buyer"), "DeadlineNotReached");
        await w.complete();
      }
    });

    it("an unclaimed or never-accepted bounty returns to the sponsor", async () => {
      for (const w of [winnerless, silent]) {
        await w.expire("buyer");
        assert.equal((await w.balances()).buyer, AMOUNT);
      }
    });
  });

  describe("tranches", () => {
    let w: World, rejected: World, mixed: World;

    before(async () => {
      w = await funded("milestone", { deadline: SOON, trancheOffsets: [0, DAY] });
      await refuses(w, () => w.expireMilestone(0), "DeadlineNotReached");
      rejected = await funded("milestone", { deadline: SOON });
      await rejected.submitMilestone(0);
      await rejected.rejectMilestone(0);
      mixed = await funded("milestone", { deadline: SOON });
      await mixed.submitMilestone(0);
      await mixed.approveMilestone(0);
      await h.waitPast(mixed.deadline + 1);
    });

    it("[M13] a first submission after its deadline is refused", async () => {
      await refuses(w, () => w.submitMilestone(0), "DeadlinePassed");
      await w.submitMilestone(1);
    });

    it("[M19] each tranche expires on its own date, once", async () => {
      await refuses(w, () => w.expireMilestone(0, "attacker", w.sellerTokens), "DestinationNotOwnedByBuyer");
      await w.expireMilestone(0);
      assert.deepEqual(await w.balances(), { vault: TRANCHE, buyer: TRANCHE, seller: 0n, attacker: 0n });
      assert.equal(await stateOf(w), "funded");
      await refuses(w, () => w.expireMilestone(0), "NotExpirable");
      await refuses(w, () => w.submitMilestone(0), "MilestoneBadState");
      await refuses(w, () => w.expireMilestone(1), "NotExpirable");
    });

    it("[M12] a tranche delivered in time outlives its deadline, even when rejected", async () => {
      // Its time to answer the rejection is days longer than this deadline.
      await refuses(rejected, () => rejected.expireMilestone(0), "DeadlineNotReached");
      await rejected.submitMilestone(0);
      await refuses(rejected, () => rejected.expireMilestone(0), "NotExpirable");
    });

    it("paid and expired tranches close the agreement with nothing left over", async () => {
      await refuses(mixed, () => mixed.expireMilestone(0), "NotExpirable");
      await mixed.expireMilestone(1);
      await mixed.settleMilestone(0);
      assert.deepEqual(await mixed.balances(), { vault: 0n, buyer: TRANCHE, seller: TRANCHE, attacker: 0n });
      assert.equal(await stateOf(mixed), "settled");
    });
  });

  describe("concurrency", () => {
    /** Fires every action at once and returns how many landed. */
    async function race(actions: Array<() => Promise<unknown>>) {
      const results = await Promise.allSettled(actions.map((run) => run()));
      return results.map((r) => r.status === "fulfilled");
    }

    it("concurrent expiries pay once", async () => {
      const w = await funded("escrow", { deadline: SOON });
      await past(w, 1);
      const landed = await race([() => w.expire("buyer"), () => w.expire("seller"), () => w.expire("attacker")]);
      assert.equal(landed.filter(Boolean).length, 1);
      assert.equal((await w.balances()).buyer, AMOUNT);
    });

    it("delivery racing expiry at the boundary has exactly one outcome", async () => {
      const w = await funded("escrow", { deadline: SOON });
      await h.waitPast(w.deadline - 1);
      for (let attempt = 0; attempt < 12; attempt++) {
        const [delivered, expired] = await race([() => w.complete(), () => w.expire()]);
        assert.ok(!(delivered && expired), "both delivery and expiry landed");
        if (delivered || expired) {
          const state = await stateOf(w);
          assert.equal(state, delivered ? "completed" : "refunded");
          assert.equal((await w.balances()).vault, delivered ? AMOUNT : 0n);
          return;
        }
      }
      assert.fail("neither side ever landed");
    });

    it("concurrent payouts and refunds move the money once", async () => {
      const w = await funded();
      await w.complete();
      await w.approve();
      const landed = await race([() => w.settle("seller"), () => w.settle("buyer"), () => w.refund()]);
      assert.equal(landed.filter(Boolean).length, 1);
      const balances = await w.balances();
      assert.equal(balances.vault, 0n);
      assert.equal(balances.buyer + balances.seller, AMOUNT);
    });

    it("approval racing a dispute leaves one consistent state", async () => {
      const w = await funded();
      await w.complete();
      const [approved, disputed] = await race([() => w.approve(), () => w.dispute("seller")]);
      assert.equal(Number(approved) + Number(disputed), 1);
      assert.equal(await stateOf(w), approved ? "approved" : "disputed");
      assert.equal((await w.balances()).vault, AMOUNT);
    });
  });

  /**
   * LB-02C. These record what the protocol does under each adversary, including
   * the outcomes that are still unfavourable and await a founder decision.
   */
  describe("economic adversaries", () => {
    let silent: World, fraud: World, staller: World, lastSecond: World, abuser: World;

    before(async () => {
      silent = await funded("escrow", { deadline: SOON, review: 1 });
      await silent.complete();
      fraud = await funded("escrow", { deadline: SOON });
      await fraud.complete(); // evidence of nothing the buyer asked for
      staller = await funded("milestone", { deadline: SOON });
      await staller.submitMilestone(0); // evidence that does not match the work
      lastSecond = await funded("escrow", { deadline: SOON });
      abuser = await funded("escrow", { deadline: SOON });
      await h.waitPast(lastSecond.deadline - 4);
      await lastSecond.complete();
      await abuser.dispute("seller");
      await h.waitPast(abuser.deadline + 1);
    });

    it("buyer silence after timely delivery: funds stay locked, nobody can take them (RESIDUAL)", async () => {
      await refuses(silent, () => silent.expire("buyer"), "BadState");
      await refuses(silent, () => silent.settle("seller"), "SettlementNotApproved");
      // The only exits without the buyer: the seller gives the money back, or a dispute.
      await silent.dispute("seller");
      assert.equal((await silent.balances()).vault, AMOUNT);
    });

    it("a fraudulent delivery claim blocks expiry but takes nothing (RESIDUAL)", async () => {
      await refuses(fraud, () => fraud.expire("buyer"), "BadState");
      await refuses(fraud, () => fraud.settle("seller"), "SettlementNotApproved");
    });

    it("a worthless submission locks only its own tranche (RESIDUAL)", async () => {
      await refuses(staller, () => staller.expireMilestone(0), "NotExpirable");
      await staller.expireMilestone(1);
      assert.equal((await staller.balances()).buyer, TRANCHE);
    });

    it("a delivery seconds before the deadline counts, and the buyer may still refuse to pay", async () => {
      await refuses(lastSecond, () => lastSecond.expire("buyer"), "BadState");
    });

    it("a dispute opened on undelivered work blocks expiry (RESIDUAL)", async () => {
      await refuses(abuser, () => abuser.expire("buyer"), "BadState");
      assert.equal((await abuser.balances()).vault, AMOUNT);
    });

    it("needs no operator: expiry is an ordinary signed transaction from any wallet", async () => {
      const w = await funded("escrow", { deadline: SOON });
      await h.waitPast(w.deadline + 5); // a keeper that was down changes nothing
      await w.expire("seller");
      assert.equal((await w.balances()).buyer, AMOUNT);
    });

    it("evidence revoked after approval removes the citation, not the payment", async () => {
      const w = await funded();
      await w.submitProof();
      await w.approveProof(0);
      await w.complete(0);
      await w.approve("buyer", { cite: 0 });
      await w.revoke(0);
      await w.settle("seller");
      assert.equal((await w.balances()).seller, AMOUNT);
      assert.equal((await w.account()).settlementProof.toBase58(), PublicKey.default.toBase58());
    });
  });
});
