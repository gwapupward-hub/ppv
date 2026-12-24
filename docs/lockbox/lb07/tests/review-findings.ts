/** Throwaway proofs of concept by the separate-context reviewer. */
import * as anchor from "@coral-xyz/anchor";
import assert from "node:assert/strict";
import { svmChain } from "../harness/litesvm";
import { address } from "@solana/kit";
import { AMOUNT, DAY, errorCode, harness, MIN_REVIEW, TRANCHE, type World } from "../harness/world";

const YEARS = 5 * 365 * DAY;
describe("REVIEW PoC", () => {
  const chain = svmChain();
  const h = harness(chain);
  before(h.setup);
  const at = (t: number) => chain.setTime(t);
  const code = async (p: Promise<unknown>) => p.then(() => "OK", (e) => errorCode(e) ?? (e as Error).message.slice(0, 160));
  const provider = h.escrow.provider as anchor.AnchorProvider;
  const { BN } = anchor;
  const pda = (p: any, ...s: Buffer[]) => anchor.web3.PublicKey.findProgramAddressSync(s, p)[0];
  const u32 = (n: number) => { const b = Buffer.alloc(4); b.writeUInt32LE(n); return b; };
  const proofIx = (w: World, i: number, by: "buyer" | "seller") =>
    h.escrow.methods.submitProof(Array(32).fill(9), Array(32).fill(0)).accounts({
      submitter: h.wallets[by].publicKey, agreement: w.agreement, proof: w.proof(i), coreProof: w.coreProof(i, by),
      coreEventAuthority: pda(h.core?.programId ?? new anchor.web3.PublicKey("9cWE41ZDNQChvFrRoVuPQDeoVLg46ACTiZRCZaBZzfwU"), Buffer.from("__event_authority")),
      ppvCoreProgram: new anchor.web3.PublicKey("9cWE41ZDNQChvFrRoVuPQDeoVLg46ACTiZRCZaBZzfwU"),
      systemProgram: anchor.web3.SystemProgram.programId,
    }).instruction();
  const send = (ixs: any[], by: "buyer" | "seller") => {
    const tx = new anchor.web3.Transaction().add(...ixs);
    return provider.sendAndConfirm(tx, [h.wallets[by]]).catch((e) => { throw anchor.translateError(e, anchor.parseIdlErrors(h.escrow.idl)); });
  };
  const milestoneOf = (w: World, i: number) => h.escrow.account.milestone.fetch(w.milestone(i));
  const eventsOf = async (sig: string) => ((await chain.connection.getTransaction(sig)) as any).meta.innerInstructions
    .flatMap((x: any) => x.instructions).map((ix: any) => Buffer.from(anchor.utils.bytes.bs58.decode(ix.data)).subarray(8))
    .map((d: Buffer) => h.escrow.coder.events.decode(d.toString("base64"))).filter(Boolean);

  it("P1 buyer obstructs delivery through the shared proof index, then takes the whole escrow by expiry", async () => {
    const w = await h.open("escrow", { release: true }); await w.fund();
    at(w.deadline - 5);
    // The seller follows the documented rule: evidence + delivery in one transaction, built for the current index.
    const rounds: string[] = [];
    const before = await chain.connection.getAccountInfo(h.wallets.buyer.publicKey);
    for (let r = 0; r < 5; r++) {
      const n = (await w.account()).proofCount as number;
      const deliver = await h.escrow.methods.markCompleted().accountsPartial({ seller: h.wallets.seller.publicKey, agreement: w.agreement, evidence: w.proof(n), coreProof: w.coreProof(n) }).instruction();
      const built = [await proofIx(w, n, "seller"), deliver];
      await send([await proofIx(w, n, "buyer")], "buyer"); // lands first
      at((await h.now()) + 1);
      rounds.push(await code(send(built, "seller")));
    }
    const after = await chain.connection.getAccountInfo(h.wallets.buyer.publicKey);
    console.log("      atomic delivery attempts:", rounds, "buyer lamports spent for 5:", before!.lamports - after!.lamports);
    // The other route, evidence first: the buyer rejects it, costing one fee.
    const v = await h.open("escrow", { release: true }); await v.fund();
    const p = await v.submitProof(); await v.rejectProof(p);
    console.log("      evidence sent first, then rejected:", await code(v.complete(p)));
    at(w.deadline + 1);
    assert.equal(await code(w.complete()), "DeadlinePassed");
    await w.expire();
    assert.equal((await w.balances()).buyer, AMOUNT);
  });

  it("P1b how many index bumps fit in one buyer transaction", async () => {
    const w = await h.open("escrow", { release: true }); await w.fund();
    let fit = 0;
    for (let k = 1; k <= 8; k++) {
      const n = (await w.account()).proofCount as number;
      const ixs = []; for (let j = 0; j < k; j++) ixs.push(await proofIx(w, n + j, "buyer"));
      if ((await code(send(ixs, "buyer"))) === "OK") fit = k; else break;
    }
    console.log("      bumps per transaction:", fit);
  });

  it("P2 a hostile seller removes the refund of a SINGLE-tranche contract: junk delivery + dispute in one transaction", async () => {
    for (const release of [true, false]) {
      // One tranche of the whole amount.
      const w = await h.open("milestone", { release, propose: false });
      await w.propose();
      await h.escrow.methods.createMilestone(new BN(AMOUNT.toString()), Array(32).fill(31), new BN(w.deadline))
        .accounts({ creator: h.wallets.buyer.publicKey, agreement: w.agreement, milestone: w.milestone(0), systemProgram: anchor.web3.SystemProgram.programId }).signers([h.wallets.buyer]).rpc();
      await w.accept("seller", { milestones: 1 }); await w.fund();
      const dispute = await h.escrow.methods.openDispute(Array(32).fill(5)).accounts({ party: h.wallets.seller.publicKey, agreement: w.agreement, milestone: w.milestone(0), evidence: null, coreProof: null }).instruction();
      const deliver = await h.escrow.methods.submitMilestone().accountsPartial({ signer: h.wallets.seller.publicKey, agreement: w.agreement, milestone: w.milestone(0), evidence: w.proof(0), coreProof: w.coreProof(0) }).instruction();
      await send([await proofIx(w, 0, "seller"), deliver, dispute], "seller");
      const reject = await code(w.rejectMilestone(0));
      at((await h.now()) + YEARS);
      const expire = await code(w.expireMilestone(0));
      console.log(`      release=${release} buyer reject: ${reject}; expire after 5 years: ${expire}`);
      assert.deepEqual([reject, expire], ["BadState", "NotExpirable"]);
      assert.equal((await w.balances()).vault, AMOUNT);
      assert.equal(await code(w.concede("buyer")), "OK"); // buyer alone can only pay the seller
      assert.equal((await w.balances()).seller, AMOUNT);
    }
  });

  it("P2b manual milestone contract: the seller disputes with nothing delivered and removes every expiry", async () => {
    const w = await h.open("milestone"); await w.fund();
    await w.dispute("seller", null);
    at(w.deadline + YEARS);
    for (const i of [0, 1]) assert.equal(await code(w.expireMilestone(i)), "BadState");
    assert.equal((await w.balances()).vault, AMOUNT);
  });

  it("P3 late rejection of the last allowed delivery: no redelivery, no approval, no expiry", async () => {
    for (const release of [false, true]) {
      const w = await h.open("milestone", { release, redelivery: { seconds: 3 * DAY, count: 0 }, deadline: 30 * DAY }); await w.fund();
      await w.submitMilestone(0);
      if (release) await w.rejectProof(0);
      at((await h.now()) + MIN_REVIEW + 1);
      const sig = await w.rejectMilestone(0, undefined, release ? 0 : null);
      const ev = (await eventsOf(sig as string)).find((e: any) => /milestoneRejected/i.test(e.name));
      const r = {
        late: (await milestoneOf(w, 0)).rejectedLate,
        sellerRedelivers: await code(w.submitMilestone(0)),
        buyerApprovesAfterAll: await code(w.approveMilestone(0)),
        releases: await code(w.releaseMilestone(0, 0)),
      };
      // The other tranche is finished normally; the contract stays open around the dead tranche.
      await w.submitMilestone(1); await w.approveMilestone(1); await w.settleMilestone(1);
      at((await h.now()) + YEARS);
      const expire = await code(w.expireMilestone(0));
      console.log("      ", JSON.stringify({ release, ...r, expire, eventFields: Object.keys(ev.data), state: Object.keys((await w.account()).state)[0], vault: String((await w.balances()).vault) }));
      assert.deepEqual([r.sellerRedelivers, r.buyerApprovesAfterAll, expire], ["RedeliveriesUsedUp", "MilestoneBadState", "NotExpirable"]);
      // Only contract-wide exits remain.
      await w.dispute("seller", 0); await w.concede("buyer");
      assert.equal((await w.balances()).seller, AMOUNT);
    }
  });

  it("P3b the same with an unfinished second tranche: paying for one means paying for all, and ends the contract", async () => {
    const w = await h.open("milestone", { redelivery: { seconds: 3 * DAY, count: 0 }, deadline: 30 * DAY }); await w.fund();
    await w.submitMilestone(0); at((await h.now()) + MIN_REVIEW + 1); await w.rejectMilestone(0);
    await w.dispute("buyer");
    const next = await code(w.submitMilestone(1));
    await w.concede("buyer");
    console.log("       tranche 1 during the dispute:", next, "seller received:", String((await w.balances()).seller));
    assert.equal((await w.balances()).seller, AMOUNT);
  });

  it("P4 a buyer that omits the withdrawn evidence burns its refund for good, silently", async () => {
    const w = await h.open("milestone"); await w.fund();
    await w.submitMilestone(0); await w.revoke(0);
    at((await h.now()) + MIN_REVIEW + 1);
    assert.equal(await code(w.rejectMilestone(0)), "OK"); // no evidence shown
    assert.equal((await milestoneOf(w, 0)).rejectedLate, true);
    const again = await code(w.rejectMilestone(0, 1, 0));
    at((await h.now()) + YEARS);
    const expire = await code(w.expireMilestone(0));
    console.log("       showing it afterwards:", again, "expire:", expire, "proof recorded on tranche:", (await milestoneOf(w, 0)).proof.toBase58());
    assert.equal(expire, "NotExpirable");
  });

  it("P5 terms proposed under an older build are accepted and funded without a second check of the 72-hour rule", async () => {
    const w = await h.open("milestone", { accept: false });
    const key = address(w.terms.toBase58());
    const acc = (chain.connection.svm as any).getAccount(key);
    const data = Buffer.from(acc.data);
    const off = 8 + 1 + 1 + 32 + 4 + 4 + 8 + 8; // review_seconds
    assert.equal(Number(data.readBigInt64LE(off)), MIN_REVIEW);
    data.writeBigInt64LE(0n, off); // the only fabricated byte range: what A6 allowed for a manual contract
    (chain.connection.svm as any).setAccount({ ...acc, data: Uint8Array.from(data) });
    assert.equal(await code(w.accept("seller", { review: 0 })), "OK");
    await w.fund(); await w.submitMilestone(0);
    at((await h.now()) + 1); await w.rejectMilestone(0);
    assert.equal((await milestoneOf(w, 0)).rejectedLate, true);
  });

  it("P6 settled_total counts money the buyer got back", async () => {
    const w = await h.open("milestone"); await w.fund();
    await w.submitMilestone(0); await w.approveMilestone(0); await w.settleMilestone(0);
    await w.refund();
    const a = await w.account(); const b = await w.balances();
    console.log("       ", { state: Object.keys(a.state)[0], settledTotal: a.settledTotal.toString(), expiredTotal: a.expiredTotal.toString(), seller: String(b.seller), buyer: String(b.buyer) });
    assert.equal(a.settledTotal.toString(), String(AMOUNT)); assert.equal(b.seller, TRANCHE);
  });

  it("P7 refund also returns an approved, unpaid tranche", async () => {
    const w = await h.open("milestone"); await w.fund();
    await w.submitMilestone(0); await w.approveMilestone(0); await w.refund();
    assert.equal((await w.balances()).buyer, AMOUNT);
    assert.equal(await code(w.settleMilestone(0)), "BadState");
  });

  it("P8 what the standoffs suite's swallowed failures really are", async () => {
    const w = await h.open("escrow", { release: true }); await w.fund(); await w.complete(); await w.dispute("buyer");
    at((await h.now()) + YEARS);
    const m = await h.open("milestone", { release: true }); await m.fund(); await m.submitMilestone(0); await m.dispute("buyer", 0);
    at((await h.now()) + YEARS);
    const all = (x: World): Array<[string, () => Promise<unknown>]> => [
      ["expire", () => x.expire()], ["release0", () => x.release(0)],
      ...[0, 1].flatMap((i): Array<[string, () => Promise<unknown>]> => [[`expireM${i}`, () => x.expireMilestone(i)], [`relM${i},${i}`, () => x.releaseMilestone(i, i)], [`relM${i},0`, () => x.releaseMilestone(i, 0)], [`settleM${i}`, () => x.settleMilestone(i)]]),
    ];
    for (const [n, x] of [["escrow", w], ["milestone", m]] as const) {
      const out: any = {}; for (const [k, f] of all(x)) out[k] = await code(f());
      console.log("       ", n, JSON.stringify(out));
    }
  });
});
