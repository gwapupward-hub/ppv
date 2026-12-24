/**
 * LB-05: the signed division of a dispute, the limit on redeliveries, and the
 * pause on new business.
 *
 * Runs in process so the windows are really waited out. [Dn] tags name the
 * guard each test protects; mutation qualification removes a guard and expects
 * its test to fail.
 */
import * as anchor from "@coral-xyz/anchor";
import { Keypair, PublicKey } from "@solana/web3.js";
import assert from "node:assert/strict";
import { svmChain } from "../harness/litesvm";
import { AMOUNT, DAY, errorCode, harness, MIN_REVIEW, REDELIVERY, TRANCHE, type Kind, type Options, type World } from "../harness/world";

const MIN_WINDOW = 3 * DAY;
const MAX_PAUSE = 3 * DAY;

function suite() {
  const chain = svmChain();
  const h = harness(chain);
  const at = (time: number) => chain.setTime(time);
  async function refusal(run: () => Promise<unknown>, code: string) {
    await assert.rejects(run(), (error) => (assert.equal(errorCode(error), code, String(error)), true));
  }
  async function refuses(world: World, run: () => Promise<unknown>, code: string) {
    const before = await world.observe();
    await refusal(run, code);
    assert.equal(await world.observe(), before, "a refused action changed state");
  }
  async function funded(kind: Kind = "escrow", options: Options = {}) {
    const w = await h.open(kind, options);
    await w.fund();
    return w;
  }
  const stateOf = async (w: World) => Object.keys((await w.account()).state)[0];
  const trancheState = async (w: World, i: number) =>
    Object.keys((await h.escrow.account.milestone.fetch(w.milestone(i))).state)[0];
  const holds = async (w: World, seller: bigint, buyer: bigint) =>
    assert.deepEqual(await w.balances(), { vault: AMOUNT - seller - buyer, buyer, seller, attacker: 0n });
  const eventsOf = async (signature: string): Promise<Array<{ name: string; data: any }>> =>
    ((await chain.connection.getTransaction(signature)) as any).meta.innerInstructions
      .flatMap((inner: any) => inner.instructions)
      .map((ix: any) => Buffer.from(anchor.utils.bytes.bs58.decode(ix.data)).subarray(8))
      .map((data: Buffer) => h.escrow.coder.events.decode(data.toString("base64")))
      .filter(Boolean);
  return { chain, h, at, refusal, refuses, funded, stateOf, trancheState, holds, eventsOf };
}

