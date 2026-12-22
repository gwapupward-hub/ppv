/**
 * Shared harness for the authorization (LB-01) and expiry (LB-02) suites.
 * It only builds transactions. Every expectation lives in the suites.
 */
import * as anchor from "@coral-xyz/anchor";
import { BN } from "@coral-xyz/anchor";
import {
  createAccount,
  createMint,
  getAccount,
  mintTo,
  TOKEN_PROGRAM_ID,
} from "@solana/spl-token";
import {
  Keypair,
  LAMPORTS_PER_SOL,
  PublicKey,
  SystemProgram,
  SYSVAR_CLOCK_PUBKEY,
} from "@solana/web3.js";
import { createHash, randomBytes } from "node:crypto";

export const AMOUNT = 1_000_000n;
export const TRANCHE = AMOUNT / 2n;
export const TERMS = Array(32).fill(7);
export const trancheTerms = (i: number) => Array(32).fill(31 + i);
export const DAY = 86_400;
export type Actor = "buyer" | "seller" | "attacker";
export type Kind = "escrow" | "bounty" | "milestone";

export type Options = {
  /** Seconds from the chain's current time. */
  deadline?: number;
  grace?: number;
  review?: number;
  propose?: boolean;
  accept?: boolean;
  /** Seconds added to the agreement deadline for each tranche. */
  trancheOffsets?: [number, number];
  /** Milestone contracts: how many of the two tranches to schedule. */
  tranches?: number;
};

const u32 = (n: number) => {
  const b = Buffer.alloc(4);
  b.writeUInt32LE(n);
  return b;
};
const commitment = { commitment: "confirmed" as const };
const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));

