/**
 * LB-03C: upgrade rehearsal from the programs devnet runs today (SBPF v0) to
 * the SBPF v3 candidate, on a local validator with the SIMD-0500 gate active.
 *
 * Started by scripts/rehearse-sbpfv3-upgrade.sh, which loads the real devnet
 * binaries and accounts at their real addresses under a throwaway authority.
 * Nothing here talks to a public cluster.
 *
 * State is created by the OLD programs, then used through the NEW ones.
 */
import * as anchor from "@coral-xyz/anchor";
import { BN } from "@coral-xyz/anchor";
import { createAccount, createMint, getAccount, mintTo, TOKEN_PROGRAM_ID } from "@solana/spl-token";
import {
  Connection,
  Keypair,
  PublicKey,
  SystemProgram,
  SYSVAR_CLOCK_PUBKEY,
  SYSVAR_RENT_PUBKEY,
  Transaction,
  TransactionInstruction,
} from "@solana/web3.js";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";

const env = (name: string) => {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is required`);
  return value;
};
const URL_ = env("PPV_REHEARSAL_URL");
if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(URL_)) throw new Error("rehearsal runs only against 127.0.0.1");
const SNAPSHOT = env("PPV_REHEARSAL_SNAPSHOT");
const V3 = env("PPV_REHEARSAL_V3");
const IDL = env("PPV_REHEARSAL_IDL");
const OLD_IDL = env("PPV_REHEARSAL_OLD_ESCROW_IDL");
const PAYER = env("PPV_REHEARSAL_PAYER");
/** SBPF v0 buffers placed in the ledger at genesis: "v0:<program>", "released:<program>". */
const BUFFERS: Record<string, string> = JSON.parse(readFileSync(env("PPV_REHEARSAL_BUFFERS"), "utf8"));

const NAMES = ["ppv_core", "ppv_commerce", "ppv_escrow"] as const;
type Name = (typeof NAMES)[number];
/** Which programs this run upgrades; the others keep running devnet's v0 bytes. */
const UPGRADED = env("PPV_REHEARSAL_PROGRAMS").split(",") as Name[];
const LOADER = new PublicKey("BPFLoaderUpgradeab1e11111111111111111111111");
const confirmed = { commitment: "confirmed" as const };
const json = (path: string) => JSON.parse(readFileSync(path, "utf8"));
const sha = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");
const elfFlags = (bytes: Buffer) => bytes.readUInt32LE(48);
/** What the loader answers to bytes of a disabled SBPF version. */
const V0_REFUSED = /InvalidAccountData|invalid account data for instruction/i;
const u32 = (n: number) => {
  const b = Buffer.alloc(4);
  b.writeUInt32LE(n);
  return b;
};

const connection = new Connection(URL_, { ...confirmed, wsEndpoint: URL_.replace("http", "ws").replace(/\d+$/, (p) => String(Number(p) + 1)) });
const payer = Keypair.fromSecretKey(Uint8Array.from(json(PAYER)));
const provider = new anchor.AnchorProvider(connection, new anchor.Wallet(payer), confirmed);
const idls = Object.fromEntries(NAMES.map((n) => [n, json(`${IDL}/${n}.json`)])) as Record<Name, any>;
const program = Object.fromEntries(NAMES.map((n) => [n, new anchor.Program(idls[n], provider)])) as unknown as Record<Name, any>;
const oldEscrow = new anchor.Program(json(OLD_IDL), provider) as any;
const { ppv_core: core, ppv_commerce: commerce, ppv_escrow: escrow } = program;

const results: { check: string; result: "ok"; detail?: unknown }[] = [];
const ok = (check: string, detail?: unknown) => {
  results.push({ check, result: "ok", ...(detail === undefined ? {} : { detail }) });
  console.log(`  ok  ${check}${detail === undefined ? "" : `  ${JSON.stringify(detail)}`}`);
};
async function refused(check: string, operation: Promise<unknown>, expected: RegExp) {
  let text: string | undefined;
  try {
    await operation;
  } catch (error: any) {
    text = `${error?.error?.errorCode?.code ?? ""} ${error?.message ?? error} ${(error?.logs ?? error?.transactionLogs ?? []).join(" ")}`;
  }
  assert.ok(text !== undefined, `${check}: was accepted`);
  assert.match(text, expected, check);
  ok(check);
}

const pda = (id: PublicKey, ...seeds: (Buffer | Uint8Array)[]) => PublicKey.findProgramAddressSync(seeds, id)[0];
const programData = (id: PublicKey) => pda(LOADER, id.toBuffer());
const raw = async (key: PublicKey) => {
  const info = await connection.getAccountInfo(key, "confirmed");
  assert.ok(info, `${key} exists`);
  return info;
};
const send = async (instruction: TransactionInstruction, signers: Keypair[] = [payer]) => {
  const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash("confirmed");
  const tx = new Transaction({ feePayer: payer.publicKey, blockhash, lastValidBlockHeight }).add(instruction);
  return anchor.web3.sendAndConfirmTransaction(connection, tx, signers, confirmed);
};

/** The candidate is written the way an operator would write it. */
function writeBuffer(path: string): PublicKey {
  const out = execFileSync(
    "solana",
    ["-u", URL_, "-k", PAYER, "program", "write-buffer", "--use-rpc", "--output", "json", path],
    { encoding: "utf8" },
  );
  return new PublicKey(JSON.parse(out).buffer);
}
const upgradeInstruction = (id: PublicKey, buffer: PublicKey) =>
  new TransactionInstruction({
    programId: LOADER,
    keys: [programData(id), id, buffer, payer.publicKey]
      .map((pubkey) => ({ pubkey, isSigner: false, isWritable: true }))
      .concat(
        [SYSVAR_RENT_PUBKEY, SYSVAR_CLOCK_PUBKEY].map((pubkey) => ({ pubkey, isSigner: false, isWritable: false })),
        [{ pubkey: payer.publicKey, isSigner: true, isWritable: false }],
      ),
    data: u32(3),
  });

const wallets = { buyer: Keypair.generate(), seller: Keypair.generate() };
const TERMS = Array(32).fill(7);
const AMOUNT = 1_000_000;
let mint: PublicKey;
let nextId = 1;

const coreProofId = (agreement: PublicKey, i: number) =>
  createHash("sha256").update(Buffer.concat([Buffer.from("ppv:escrow:core-proof:v1"), agreement.toBuffer(), u32(i)])).digest().subarray(0, 16);

/** An agreement created and driven by the program devnet runs today. */
async function legacy(kind: "escrow" | "milestone") {
  const { buyer, seller } = wallets;
  const id = new BN(nextId++);
  const at = (...seeds: (Buffer | Uint8Array)[]) => pda(escrow.programId, ...seeds);
  const agreement = at(Buffer.from("agreement"), buyer.publicKey.toBuffer(), id.toArrayLike(Buffer, "le", 8));
  const vault = at(Buffer.from("vault_token"), agreement.toBuffer());
  const vaultAuthority = at(Buffer.from("vault"), agreement.toBuffer());
  const tokens = (owner: PublicKey) => createAccount(connection, payer, mint, owner, Keypair.generate(), confirmed);
  const buyerTokens = await tokens(buyer.publicKey);
  const sellerTokens = await tokens(seller.publicKey);
  await mintTo(connection, payer, mint, buyerTokens, payer, AMOUNT, [], confirmed);
  const custody = { agreement, mint, vault, vaultAuthority, tokenProgram: TOKEN_PROGRAM_ID };
  const milestone = (i: number) => at(Buffer.from("milestone"), agreement.toBuffer(), u32(i));
  const proof = (i: number) => at(Buffer.from("proof"), agreement.toBuffer(), u32(i));
  const coreProof = (i: number) => pda(core.programId, Buffer.from("proof"), seller.publicKey.toBuffer(), coreProofId(agreement, i));
  const run = (builder: any, who: "buyer" | "seller") => builder.signers([wallets[who]]).rpc(confirmed);
  await run(
    oldEscrow.methods
      .initializeAgreement(id, seller.publicKey, kind === "escrow" ? { escrow: {} } : { milestoneContract: {} }, new BN(AMOUNT), TERMS)
      .accounts({ creator: buyer.publicKey, systemProgram: SystemProgram.programId, ...custody }),
    "buyer",
  );
  const fund = (p: any, extra = {}) =>
    run(p.methods.fund().accounts({ buyer: buyer.publicKey, funderTokenAccount: buyerTokens, ...custody, ...extra }), "buyer");
  const none = { settlementProof: null, coreProof: null };
  return {
    agreement, vault, milestone, proof, coreProof, buyerTokens, sellerTokens, run, fund,
    paid: async () => Number((await getAccount(connection, sellerTokens, "confirmed")).amount),
    returned: async () => Number((await getAccount(connection, buyerTokens, "confirmed")).amount),
    vaulted: async () => Number((await getAccount(connection, vault, "confirmed")).amount),
    oldComplete: () => run(oldEscrow.methods.markCompleted().accounts({ seller: seller.publicKey, agreement }), "seller"),
    oldDispute: () => run(oldEscrow.methods.openDispute(Array(32).fill(5)).accounts({ party: buyer.publicKey, agreement }), "buyer"),
    oldSettle: () =>
      run(oldEscrow.methods.settle().accounts({ signer: seller.publicKey, ...custody, sellerTokenAccount: sellerTokens, settlementProof: null }), "seller"),
    oldTranche: (i: number) =>
      run(
        oldEscrow.methods.createMilestone(new BN(AMOUNT / 2), Array(32).fill(31 + i)).accounts({
          creator: buyer.publicKey, agreement, milestone: milestone(i), systemProgram: SystemProgram.programId,
        }),
        "buyer",
      ),
    oldSubmitTranche: (i: number) =>
      run(oldEscrow.methods.submitMilestone().accounts({ signer: seller.publicKey, agreement, milestone: milestone(i) }), "seller"),
    oldApproveTranche: (i: number) =>
      run(oldEscrow.methods.approveMilestone().accounts({ signer: buyer.publicKey, agreement, milestone: milestone(i), settlementProof: null }), "buyer"),
    submitProof: (p: any, i: number) =>
      run(
        p.methods.submitProof(Array(32).fill(12), Array(32).fill(0)).accounts({
          submitter: seller.publicKey, agreement, proof: proof(i), coreProof: coreProof(i),
          coreEventAuthority: pda(core.programId, Buffer.from("__event_authority")),
          ppvCoreProgram: core.programId, systemProgram: SystemProgram.programId,
        }),
        "seller",
      ),
    approveProof: (p: any, i: number) =>
      run(p.methods.approveProof().accounts({ decider: buyer.publicKey, agreement, proof: proof(i) }), "buyer"),
    approve: (cite: number | null = null) =>
      run(
        escrow.methods.approveSettlement(new BN(AMOUNT), seller.publicKey, TERMS).accounts({
          buyer: buyer.publicKey, agreement, ...(cite === null ? none : { settlementProof: proof(cite), coreProof: coreProof(cite) }),
        }),
        "buyer",
      ),
    settle: (cite: number | null = null) =>
      run(
        escrow.methods.settle().accounts({
          signer: seller.publicKey, ...custody, sellerTokenAccount: sellerTokens,
          ...(cite === null ? none : { settlementProof: proof(cite), coreProof: coreProof(cite) }),
        }),
        "seller",
      ),
    // Without evidence, which only agreements that accepted deadlines must give.
    complete: () =>
      run(escrow.methods.markCompleted().accounts({ seller: seller.publicKey, agreement, terms: null, evidence: null, coreProof: null }), "seller"),
    dispute: () =>
      run(escrow.methods.openDispute(Array(32).fill(5)).accounts({ party: buyer.publicKey, agreement, terms: null, milestone: null, evidence: null, coreProof: null }), "buyer"),
    refund: () =>
      run(escrow.methods.refund().accounts({ seller: seller.publicKey, ...custody, buyerTokenAccount: buyerTokens }), "seller"),
    concedeToBuyer: () =>
      run(escrow.methods.resolveDispute().accounts({ signer: seller.publicKey, ...custody, destination: buyerTokens }), "seller"),
    cancel: () => run(escrow.methods.cancel().accounts({ creator: buyer.publicKey, agreement }), "buyer"),
    expire: () =>
      run(escrow.methods.expireAgreement().accounts({ caller: buyer.publicKey, ...custody, buyerTokenAccount: buyerTokens }), "buyer"),
    approveTranche: async (i: number) =>
      run(
        escrow.methods
          .approveMilestone((await escrow.account.milestone.fetch(milestone(i), "confirmed")).submissionCount, new BN(AMOUNT / 2), seller.publicKey, Array(32).fill(31 + i))
          .accounts({ signer: buyer.publicKey, agreement, milestone: milestone(i), ...none }),
        "buyer",
      ),
    settleTranche: (i: number) =>
      run(
        escrow.methods.settleMilestone().accounts({ signer: seller.publicKey, ...custody, milestone: milestone(i), sellerTokenAccount: sellerTokens, ...none }),
        "seller",
      ),
  };
}

async function main() {
  const genesis = await connection.getGenesisHash();
  assert.notEqual(genesis, "EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG", "refusing to run against devnet");

  console.log("\n1. Baseline: devnet's own binaries and accounts");
  const before = new Map<Name, { slot: bigint; length: number; lamports: number }>();
  for (const name of NAMES) {
    const data = await raw(programData(program[name].programId));
    const elf = Buffer.from(data.data.subarray(45));
    const live = readFileSync(`${SNAPSHOT}/${name}-devnet.so`);
    assert.equal(sha(elf), sha(live));
    assert.equal(elfFlags(elf), 0);
    before.set(name, { slot: data.data.readBigUInt64LE(4), length: elf.length, lamports: data.lamports });
    ok(`${name}: loaded bytes equal devnet's, SBPF v0`, { sha256: sha(elf), length: elf.length });
  }
  const preserved = readdirSync(`${SNAPSHOT}/accounts`).map((f) => json(`${SNAPSHOT}/accounts/${f}`));
  const unchanged = async (stage: string) => {
    for (const { pubkey, account } of preserved) {
      const now = await raw(new PublicKey(pubkey));
      assert.equal(now.data.toString("base64"), account.data[0], `${pubkey} data ${stage}`);
      assert.equal(now.owner.toBase58(), account.owner);
      assert.equal(now.lamports, account.lamports);
    }
    ok(`${preserved.length} real devnet accounts byte-identical ${stage}`);
  };
  await unchanged("before the upgrade");

  if (process.env.PPV_REHEARSAL_CONTROL === "1") {
    for (const name of NAMES) {
      await send(upgradeInstruction(program[name].programId, new PublicKey(BUFFERS[`v0:${name}`]!)));
      ok(`control, gate off: ${name} accepts the same v0 buffer`);
    }
    console.log("\nCONTROL_PASSED");
    return;
  }

  mint = await createMint(connection, payer, payer.publicKey, null, 6, Keypair.generate(), confirmed);
  for (const w of Object.values(wallets)) {
    await send(SystemProgram.transfer({ fromPubkey: payer.publicKey, toPubkey: w.publicKey, lamports: 20e9 }));
  }

  console.log("\n2. State created by the released v0 programs (they still execute)");
  const made = await Promise.all(["escrow", "escrow", "escrow", "escrow", "escrow", "milestone", "escrow", "escrow", "escrow"].map((k) => legacy(k as any)));
  const [delivered, funded, unfunded, disputed, selfSettled, tranches, evidenced, mixed, undelivered] = made;
  for (const a of [delivered, funded, disputed, selfSettled, evidenced, mixed, undelivered]) await a.fund(oldEscrow);
  await tranches.oldTranche(0);
  await tranches.oldTranche(1);
  await tranches.fund(oldEscrow);
  await tranches.oldSubmitTranche(0);
  await tranches.oldApproveTranche(0);
  await tranches.oldSubmitTranche(1);
  await delivered.oldComplete();
  await disputed.oldComplete();
  await disputed.oldDispute();
  await selfSettled.oldComplete();
  await selfSettled.oldSettle();
  assert.equal(await selfSettled.paid(), AMOUNT);
  ok("v0: OF-ESC-01 reproduces on devnet's exact bytes (seller settled alone)");
  await evidenced.submitProof(oldEscrow, 0);
  await evidenced.approveProof(oldEscrow, 0);
  await evidenced.oldComplete();
  const a16 = Array(16).fill(9);
  const commerceAgreement = pda(commerce.programId, Buffer.from("agreement"), wallets.buyer.publicKey.toBuffer(), Uint8Array.from(a16));
  const clock = (await raw(SYSVAR_CLOCK_PUBKEY)).data.readBigInt64LE(32);
  await commerce.methods
    .createAgreement(a16, wallets.seller.publicKey, Array(32).fill(1), Array(32).fill(2), new BN((clock + 3600n).toString()))
    .accounts({ partyA: wallets.buyer.publicKey, agreement: commerceAgreement, systemProgram: SystemProgram.programId })
    .signers([wallets.buyer]).rpc(confirmed);
  await commerce.methods.signAgreement(1, Array(32).fill(1), Array(32).fill(2))
    .accounts({ signer: wallets.buyer.publicKey, agreement: commerceAgreement }).signers([wallets.buyer]).rpc(confirmed);
  ok("v0: escrow, milestone, evidence and commerce state created");

  console.log("\n3. The runtime refuses v0 bytes for a new deployment");
  for (const name of NAMES) {
    const buffer = new PublicKey(BUFFERS[`v0:${name}`]!);
    await refused(`${name}: upgrade to a v0 build is refused`, send(upgradeInstruction(program[name].programId, buffer)), V0_REFUSED);
  }

  console.log(`\n4. Upgrade to the v3 candidate: ${UPGRADED.join(", ")}`);
  const upgrade = async (name: Name) => {
    if (!UPGRADED.includes(name)) {
      const kept = (await raw(programData(program[name].programId))).data.subarray(45);
      assert.equal(sha(kept), sha(readFileSync(`${SNAPSHOT}/${name}-devnet.so`)));
      return ok(`${name}: not upgraded, still devnet's v0 bytes`);
    }
    const candidate = readFileSync(`${V3}/${name}.so`);
    assert.equal(elfFlags(candidate), 3);
    await send(upgradeInstruction(program[name].programId, writeBuffer(`${V3}/${name}.so`)));
    const data = await raw(programData(program[name].programId));
    const elf = data.data.subarray(45);
    assert.equal(sha(elf.subarray(0, candidate.length)), sha(candidate));
    assert.ok(elf.subarray(candidate.length).every((b) => b === 0));
    assert.ok(new PublicKey(data.data.subarray(13, 45)).equals(payer.publicKey), "authority unchanged");
    assert.ok(data.data.readBigUInt64LE(4) > before.get(name)!.slot || before.get(name)!.slot === 0n);
    ok(`${name}: upgraded, on-chain bytes equal the candidate, authority unchanged`, {
      sha256: sha(candidate), from: before.get(name)!.length, to: elf.length,
    });
  };
  await upgrade("ppv_core");
  await new Promise((r) => setTimeout(r, 1500));
  await mixed.submitProof(oldEscrow, 0);
  ok("the v0 escrow commits evidence through the core that is now loaded");
  await upgrade("ppv_commerce");
  await upgrade("ppv_escrow");
  await new Promise((r) => setTimeout(r, 1500));

  console.log("\n5. Existing accounts after the upgrade");
  await unchanged("after the upgrade");
  const counts: Record<string, number> = {};
  for (const { pubkey, account } of preserved) {
    const name = NAMES.find((n) => program[n].programId.toBase58() === account.owner)!;
    const data = Buffer.from(account.data[0], "base64");
    const type = idls[name].accounts.find((a: any) => data.subarray(0, 8).equals(Buffer.from(a.discriminator)));
    assert.ok(type, `${pubkey} has a known discriminator`);
    const decoded = program[name].coder.accounts.decode(type.name[0].toLowerCase() + type.name.slice(1), data);
    if (type.name === "EscrowAgreement") {
      assert.equal(decoded.schemaVersion, 1);
      const expected = pda(escrow.programId, Buffer.from("agreement"), decoded.creator.toBuffer(), decoded.agreementId.toArrayLike(Buffer, "le", 8));
      assert.equal(expected.toBase58(), pubkey, "agreement PDA re-derives");
      const state = `escrow agreement ${Object.keys(decoded.state)[0]}`;
      counts[state] = (counts[state] ?? 0) + 1;
    } else {
      counts[type.name] = (counts[type.name] ?? 0) + 1;
    }
  }
  ok("every real account decodes with the candidate IDL, and agreement addresses re-derive", counts);

  console.log("\n6. Old state through the new programs");
  await refused("delivered v0 agreement: the seller can no longer settle alone", delivered.settle(), /SettlementNotApproved/);
  await delivered.approve();
  await delivered.settle();
  assert.deepEqual([await delivered.paid(), await delivered.vaulted()], [AMOUNT, 0]);
  await refused("delivered v0 agreement: a second settlement is refused", delivered.settle(), /BadState/);
  ok("delivered v0 agreement: buyer approval, then exactly one full payment");
  await refused("funded v0 agreement: cannot expire, it never had a deadline", funded.expire(), /Terms|NotExpirable|AccountNotInitialized|Constraint/);
  await funded.refund();
  assert.deepEqual([await funded.returned(), await funded.vaulted()], [AMOUNT, 0]);
  ok("funded v0 agreement: the seller's refund still returns everything");
  await refused("unfunded v0 agreement: cannot be funded without terms", unfunded.fund(escrow, { terms: null }), /Terms|IngressClosed/);
  await undelivered.complete();
  await undelivered.dispute();
  await undelivered.concedeToBuyer();
  assert.deepEqual([await undelivered.returned(), await undelivered.vaulted()], [AMOUNT, 0]);
  ok("funded v0 agreement: delivered, disputed and conceded through the new program");
  await unfunded.cancel();
  ok("unfunded v0 agreement: can be cancelled");
  await disputed.concedeToBuyer();
  assert.deepEqual([await disputed.returned(), await disputed.vaulted()], [AMOUNT, 0]);
  ok("disputed v0 agreement: a concession still returns everything");
  await refused("settled v0 agreement: stays final", selfSettled.settle(), /BadState/);
  await tranches.settleTranche(0);
  await refused("milestone: the approved v0 tranche is paid only once", tranches.settleTranche(0), /MilestoneBadState/);
  await refused("milestone: a submitted v0 tranche needs approval", tranches.settleTranche(1), /MilestoneBadState/);
  await tranches.approveTranche(1);
  await tranches.settleTranche(1);
  assert.deepEqual([await tranches.paid(), await tranches.vaulted()], [AMOUNT, 0]);
  ok("milestone contract: approved and submitted v0 tranches both settle, total exact");
  await core.methods.revokeProof().accounts({ authority: wallets.seller.publicKey, proof: evidenced.coreProof(0) }).signers([wallets.seller]).rpc(confirmed);
  await refused("RR13-001: evidence created on v0 and revoked on v3 cannot be cited", evidenced.approve(0), /Revoked|CoreProof/);
  await mixed.approveProof(escrow, 0);
  ok("evidence committed mid-upgrade can be decided on v3");
  await commerce.methods.signAgreement(1, Array(32).fill(1), Array(32).fill(2))
    .accounts({ signer: wallets.seller.publicKey, agreement: commerceAgreement }).signers([wallets.seller]).rpc(confirmed);
  const signed = await commerce.account[Object.keys(commerce.account)[0]!].fetch(commerceAgreement, "confirmed");
  assert.deepEqual(Object.keys(signed.status ?? signed.state), ["executed"]);
  ok("commerce agreement half-signed on v0 executes on v3");

  console.log("\n7. Rollback");
  for (const name of NAMES) {
    const buffer = new PublicKey(BUFFERS[`released:${name}`]!);
    await refused(`${name}: rolling back to devnet's released bytes is refused`, send(upgradeInstruction(program[name].programId, buffer)), V0_REFUSED);
  }
  await unchanged("at the end");
  const out = process.env.PPV_REHEARSAL_OUT;
  if (out) writeFileSync(out, JSON.stringify({ upgraded: UPGRADED, validator: (await connection.getVersion())["solana-core"], checks: results }, null, 2) + "\n");
  console.log(`\nSBPFV3_UPGRADE_REHEARSAL_PASSED (${results.length} checks)`);
}

main().then(
  () => process.exit(0),
  (error) => {
    console.error("REHEARSAL FAILED", error);
    process.exit(1);
  },
);