describe("LB-05 a dispute both parties divide", () => {
  const { h, at, refuses, funded, stateOf, holds, eventsOf } = suite();
  before(h.setup);
  const disputed = async (kind: Kind = "escrow", options: Options = {}) => {
    const w = await funded(kind, options);
    if (kind === "milestone") {
      await w.submitMilestone(0);
      await w.dispute("buyer", 0);
    } else {
      await w.complete();
      await w.dispute("buyer");
    }
    return w;
  };
  const SELLER = (AMOUNT * 3n) / 4n;
  const BUYER = AMOUNT - SELLER;

  it("pays each side what both signed, empties the vault and ends the agreement", async () => {
    for (const release of [false, true]) {
      const w = await disputed("escrow", { release });
      const events = await eventsOf(await w.split(BUYER, SELLER));
      await holds(w, SELLER, BUYER);
      assert.equal(await stateOf(w), "settled");
      const account = await w.account();
      assert.deepEqual([account.settledTotal.toString(), account.expiredTotal.toString()], [`${SELLER}`, `${BUYER}`]);
      const named = (name: RegExp) => events.find((e) => name.test(e.name))!.data;
      const [split, refund, settlement] = [/disputeSplit/i, /refundExecuted/i, /settlementExecuted/i].map(named);
      assert.deepEqual([split.buyerAmount.toString(), split.sellerAmount.toString()], [`${BUYER}`, `${SELLER}`]);
      assert.equal(split.openedBy.toBase58(), h.wallets.buyer.publicKey.toBase58());
      // One transition, carried by the second payment.
      assert.deepEqual([refund.previousState, refund.newState].map((s) => Object.keys(s)[0]), ["disputed", "disputed"]);
      assert.deepEqual([settlement.previousState, settlement.newState].map((s) => Object.keys(s)[0]), ["disputed", "settled"]);
      assert.deepEqual([refund.amount.toString(), settlement.amount.toString()], [`${BUYER}`, `${SELLER}`]);
    }
  });

  it("[D1] needs the buyer and the seller of this agreement, each in its own place", async () => {
    const w = await disputed();
    await refuses(w, () => w.split(BUYER, SELLER, { seller: "attacker" }), "NotTheSeller");
    await refuses(w, () => w.split(BUYER, SELLER, { buyer: "attacker" }), "NotTheBuyer");
    await refuses(w, () => w.split(BUYER, SELLER, { buyer: "seller", seller: "buyer" }), "NotTheBuyer");
    await refuses(w, () => w.split(BUYER, SELLER, { seller: "buyer" }), "NotTheSeller");
  });

  it("[D2] both signatures are required by the runtime, not only by the client", async () => {
    const w = await disputed();
    for (const missing of ["buyer", "seller"] as const) {
      const ix = await h.escrow.methods
        .splitDispute(new anchor.BN(BUYER.toString()), new anchor.BN(SELLER.toString()))
        .accounts({
          buyer: h.wallets.buyer.publicKey, seller: h.wallets.seller.publicKey, agreement: w.agreement,
          mint: (await w.account()).mint, vault: w.vault, buyerTokenAccount: w.buyerTokens, sellerTokenAccount: w.sellerTokens,
        })
        .instruction();
      ix.keys.find((k: any) => k.pubkey.equals(h.wallets[missing].publicKey)).isSigner = false;
      const present = h.wallets[missing === "buyer" ? "seller" : "buyer"];
      const provider = h.escrow.provider as anchor.AnchorProvider;
      await refuses(w, () => provider.sendAndConfirm(new anchor.web3.Transaction().add(ix), [present]).catch((e) => {
        throw anchor.translateError(e, anchor.parseIdlErrors(h.escrow.idl));
      }), "AccountNotSigner");
    }
  });

  it("[D3] works only while the agreement is disputed", async () => {
    const w = await funded();
    await refuses(w, () => w.split(BUYER, SELLER), "BadState");
    await w.complete();
    await refuses(w, () => w.split(BUYER, SELLER), "BadState");
    const approved = await funded();
    await approved.complete();
    await approved.approve();
    await refuses(approved, () => approved.split(BUYER, SELLER), "BadState");
  });

  it("[D4] divides exactly what is left, no more and no less", async () => {
    const w = await disputed();
    for (const [buyer, seller] of [[BUYER, SELLER - 1n], [BUYER, SELLER + 1n], [AMOUNT, AMOUNT], [2n ** 64n - 1n, AMOUNT + 1n]] as const) {
      await refuses(w, () => w.split(buyer, seller), "SplitMismatch");
    }
  });

  it("[D5] a side that gets nothing is a concession, which has its own instruction", async () => {
    const w = await disputed();
    await refuses(w, () => w.split(0n, AMOUNT), "SplitMismatch");
    await refuses(w, () => w.split(AMOUNT, 0n), "SplitMismatch");
  });

  it("[D6] each share goes to an account its owner holds", async () => {
    const w = await disputed();
    await refuses(w, () => w.split(BUYER, SELLER, { toBuyer: w.attackerTokens }), "DestinationNotOwnedByBuyer");
    await refuses(w, () => w.split(BUYER, SELLER, { toSeller: w.attackerTokens }), "DestinationNotOwnedBySeller");
    await refuses(w, () => w.split(BUYER, SELLER, { toBuyer: w.sellerTokens }), "DestinationNotOwnedByBuyer");
    await refuses(w, () => w.split(BUYER, SELLER, { toSeller: w.buyerTokens }), "DestinationNotOwnedBySeller");
    await w.split(BUYER, SELLER, { toBuyer: w.buyerCanonical, toSeller: w.sellerCanonical });
  });

  it("[D7] happens once, and nothing follows it", async () => {
    const w = await disputed();
    await w.split(BUYER, SELLER);
    await refuses(w, () => w.split(BUYER, SELLER), "BadState");
    await refuses(w, () => w.concede("buyer"), "BadState");
    await refuses(w, () => w.concede("seller"), "BadState");
    await refuses(w, () => w.refund(), "BadState");
    const m = await disputed("milestone");
    await m.split(BUYER, SELLER);
    at(m.deadline + 60 * DAY);
    await refuses(m, () => m.expireMilestone(1), "BadState");
    await refuses(m, () => m.settleMilestone(0), "BadState");
    await holds(m, SELLER, BUYER);
  });

  it("[D8] a division signed before a tranche was paid does not divide what is left after", async () => {
    const m = await funded("milestone");
    await m.submitMilestone(0);
    await m.approveMilestone(0);
    await m.submitMilestone(1);
    await m.dispute("buyer", 1);
    await m.settleMilestone(0);
    await refuses(m, () => m.split(BUYER, SELLER), "SplitMismatch");
    await m.split(TRANCHE / 2n, TRANCHE / 2n);
    await holds(m, TRANCHE + TRANCHE / 2n, TRANCHE / 2n);
  });

  it("a division includes approved money nobody paid out yet, so clients must pay it first", async () => {
    const m = await funded("milestone");
    await m.submitMilestone(0);
    await m.approveMilestone(0);
    await m.submitMilestone(1);
    await m.dispute("buyer", 1);
    // The seller signs away part of a tranche the buyer had already approved.
    await m.split(TRANCHE + TRANCHE / 2n, TRANCHE / 2n);
    await holds(m, TRANCHE / 2n, TRANCHE + TRANCHE / 2n);
    await refuses(m, () => m.settleMilestone(0), "BadState");
  });

  it("a bounty nobody was chosen for cannot reach a division", async () => {
    const w = await h.open("bounty");
    await refuses(w, () => w.split(BUYER, SELLER), "DestinationNotOwnedBySeller");
  });
});