export function harness() {
  const provider = anchor.AnchorProvider.env();
  anchor.setProvider(provider);
  const escrow = anchor.workspace.PpvEscrow as any;
  const core = anchor.workspace.PpvCore as any;
  const connection = provider.connection;
  const payer = (provider.wallet as anchor.Wallet).payer;
  const wallets = { buyer: Keypair.generate(), seller: Keypair.generate(), attacker: Keypair.generate() };
  let mint: PublicKey;

  const pda = (program: PublicKey, ...seeds: (Buffer | Uint8Array)[]) =>
    PublicKey.findProgramAddressSync(seeds, program)[0];

  async function setup() {
    for (const wallet of Object.values(wallets)) {
      const latest = await connection.getLatestBlockhash("confirmed");
      const signature = await connection.requestAirdrop(wallet.publicKey, 100 * LAMPORTS_PER_SOL);
      await connection.confirmTransaction({ signature, ...latest }, "confirmed");
    }
    mint = await createMint(connection, payer, payer.publicKey, null, 6, Keypair.generate(), commitment);
  }

  /** `Clock::unix_timestamp` as the program will read it. */
  async function now(): Promise<number> {
    const info = await connection.getAccountInfo(SYSVAR_CLOCK_PUBKEY, "confirmed");
    return Number(info!.data.readBigInt64LE(32));
  }

  async function waitPast(timestamp: number) {
    while ((await now()) <= timestamp) await sleep(400);
  }

  const tokenAccount = (owner: PublicKey) =>
    createAccount(connection, payer, mint, owner, Keypair.generate(), commitment);
  const balance = async (key: PublicKey) => (await getAccount(connection, key, "confirmed")).amount;

  async function open(kind: Kind, options: Options = {}) {
    const id = new BN(randomBytes(7));
    const creator = wallets.buyer.publicKey;
    const seller = wallets.seller.publicKey;
    const agreement = pda(escrow.programId, Buffer.from("agreement"), creator.toBuffer(), id.toArrayLike(Buffer, "le", 8));
    const vaultAuthority = pda(escrow.programId, Buffer.from("vault"), agreement.toBuffer());
    const vault = pda(escrow.programId, Buffer.from("vault_token"), agreement.toBuffer());
    const terms = pda(escrow.programId, Buffer.from("terms"), agreement.toBuffer());
    // Each agreement has its own token accounts, so conservation is exact even
    // when many run at once.
    const buyerTokens = await tokenAccount(creator);
    const sellerTokens = await tokenAccount(seller);
    const attackerTokens = await tokenAccount(wallets.attacker.publicKey);
    await mintTo(connection, payer, mint, buyerTokens, payer, AMOUNT, [], commitment);

    const type = kind === "escrow" ? { escrow: {} } : kind === "bounty" ? { bounty: {} } : { milestoneContract: {} };
    const signed = (builder: any, actor: Actor): Promise<string> => builder.signers([wallets[actor]]).rpc(commitment);
    await signed(
      escrow.methods
        .initializeAgreement(id, kind === "bounty" ? PublicKey.default : seller, type, new BN(AMOUNT.toString()), TERMS)
        .accounts({ creator, mint, agreement, vaultAuthority, vault, tokenProgram: TOKEN_PROGRAM_ID, systemProgram: SystemProgram.programId }),
      "buyer",
    );

    const deadline = (await now()) + (options.deadline ?? DAY);
    const grace = options.grace ?? 0;
    const review = options.review ?? 0;
    const trancheDeadline = (i: number) => deadline + (options.trancheOffsets?.[i] ?? 0);

    const proof = (i: number) => pda(escrow.programId, Buffer.from("proof"), agreement.toBuffer(), u32(i));
    const coreProof = (i: number) => {
      const proofId = createHash("sha256")
        .update(Buffer.concat([Buffer.from("ppv:escrow:core-proof:v1"), agreement.toBuffer(), u32(i)]))
        .digest()
        .subarray(0, 16);
      return pda(core.programId, Buffer.from("proof"), seller.toBuffer(), proofId);
    };
    const milestone = (i: number) => pda(escrow.programId, Buffer.from("milestone"), agreement.toBuffer(), u32(i));
    const citation = (i: number | null) => ({
      settlementProof: i === null ? null : proof(i),
      coreProof: i === null ? null : coreProof(i),
    });
    const key = (actor: Actor) => wallets[actor].publicKey;
    const custody = { agreement, mint, vault, vaultAuthority, tokenProgram: TOKEN_PROGRAM_ID };
    const submission = async (i: number) =>
      (await escrow.account.milestone.fetch(milestone(i), "confirmed")).submissionCount as number;

    const world = {
      agreement,
      vault,
      terms,
      buyerTokens,
      sellerTokens,
      attackerTokens,
      deadline,
      grace,
      proof,
      milestone,
      trancheDeadline,

      propose: (actor: Actor = "buyer", at = deadline, g = grace, r = review) =>
        signed(escrow.methods.proposeTerms(new BN(at), new BN(g), new BN(r)).accounts({ buyer: key(actor), agreement }), actor),
      accept: (
        actor: Actor = "seller",
        over: { deadline?: number; grace?: number; review?: number; amount?: bigint; terms?: number[] } = {},
      ) =>
        signed(
          escrow.methods
            .acceptTerms(
              new BN(over.deadline ?? deadline),
              new BN(over.grace ?? grace),
              new BN(over.review ?? review),
              new BN((over.amount ?? AMOUNT).toString()),
              over.terms ?? TERMS,
            )
            .accounts({ signer: key(actor), agreement }),
          actor,
        ),
      proposeExtension: (g: number, actor: Actor = "buyer") =>
        signed(escrow.methods.proposeExtension(new BN(g)).accounts({ signer: key(actor), agreement }), actor),
      acceptExtension: (version: number, g: number, actor: Actor = "seller") =>
        signed(escrow.methods.acceptExtension(version, new BN(g)).accounts({ signer: key(actor), agreement }), actor),
      createMilestone: (i: number, at = trancheDeadline(i)) =>
        signed(
          escrow.methods
            .createMilestone(new BN(TRANCHE.toString()), trancheTerms(i), new BN(at))
            .accounts({ creator, agreement, milestone: milestone(i), systemProgram: SystemProgram.programId }),
          "buyer",
        ),

      /** `withoutTerms` states that there are none, which a client is free to claim. */
      fund: (withoutTerms = false) =>
        signed(
          escrow.methods.fund().accounts({
            buyer: creator,
            agreement,
            mint,
            vault,
            funderTokenAccount: buyerTokens,
            tokenProgram: TOKEN_PROGRAM_ID,
            ...(withoutTerms ? { terms: null } : {}),
          }),
          "buyer",
        ),
      select: () =>
        signed(escrow.methods.selectCounterparty(seller).accounts({ creator, agreement }), "buyer"),
      complete: () => signed(escrow.methods.markCompleted().accounts({ seller, agreement }), "seller"),
      submitProof: (i: number) =>
        signed(
          escrow.methods.submitProof(Array(32).fill(12), Array(32).fill(0)).accounts({
            submitter: seller,
            agreement,
            proof: proof(i),
            coreProof: coreProof(i),
            coreEventAuthority: pda(core.programId, Buffer.from("__event_authority")),
            ppvCoreProgram: core.programId,
            systemProgram: SystemProgram.programId,
          }),
          "seller",
        ),
      approveProof: (i: number) =>
        signed(escrow.methods.approveProof().accounts({ decider: creator, agreement, proof: proof(i) }), "buyer"),
      revoke: (i: number) =>
        signed(core.methods.revokeProof().accounts({ authority: seller, proof: coreProof(i) }), "seller"),
      approve: (
        actor: Actor = "buyer",
        over: { amount?: bigint; recipient?: PublicKey; terms?: number[]; cite?: number | null } = {},
      ) =>
        signed(
          escrow.methods
            .approveSettlement(new BN((over.amount ?? AMOUNT).toString()), over.recipient ?? seller, over.terms ?? TERMS)
            .accounts({ buyer: key(actor), agreement, ...citation(over.cite ?? null) }),
          actor,
        ),
      settle: (actor: Actor = "seller", cite: number | null = null) =>
        signed(escrow.methods.settle().accounts({ signer: key(actor), ...custody, sellerTokenAccount: sellerTokens, ...citation(cite) }), actor),
      dispute: (actor: Actor) =>
        signed(escrow.methods.openDispute(Array(32).fill(5)).accounts({ party: key(actor), agreement }), actor),
      concede: (actor: "buyer" | "seller") =>
        signed(
          escrow.methods.resolveDispute().accounts({ signer: key(actor), ...custody, destination: actor === "buyer" ? sellerTokens : buyerTokens }),
          actor,
        ),
      refund: () =>
        signed(escrow.methods.refund().accounts({ seller, ...custody, buyerTokenAccount: buyerTokens }), "seller"),
      expire: (actor: Actor = "attacker", destination: PublicKey = buyerTokens) =>
        signed(escrow.methods.expireAgreement().accounts({ caller: key(actor), ...custody, buyerTokenAccount: destination }), actor),
      expireMilestone: (i: number, actor: Actor = "attacker", destination: PublicKey = buyerTokens) =>
        signed(
          escrow.methods.expireMilestone().accounts({ caller: key(actor), ...custody, milestone: milestone(i), buyerTokenAccount: destination }),
          actor,
        ),
      submitMilestone: (i: number) =>
        signed(escrow.methods.submitMilestone().accounts({ signer: seller, agreement, milestone: milestone(i) }), "seller"),
      approveMilestone: async (
        i: number,
        over: { submission?: number; amount?: bigint; recipient?: PublicKey; terms?: number[]; cite?: number | null; actor?: Actor } = {},
      ) => {
        const actor = over.actor ?? "buyer";
        return signed(
          escrow.methods
            .approveMilestone(
              over.submission ?? (await submission(i)),
              new BN((over.amount ?? TRANCHE).toString()),
              over.recipient ?? seller,
              over.terms ?? trancheTerms(i),
            )
            .accounts({ signer: key(actor), agreement, milestone: milestone(i), ...citation(over.cite ?? null) }),
          actor,
        );
      },
      rejectMilestone: async (i: number, at?: number) =>
        signed(
          escrow.methods.rejectMilestone(at ?? (await submission(i))).accounts({ signer: creator, agreement, milestone: milestone(i) }),
          "buyer",
        ),
      settleMilestone: (i: number, actor: Actor = "seller", cite: number | null = null) =>
        signed(
          escrow.methods.settleMilestone().accounts({ signer: key(actor), ...custody, milestone: milestone(i), sellerTokenAccount: sellerTokens, ...citation(cite) }),
          actor,
        ),

      balances: async () => ({
        vault: await balance(vault),
        buyer: await balance(buyerTokens),
        seller: await balance(sellerTokens),
        attacker: await balance(attackerTokens),
      }),
      account: () => escrow.account.escrowAgreement.fetch(agreement, "confirmed"),
      /** Every account an action could change. */
      observe: async () => {
        const keys = [agreement, terms, vault, buyerTokens, sellerTokens, attackerTokens, proof(0), proof(1), milestone(0), milestone(1)];
        const infos = await connection.getMultipleAccountsInfo(keys, "confirmed");
        return infos.map((info) => info?.data.toString("base64") ?? "-").join("|");
      },
    };
    if (options.propose !== false) {
      await world.propose();
      if (kind === "milestone") {
        for (let i = 0; i < (options.tranches ?? 2); i++) await world.createMilestone(i);
      }
      if (options.accept !== false && kind !== "bounty") await world.accept();
    }
    return world;
  }

  return { escrow, wallets, setup, open, now, waitPast };
}

export type Harness = ReturnType<typeof harness>;
export type World = Awaited<ReturnType<Harness["open"]>>;

export const errorCode = (error: any): string | undefined => error?.error?.errorCode?.code;