describe("LB-05 the limit on redeliveries", () => {
  const { h, at, refuses, funded, stateOf, trancheState, holds, eventsOf } = suite();
  before(h.setup);
  const rejected = async (options: Options = {}) => {
    const w = await funded("milestone", options);
    await w.submitMilestone(0);
    await w.rejectMilestone(0);
    return { w, end: (await h.now()) + w.redelivery.seconds };
  };

  it("[D9] is part of what the seller accepts", async () => {
    const w = await h.open("milestone", { accept: false });
    await refuses(w, () => w.accept("seller", { redelivery: { ...REDELIVERY, count: 1 } }), "TermsMismatch");
    await refuses(w, () => w.accept("seller", { redelivery: { ...REDELIVERY, seconds: REDELIVERY.seconds + 1 } }), "TermsMismatch");
    await w.accept();
  });

  it("[D10] is required for tranches, within bounds, and refused anywhere else", async () => {
    const propose = (w: World, limit: typeof REDELIVERY) => () => w.propose("buyer", w.deadline, 0, MIN_REVIEW, "manual", limit);
    const m = await h.open("milestone", { propose: false });
    for (const limit of [
      { seconds: 0, count: 0 },
      { seconds: MIN_WINDOW - 1, count: 2 },
      { seconds: 366 * DAY, count: 2 },
      { seconds: MIN_WINDOW, count: 11 },
    ]) {
      await refuses(m, propose(m, limit), "InvalidRedeliveryLimit");
    }
    await propose(m, { seconds: MIN_WINDOW, count: 0 })();
    for (const kind of ["escrow", "bounty"] as const) {
      const w = await h.open(kind, { propose: false });
      await refuses(w, propose(w, REDELIVERY), "InvalidRedeliveryLimit");
    }
  });

  it("[D11] a tranche is delivered again at most as often as agreed", async () => {
    const { w } = await rejected();
    for (let i = 0; i < REDELIVERY.count; i++) {
      await w.submitMilestone(0);
      await w.rejectMilestone(0);
    }
    await refuses(w, () => w.submitMilestone(0), "RedeliveriesUsedUp");
    const none = await rejected({ redelivery: { seconds: MIN_WINDOW, count: 0 } });
    await refuses(none.w, () => none.w.submitMilestone(0), "RedeliveriesUsedUp");
  });

  it("[D12] the seller has until the last second to deliver again, and not one more", async () => {
    const intime = await rejected();
    const late = await rejected();
    at(late.end);
    await intime.w.submitMilestone(0);
    at(late.end + 1);
    await refuses(late.w, () => late.w.submitMilestone(0), "RedeliveryWindowClosed");
  });

  it("[D13] the tranche returns to the buyer after that, never before, and once", async () => {
    const { w, end } = await rejected();
    at(end);
    await refuses(w, () => w.expireMilestone(0), "DeadlineNotReached");
    at(end + 1);
    const events = await eventsOf(await w.expireMilestone(0));
    const expired = events.find((e) => /obligationExpired/i.test(e.name))!.data;
    assert.equal(expired.deliveries, 1, "the event says it was delivered");
    assert.equal(expired.effectiveDeadline.toNumber(), end);
    await holds(w, 0n, TRANCHE);
    await refuses(w, () => w.expireMilestone(0), "NotExpirable");
    // The other tranche still has its own date, and its own kind of ending.
    const other = await eventsOf(await (at(Math.max(end, w.deadline) + 1), w.expireMilestone(1)));
    assert.equal(other.find((e) => /obligationExpired/i.test(e.name))!.data.deliveries, 0);
    assert.equal(await stateOf(w), "refunded");
  });

  it("[D14] a delivery the buyer has not answered never returns this way", async () => {
    const { w, end } = await rejected();
    await w.submitMilestone(0);
    at(end + 365 * DAY);
    await refuses(w, () => w.expireMilestone(0), "NotExpirable");
    await w.approveMilestone(0);
    await refuses(w, () => w.expireMilestone(0), "NotExpirable");
    await w.settleMilestone(0);
  });

  it("[D15] each rejection starts its own window", async () => {
    const { w, end } = await rejected({ review: 30 * DAY });
    at(end - 100);
    await w.submitMilestone(0);
    // The buyer takes its time; the seller still gets all of its own.
    const again = end + w.redelivery.seconds - 200;
    at(again);
    await w.rejectMilestone(0);
    at(again + w.redelivery.seconds);
    await refuses(w, () => w.expireMilestone(0), "DeadlineNotReached");
    at(again + w.redelivery.seconds + 1);
    await w.expireMilestone(0);
  });

  for (const release of [true, false]) {
    it(`[D16] a dispute opened within the window keeps the money in the vault (${release ? "release" : "manual"})`, async () => {
      const { w, end } = await rejected({ release });
      // Even when no redelivery is left, which is when the seller needs it.
      const spent = await rejected({ release, redelivery: { seconds: REDELIVERY.seconds, count: 0 } });
      at(end);
      await w.dispute("seller", 0);
      await spent.w.dispute("seller", 0);
      at(end + 365 * DAY);
      await refuses(w, () => w.expireMilestone(0), "BadState");
      await refuses(spent.w, () => spent.w.expireMilestone(0), "BadState");
      await w.split(TRANCHE, TRANCHE);
      await holds(w, TRANCHE, TRANCHE);
    });
  }

  it("[D17] a lapsed tranche is no longer a reason to hold the others", async () => {
    const { w, end } = await rejected({ release: true, deadline: 30 * DAY });
    at(end + 1);
    await refuses(w, () => w.dispute("seller", 0), "RedeliveryWindowClosed");
    await refuses(w, () => w.dispute("buyer", 0), "RedeliveryWindowClosed");
    await w.expireMilestone(0);
  });

  it("[D18] a dispute opened too late does not take the lapsed tranche back from the buyer", async () => {
    const { w, end } = await rejected({ deadline: 30 * DAY });
    at(end + 1);
    await w.dispute("seller");
    await w.expireMilestone(0);
    await holds(w, 0n, TRANCHE);
    assert.equal(await stateOf(w), "disputed");
    await w.split(TRANCHE / 2n, TRANCHE / 2n);
    assert.equal(await trancheState(w, 0), "expired");
  });

  for (const release of [false, true]) {
    it(`[D25] a rejection after the review never returns the tranche (${release ? "evidence refused in time" : "manual"})`, async () => {
      const review = 5 * DAY;
      const late = async (after: number) => {
        const m = await funded("milestone", { release, review });
        await m.submitMilestone(0);
        if (release) await m.rejectProof(0);
        at((await h.now()) + review + after);
        await (release ? m.rejectMilestone(0, undefined, 0) : m.rejectMilestone(0));
        return m;
      };
      const intime = await late(0);
      const [again, contested] = [await late(1), await late(5 * 365 * DAY)];
      at((await h.now()) + 5 * 365 * DAY);
      await intime.expireMilestone(0);
      for (const m of [again, contested]) await refuses(m, () => m.expireMilestone(0), "NotExpirable");
      // The seller keeps every way to answer, however long it takes.
      await contested.dispute("seller", release ? 0 : null);
      await contested.split(TRANCHE, TRANCHE);
      const markedLate = async () => (await h.escrow.account.milestone.fetch(again.milestone(0), "confirmed")).rejectedLate;
      assert.equal(await markedLate(), true);
      await again.submitMilestone(0);
      assert.equal(await markedLate(), false, "the mark belongs to the rejection that was answered");
      // An answer in time starts the ordinary window again.
      await again.rejectMilestone(0);
      at((await h.now()) + again.redelivery.seconds + 1);
      await refuses(again, () => again.submitMilestone(0), "RedeliveryWindowClosed");
      await again.expireMilestone(0);
    });
  }

  for (const release of [true, false]) {
    const policy = release ? "release" : "manual";
    const review = 5 * DAY;
    /** Evidence withdrawn `when` seconds from the review's last one, and the clock now past the review. */
    const withdrawn = async (when: number, options: Options = {}) => {
      const w = await funded("milestone", { release, review, deadline: 60 * DAY, ...options });
      await w.submitMilestone(0);
      const due = (await h.now()) + review;
      if (when > -review) at(due + when);
      await w.revoke(0);
      at(Math.max(due + 1, await h.now()));
      return w;
    };

    it(`[D26] evidence the seller withdrew keeps the refund clock, whenever it did so (${policy})`, async () => {
      for (const when of [-review, 0, 1, 300 * DAY]) {
        const w = await withdrawn(when);
        await w.rejectMilestone(0, undefined, 0);
        const end = (await h.now()) + w.redelivery.seconds;
        // The seller still has all of its window, to the last second.
        at(end);
        await refuses(w, () => w.expireMilestone(0), "DeadlineNotReached");
        at(end + 1);
        await refuses(w, () => w.submitMilestone(0), "RedeliveryWindowClosed");
        await w.expireMilestone(0);
        await holds(w, 0n, TRANCHE);
      }
    });

    it(`[D26] the seller may answer such a rejection by delivering again or by a dispute (${policy})`, async () => {
      const again = await withdrawn(1);
      await again.rejectMilestone(0, undefined, 0);
      const contested = await withdrawn(1);
      await contested.rejectMilestone(0, undefined, 0);
      await again.submitMilestone(0);
      await again.approveMilestone(0);
      await again.settleMilestone(0);
      await holds(again, TRANCHE, 0n);
      at((await h.now()) + contested.redelivery.seconds);
      await contested.dispute("seller", release ? 0 : null);
      at((await h.now()) + 365 * DAY);
      await refuses(contested, () => contested.expireMilestone(0), "BadState");
      await contested.split(TRANCHE, TRANCHE);
    });

    it(`[D26] withdrawing again and again cannot postpone the refund beyond the agreed redeliveries (${policy})`, async () => {
      const w = await withdrawn(1);
      await w.rejectMilestone(0, undefined, 0);
      for (let delivery = 1; delivery <= REDELIVERY.count; delivery++) {
        const evidence = Number((await w.account()).proofCount);
        await w.submitMilestone(0);
        await w.revoke(evidence);
        at((await h.now()) + review + 1);
        await w.rejectMilestone(0, undefined, evidence);
        // A rejection is answered once: rejecting again cannot move the clock either.
        await refuses(w, () => w.rejectMilestone(0, undefined, evidence), "MilestoneBadState");
      }
      const end = (await h.now()) + w.redelivery.seconds;
      await refuses(w, () => w.submitMilestone(0), "RedeliveriesUsedUp");
      at(end + 1);
      await w.expireMilestone(0);
      await holds(w, 0n, TRANCHE);
    });

    it(`[D26] only this delivery's own withdrawn evidence counts (${policy})`, async () => {
      // Evidence 0 belongs to a delivery already answered, 1 to this one, 2 to the other tranche.
      const w = await funded("milestone", { release, review, deadline: 60 * DAY });
      await w.submitMilestone(0);
      await w.revoke(0);
      await w.rejectMilestone(0);
      await w.submitMilestone(0);
      await w.submitMilestone(1);
      await w.revoke(2);
      at((await h.now()) + review + 1);
      for (const other of [0, 2]) await refuses(w, () => w.rejectMilestone(0, undefined, other), "EvidenceMismatch");
      const standing = () => w.rejectMilestone(0, undefined, 1);
      if (release) return refuses(w, standing, "ReviewEnded");
      // Evidence that still stands: the buyer was simply late (FD-LB-24).
      await standing();
      at((await h.now()) + 365 * DAY);
      await refuses(w, () => w.expireMilestone(0), "NotExpirable");
    });

    it(`[D26] another record's withdrawal cannot stand in for the evidence's own (${policy})`, async () => {
      const w = await funded("milestone", { release, review, deadline: 60 * DAY });
      await w.submitMilestone(0);
      await w.submitMilestone(1);
      await w.revoke(1);
      at((await h.now()) + review + 1);
      const builder = h.escrow.methods.rejectMilestone(1).accountsPartial({
        signer: h.wallets.buyer.publicKey, agreement: w.agreement, milestone: w.milestone(0), evidence: w.proof(0), coreProof: w.coreProof(1),
      });
      await refuses(w, () => builder.signers([h.wallets.buyer]).rpc(), "CoreProofMismatch");
    });
  }

  it("[D26] half of the evidence is refused, not taken for a late rejection", async () => {
    const w = await funded("milestone", { review: 5 * DAY });
    await w.submitMilestone(0);
    await w.revoke(0);
    at((await h.now()) + 5 * DAY + 1);
    const showing = (evidence: PublicKey | null, coreProof: PublicKey | null) => () =>
      h.escrow.methods
        .rejectMilestone(1)
        .accountsPartial({ signer: h.wallets.buyer.publicKey, agreement: w.agreement, milestone: w.milestone(0), evidence, coreProof })
        .signers([h.wallets.buyer])
        .rpc();
    await refuses(w, showing(w.proof(0), null), "CoreProofRequired");
    await refuses(w, showing(null, w.coreProof(0)), "EvidenceRequired");
  });

  it("[D25] refusing the evidence in time does not make up for rejecting the tranche late", async () => {
    // Refused by the buyer, not withdrawn by the seller: FD-LB-24, not FD-LB-25.
    const w = await funded("milestone", { release: true, review: 5 * DAY, deadline: 60 * DAY });
    await w.submitMilestone(0);
    await w.rejectProof(0);
    at((await h.now()) + 5 * DAY + 1);
    await w.rejectMilestone(0, undefined, 0);
    at((await h.now()) + 365 * DAY);
    await refuses(w, () => w.expireMilestone(0), "NotExpirable");
    // Still a reason to dispute, but not to hold a tranche that had lapsed before.
    await w.dispute("seller", 0);
    await w.expireMilestone(1);
  });

  it("[D27] tranches need a review of at least 72 hours, whatever the policy", async () => {
    for (const release of [false, true]) {
      const w = await h.open("milestone", { propose: false, release });
      for (const review of [0, 1, MIN_REVIEW - 1]) {
        await refuses(w, () => w.propose("buyer", w.deadline, 0, review), "ReviewTooShort");
      }
      await w.propose("buyer", w.deadline, 0, MIN_REVIEW);
    }
    // An agreement without tranches and without a release has no refund clock to protect.
    for (const kind of ["escrow", "bounty"] as const) {
      const w = await h.open(kind, { propose: false });
      await w.propose("buyer", w.deadline, 0, 0);
    }
  });

  it("the review is a limit on silence, not a waiting time: a buyer may approve at once", async () => {
    for (const release of [false, true]) {
      const w = await funded("milestone", { release });
      const start = await h.now();
      for (const i of [0, 1]) {
        await w.submitMilestone(i);
        await w.approveMilestone(i);
        await w.settleMilestone(i);
      }
      assert.equal(await h.now(), start, "no time passed");
      await holds(w, AMOUNT, 0n);
    }
  });

  it("the seller can still give the tranche back at once", async () => {
    const { w } = await rejected();
    await w.refund();
    await holds(w, 0n, AMOUNT);
  });
});

describe("LB-05 who may name the pause key", () => {
  const { chain, h, refusal, funded, eventsOf } = suite();
  const { pause } = h;
  const { upgrade, pauser } = pause.governance;
  before(async () => {
    await h.setup();
    chain.connection.setUpgradeAuthority(h.escrow.programId, upgrade.publicKey);
  });

  it("[D19] only the upgrade authority names the pause key, and never itself", async () => {
    // Before anyone does, the program works and nothing can be paused.
    await funded();
    await refusal(() => pause.start(60), "AccountNotInitialized");
    await refusal(() => pause.create(pauser.publicKey, h.wallets.attacker), "NotTheUpgradeAuthority");
    await refusal(() => pause.create(upgrade.publicKey), "InvalidPauseAuthority");
    await refusal(() => pause.create(PublicKey.default), "InvalidPauseAuthority");
    const events = await eventsOf(await pause.create());
    assert.equal(events[0]!.data.authority.toBase58(), pauser.publicKey.toBase58());
    await assert.rejects(pause.create(), /already in use/, "it is created once");
    await refusal(() => pause.setAuthority(h.wallets.attacker.publicKey, h.wallets.attacker), "NotTheUpgradeAuthority");
    await refusal(() => pause.setAuthority(pauser.publicKey, pauser), "NotTheUpgradeAuthority");
    await refusal(() => pause.setAuthority(upgrade.publicKey), "InvalidPauseAuthority");
    await refusal(() => pause.setAuthority(PublicKey.default), "InvalidPauseAuthority");
    await funded();
  });
});

describe("LB-05 the pause on new business", () => {
  const { chain, h, at, refusal, refuses, funded, holds, eventsOf } = suite();
  const { pause } = h;
  const { upgrade, pauser } = pause.governance;
  before(async () => {
    await h.setup();
    chain.connection.setUpgradeAuthority(h.escrow.programId, upgrade.publicKey);
    await pause.create();
  });
  /** Each test runs alone too: no pause running, none cooling down. */
  beforeEach(async () => at(Math.max(await h.now(), await pause.until()) + MAX_PAUSE + 1));

  it("[D20] only the pause key pauses, for at most 72 hours", async () => {
    await refusal(() => pause.start(60, h.wallets.attacker), "NotThePauseAuthority");
    await refusal(() => pause.start(60, upgrade), "NotThePauseAuthority");
    for (const seconds of [-1, 0, MAX_PAUSE + 1]) await refusal(() => pause.start(seconds), "InvalidPause");
  });

  it("[D21] refuses new agreements and deposits, to the last second, and then ends by itself", async () => {
    const waiting = await h.open("escrow", { deadline: 90 * DAY });
    const tranches = await h.open("milestone", { deadline: 90 * DAY });
    const events = await eventsOf(await pause.start(MAX_PAUSE));
    const until = await pause.until();
    assert.equal(until, (await h.now()) + MAX_PAUSE);
    assert.equal(events[0]!.data.pausedUntil.toNumber(), until);
    for (const time of [await h.now(), until]) {
      at(time);
      for (const kind of ["escrow", "bounty", "milestone"] as const) await refusal(() => h.open(kind), "IngressPaused");
      await refuses(waiting, () => waiting.fund(), "IngressPaused");
      await refuses(tranches, () => tranches.fund(), "IngressPaused");
    }
    at(until + 1);
    await waiting.fund();
    await tranches.fund();
    await funded();
  });

  it("[D22] cannot be extended or chained, not even by a new key", async () => {
    await pause.start(MAX_PAUSE);
    const until = await pause.until();
    const next = Keypair.generate();
    await refusal(() => pause.start(1), "PauseCoolingDown");
    await pause.setAuthority(next.publicKey);
    assert.equal(await pause.until(), until, "naming a key changes no pause");
    await refusal(() => pause.start(1), "NotThePauseAuthority");
    await refusal(() => pause.start(1, next), "PauseCoolingDown");
    at(until + MAX_PAUSE);
    await refusal(() => pause.start(1, next), "PauseCoolingDown");
    at(until + MAX_PAUSE + 1);
    await pause.start(1, next);
    await refusal(() => pause.start(1, next), "PauseCoolingDown");
    await pause.setAuthority(pauser.publicKey);
  });

  it("[D23] the pause cannot be avoided by passing another account in its place", async () => {
    const w = await h.open("escrow", { deadline: 90 * DAY });
    await pause.start(MAX_PAUSE);
    for (const fake of [PublicKey.default, Keypair.generate().publicKey, h.escrow.programId, w.agreement]) {
      const builder = h.escrow.methods.fund().accountsPartial({
        buyer: h.wallets.buyer.publicKey, agreement: w.agreement, mint: (await w.account()).mint, vault: w.vault,
        funderTokenAccount: w.buyerTokens, pause: fake,
      });
      await refuses(w, () => builder.signers([h.wallets.buyer]).rpc(), "ConstraintSeeds");
    }
  });

  it("[D24] every way out of an existing agreement stays open", async () => {
    const long = { deadline: 90 * DAY };
    const pays = await funded("escrow", long);
    const refunds = await funded("escrow", long);
    const concedes = await funded("escrow", long);
    const divides = await funded("escrow", long);
    const releases = await funded("escrow", { ...long, release: true });
    const tranches = await funded("milestone", { ...long, release: true });
    const abandoned = await h.open("escrow", long);
    const lapsing = await funded("escrow", { deadline: 60 });
    const bounty = await funded("bounty", long);
    await releases.complete();
    await tranches.submitMilestone(0);
    await tranches.submitMilestone(1);
    await tranches.rejectMilestone(1);
    const soon = (await h.now()) + releases.review - 100;
    at(soon);
    await pause.start(MAX_PAUSE);

    await pays.complete();
    await pays.approve();
    await pays.settle();
    await holds(pays, AMOUNT, 0n);
    await refunds.refund();
    await holds(refunds, 0n, AMOUNT);
    for (const w of [concedes, divides]) {
      await w.complete();
      await w.dispute("buyer");
    }
    await concedes.concede("seller");
    await divides.split(TRANCHE, TRANCHE);
    await holds(divides, TRANCHE, TRANCHE);
    await lapsing.expire();
    await holds(lapsing, 0n, AMOUNT);
    await bounty.select();
    await bounty.refund();
    await h.escrow.methods.cancel().accounts({ creator: h.wallets.buyer.publicKey, agreement: abandoned.agreement }).signers([h.wallets.buyer]).rpc();
    await tranches.submitMilestone(1);
    at(soon + 200);
    await releases.release();
    await holds(releases, AMOUNT, 0n);
    await tranches.releaseMilestone(0, 0);
    await tranches.approveMilestone(1);
    await tranches.settleMilestone(1);
    await holds(tranches, AMOUNT, 0n);
    await refusal(() => h.open("escrow"), "IngressPaused");
  });
});
