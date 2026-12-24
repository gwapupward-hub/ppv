/**
 * F-06: the proof lifecycle, attacked with random sequences.
 *
 * A separate suite with its own model, so the ordinary-escrow gate and its
 * model stay exactly as reviewed. The model below is written from
 * docs/state-machines.md and docs/security-model.md, not from the program.
 *
 * After every attempted action:
 *   PR-1  success or refusal matches the model;
 *   PR-2  a refused action changes no observed account (atomicity);
 *   PR-3  vault + seller balance is conserved, and the vault holds exactly what
 *         has not been released;
 *   PR-4  value never leaves on a citation that is unapproved, foreign,
 *         missing its Core record, or revoked (RR13-001);
 *   PR-5  a settlement records the proof it cited, and nothing else;
 *   PR-6  a payment cites only the evidence the buyer named when approving it,
 *         or none.
 *
 * Budget: PPV_PROOF_SEQUENCES, PPV_INVARIANT_SEEDS / PPV_INVARIANT_SEED,
 * PPV_PROOF_ACTIONS.
 */
import * as anchor from "@coral-xyz/anchor";
import { BN } from "@coral-xyz/anchor";
import { redeliveryFor, reviewFor } from "./model";
import {
  createAssociatedTokenAccount,
  createMint,
  getAccount,
  mintTo,
  TOKEN_PROGRAM_ID,
} from "@solana/spl-token";
import { Keypair, LAMPORTS_PER_SOL, PublicKey, SystemProgram } from "@solana/web3.js";
import { createHash, randomBytes } from "node:crypto";
import assert from "node:assert/strict";
import fc from "fast-check";
import { evidenceAccounts, withEvidence } from "../harness/evidence";

const AMOUNT = 1_000_000n;
const TRANCHE = AMOUNT / 2n;
const DEADLINE = new BN(Math.floor(Date.now() / 1000) + 90 * 86_400);

const SEQUENCES = Number(process.env.PPV_PROOF_SEQUENCES ?? 60);
const ACTIONS = Number(process.env.PPV_PROOF_ACTIONS ?? 14);
const SEEDS = (process.env.PPV_INVARIANT_SEED || process.env.PPV_INVARIANT_SEEDS || "20260912")
  .split(",")
  .map(Number);

type Actor = "buyer" | "seller" | "attacker";
type Citation = "none" | "p0" | "p1" | "foreign";
type CoreChoice = "matching" | "omitted" | "other" | "foreign" | "notCore";
type Action =
  | { kind: "submit"; actor: Actor }
  | { kind: "approve" | "reject" | "revoke"; actor: Actor; proof: number }
  | { kind: "fund" | "complete" | "cancel" | "refund" }
  | { kind: "settle"; actor: Actor; cite: Citation; core: CoreChoice }
  | { kind: "approveSettlement"; actor: Actor; cite: Citation; core: CoreChoice }
  | { kind: "milestone"; step: "submit"; index: number }
  | { kind: "milestone"; step: "approve"; index: number; cite: Citation; core: CoreChoice }
  | { kind: "settleMilestone"; actor: Actor; index: number; cite: Citation; core: CoreChoice };

type ModelProof = { submitter: Actor; status: "submitted" | "approved" | "rejected"; revoked: boolean; delivered: boolean };
type Model = {
  milestoneContract: boolean;
  state: "open" | "funded" | "completed" | "approved" | "settled" | "cancelled" | "refunded";
  proofs: ModelProof[];
  tranches: ("pending" | "submitted" | "approved" | "settled")[];
  paid: bigint;
  /** What the buyer's approval named: the settlement's, and each tranche's. */
  approvedCite: number | null;
  trancheCite: (number | null)[];
  citedBySettlement: number | null;
};

// docs/state-machines.md: proofs are legal from Funded, Completed and Approved (and Disputed, not modelled here).
const live = (m: Model) => m.state === "funded" || m.state === "completed" || m.state === "approved";
const isParty = (a: Actor) => a !== "attacker";
const indexOf = (cite: Citation) => (cite === "p0" ? 0 : cite === "p1" ? 1 : null);
const asApproved = (cite: Citation, approved: number | null) =>
  cite === "none" || indexOf(cite) === approved ? null : "ApprovedEvidenceMismatch";

/** Why a citation must be refused, or null when it is acceptable. */
function citationRefusal(m: Model, cite: Citation, core: CoreChoice): string | null {
  if (cite === "none") return core === "omitted" || core === "matching" ? null : "UnexpectedCoreProof";
  if (cite === "p0" && m.proofs.length < 1) return "missingAccount";
  if (cite === "p1" && m.proofs.length < 2) return "missingAccount";
  if (core === "omitted") return "CoreProofRequired";
  if (cite === "foreign") return "ProofAgreementMismatch";
  const proof = m.proofs[cite === "p0" ? 0 : 1]!;
  if (proof.status !== "approved") return "ProofNotApproved";
  if (core !== "matching") return "CoreProofMismatch";
  if (proof.revoked) return "CoreProofRevoked";
  return null;
}

/** Null means the program must accept the action. Mutates nothing. */
function refusal(m: Model, a: Action): string | null {
  switch (a.kind) {
    case "submit":
      return isParty(a.actor) && live(m) ? null : "refused";
    case "approve":
    case "reject": {
      const p = m.proofs[a.proof];
      return p && isParty(a.actor) && live(m) && a.actor !== p.submitter && p.status === "submitted"
        ? null
        : "refused";
    }
    case "revoke": {
      const p = m.proofs[a.proof];
      // ppv_core: only the author, only once. The escrow state is irrelevant.
      return p && a.actor === p.submitter && !p.revoked ? null : "refused";
    }
    case "fund":
      return m.state === "open" ? null : "refused";
    case "complete":
      return !m.milestoneContract && m.state === "funded" ? null : "refused";
    case "cancel":
      return m.state === "open" ? null : "refused";
    case "refund":
      return live(m) ? null : "refused";
    case "approveSettlement":
      if (a.actor !== "buyer" || m.state !== "completed") return "refused";
      return citationRefusal(m, a.cite, a.core);
    case "settle":
      if (!isParty(a.actor) || m.state !== "approved") return "refused";
      return citationRefusal(m, a.cite, a.core) ?? asApproved(a.cite, m.approvedCite);
    case "milestone": {
      if (!m.milestoneContract || m.state !== "funded") return "refused";
      const from = a.step === "submit" ? "pending" : "submitted";
      if (m.tranches[a.index] !== from) return "refused";
      return a.step === "submit" ? null : citationRefusal(m, a.cite, a.core);
    }
    case "settleMilestone":
      if (!m.milestoneContract || m.state !== "funded") return "refused";
      if (!isParty(a.actor) || m.tranches[a.index] !== "approved") return "refused";
      return citationRefusal(m, a.cite, a.core) ?? asApproved(a.cite, m.trancheCite[a.index]!);
  }
}

/** The seller delivers on its first usable evidence, or commits some for it. */
function deliverable(m: Model): number {
  const i = m.proofs.findIndex((p) => p.submitter === "seller" && p.status !== "rejected" && !p.revoked && !p.delivered);
  return i === -1 ? m.proofs.length : i;
}
function deliver(m: Model): void {
  const i = deliverable(m);
  if (i === m.proofs.length) m.proofs.push({ submitter: "seller", status: "submitted", revoked: false, delivered: true });
  else m.proofs[i]!.delivered = true;
}

function apply(m: Model, a: Action): void {
  switch (a.kind) {
    case "submit":
      m.proofs.push({ submitter: a.actor, status: "submitted", revoked: false, delivered: false });
      break;
    case "approve":
      m.proofs[a.proof]!.status = "approved";
      break;
    case "reject":
      m.proofs[a.proof]!.status = "rejected";
      break;
    case "revoke":
      m.proofs[a.proof]!.revoked = true;
      break;
    case "fund":
      m.state = "funded";
      break;
    case "complete":
      deliver(m);
      m.state = "completed";
      break;
    case "cancel":
      m.state = "cancelled";
      break;
    case "refund":
      m.state = "refunded";
      break;
    case "approveSettlement":
      m.state = "approved";
      m.approvedCite = indexOf(a.cite);
      break;
    case "settle":
      m.paid = AMOUNT;
      m.state = "settled";
      m.citedBySettlement = a.cite === "p0" ? 0 : a.cite === "p1" ? 1 : null;
      break;
    case "milestone":
      if (a.step === "submit") deliver(m);
      m.tranches[a.index] = a.step === "submit" ? "submitted" : "approved";
      if (a.step === "approve") m.trancheCite[a.index] = indexOf(a.cite);
      break;
    case "settleMilestone":
      m.tranches[a.index] = "settled";
      m.paid += TRANCHE;
      m.citedBySettlement = a.cite === "p0" ? 0 : a.cite === "p1" ? 1 : null;
      if (m.tranches.every((t) => t === "settled")) m.state = "settled";
      break;
  }
}

const actor = fc.oneof(
  { weight: 5, arbitrary: fc.constant<Actor>("buyer") },
  { weight: 5, arbitrary: fc.constant<Actor>("seller") },
  { weight: 1, arbitrary: fc.constant<Actor>("attacker") },
);
const proofIndex = fc.constantFrom(0, 1);
const citation = fc.oneof(
  { weight: 2, arbitrary: fc.constant<Citation>("none") },
  { weight: 6, arbitrary: fc.constant<Citation>("p0") },
  { weight: 2, arbitrary: fc.constant<Citation>("p1") },
  { weight: 1, arbitrary: fc.constant<Citation>("foreign") },
);
const coreChoice = fc.oneof(
  { weight: 7, arbitrary: fc.constant<CoreChoice>("matching") },
  { weight: 1, arbitrary: fc.constant<CoreChoice>("omitted") },
  { weight: 1, arbitrary: fc.constant<CoreChoice>("other") },
  { weight: 1, arbitrary: fc.constant<CoreChoice>("foreign") },
  { weight: 1, arbitrary: fc.constant<CoreChoice>("notCore") },
);
const action: fc.Arbitrary<Action> = fc.oneof(
  { weight: 2, arbitrary: fc.record({ kind: fc.constant("submit" as const), actor }) },
  { weight: 2, arbitrary: fc.record({ kind: fc.constant("approve" as const), actor, proof: proofIndex }) },
  { weight: 1, arbitrary: fc.record({ kind: fc.constant("reject" as const), actor, proof: proofIndex }) },
  { weight: 2, arbitrary: fc.record({ kind: fc.constant("revoke" as const), actor, proof: proofIndex }) },
  { weight: 1, arbitrary: fc.record({ kind: fc.constantFrom("fund" as const, "complete" as const, "cancel" as const, "refund" as const) }) },
  { weight: 5, arbitrary: fc.record({ kind: fc.constant("settle" as const), actor, cite: citation, core: coreChoice }) },
  { weight: 3, arbitrary: fc.record({ kind: fc.constant("approveSettlement" as const), actor, cite: citation, core: coreChoice }) },
  { weight: 1, arbitrary: fc.record({ kind: fc.constant("milestone" as const), step: fc.constant("submit" as const), index: proofIndex }) },
  { weight: 1, arbitrary: fc.record({ kind: fc.constant("milestone" as const), step: fc.constant("approve" as const), index: proofIndex, cite: citation, core: coreChoice }) },
  { weight: 5, arbitrary: fc.record({ kind: fc.constant("settleMilestone" as const), actor, index: proofIndex, cite: citation, core: coreChoice }) },
);

/** The canonical path to a settleable, proof-backed state; a random prefix of it is replayed first. */
function prefix(milestoneContract: boolean, approve: boolean, revoke: boolean, cited: boolean): Action[] {
  // The buyer's approval can only name evidence it has already accepted.
  const named = { cite: (approve && cited ? "p0" : "none") as Citation, core: "matching" as const };
  const evidence: Action[] = [
    { kind: "fund" },
    { kind: "submit", actor: "seller" },
    ...(approve ? [{ kind: "approve", actor: "buyer", proof: 0 } as Action] : []),
  ];
  const ready: Action[] = milestoneContract
    ? [
        { kind: "milestone", step: "submit", index: 0 },
        { kind: "milestone", step: "approve", index: 0, ...named },
      ]
    : [{ kind: "complete" }, { kind: "approveSettlement", actor: "buyer", ...named }];
  return [...evidence, ...ready, ...(revoke ? [{ kind: "revoke", actor: "seller", proof: 0 } as Action] : [])];
}

const party = fc.constantFrom<Actor>("buyer", "seller");

/** Settlement attempts straight after the prefix, so payouts and refusals are both reached. */
const scenario = fc.record({
  milestoneContract: fc.boolean(),
  approve: fc.oneof({ weight: 3, arbitrary: fc.constant(true) }, { weight: 1, arbitrary: fc.constant(false) }),
  revoke: fc.boolean(),
  cited: fc.oneof({ weight: 3, arbitrary: fc.constant(true) }, { weight: 1, arbitrary: fc.constant(false) }),
  depth: fc.oneof({ weight: 4, arbitrary: fc.constant(7) }, { weight: 1, arbitrary: fc.integer({ min: 0, max: 6 }) }),
  strike: fc.record({ actor, cite: citation, core: coreChoice }),
  // Then the same evidence with a wrong Core record, and a well-formed citation:
  // paid, or refused for revocation or for not being what the buyer approved.
  wrongCore: fc.option(
    fc.record({
      actor: party,
      cite: fc.constantFrom<Citation>("p0", "p0", "foreign"),
      core: fc.constantFrom<CoreChoice>("omitted", "other", "foreign", "notCore"),
    }),
    { nil: null, freq: 2 },
  ),
  wellFormed: fc.option(
    fc.record({ actor: party, cite: fc.constant<Citation>("p0"), core: fc.constant<CoreChoice>("matching") }),
    { nil: null, freq: 3 },
  ),
  tail: fc.array(action, { minLength: 1, maxLength: ACTIONS }),
});

const u32 = (n: number) => {
  const b = Buffer.alloc(4);
  b.writeUInt32LE(n);
  return b;
};

describe("PPV proof lifecycle invariants (F-06)", () => {
  const provider = anchor.AnchorProvider.env();
  anchor.setProvider(provider);
  const escrow = anchor.workspace.PpvEscrow as any;
  const core = anchor.workspace.PpvCore as any;
  const connection = provider.connection;
  const payer = (provider.wallet as anchor.Wallet).payer;

  const wallets = { buyer: Keypair.generate(), seller: Keypair.generate(), attacker: Keypair.generate() };
  let mint: PublicKey;
  let buyerTokens: PublicKey;
  let sellerTokens: PublicKey;
  let foreign: { proof: PublicKey; core: PublicKey };

  const pda = (program: PublicKey, ...seeds: (Buffer | Uint8Array)[]) =>
    PublicKey.findProgramAddressSync(seeds, program)[0];
  const proofPda = (agreement: PublicKey, i: number) =>
    pda(escrow.programId, Buffer.from("proof"), agreement.toBuffer(), u32(i));
  const corePda = (submitter: PublicKey, agreement: PublicKey, i: number) => {
    const id = createHash("sha256")
      .update(Buffer.concat([Buffer.from("ppv:escrow:core-proof:v1"), agreement.toBuffer(), u32(i)]))
      .digest()
      .subarray(0, 16);
    return pda(core.programId, Buffer.from("proof"), submitter.toBuffer(), id);
  };
  const milestonePda = (agreement: PublicKey, i: number) =>
    pda(escrow.programId, Buffer.from("milestone"), agreement.toBuffer(), u32(i));

  async function airdrop(key: PublicKey) {
    const latest = await connection.getLatestBlockhash("confirmed");
    const signature = await connection.requestAirdrop(key, 50 * LAMPORTS_PER_SOL);
    await connection.confirmTransaction({ signature, ...latest }, "confirmed");
  }

  async function newAgreement(milestoneContract: boolean) {
    const id = new BN(randomBytes(7));
    const creator = wallets.buyer.publicKey;
    const agreement = pda(escrow.programId, Buffer.from("agreement"), creator.toBuffer(), id.toArrayLike(Buffer, "le", 8));
    const vaultAuthority = pda(escrow.programId, Buffer.from("vault"), agreement.toBuffer());
    const vault = pda(escrow.programId, Buffer.from("vault_token"), agreement.toBuffer());
    await escrow.methods
      .initializeAgreement(
        id,
        wallets.seller.publicKey,
        milestoneContract ? { milestoneContract: {} } : { escrow: {} },
        new BN(AMOUNT.toString()),
        Array(32).fill(7),
      )
      .accounts({ creator, mint, agreement, vaultAuthority, vault, tokenProgram: TOKEN_PROGRAM_ID, systemProgram: SystemProgram.programId })
      .signers([wallets.buyer])
      .rpc({ commitment: "confirmed" });
    await escrow.methods
      .proposeTerms(DEADLINE, new BN(0), reviewFor(milestoneContract), { manual: {} }, redeliveryFor(milestoneContract))
      .accounts({ buyer: creator, agreement })
      .signers([wallets.buyer])
      .rpc({ commitment: "confirmed" });
    if (milestoneContract) {
      for (const i of [0, 1]) {
        await escrow.methods
          .createMilestone(new BN(TRANCHE.toString()), Array(32).fill(31 + i), DEADLINE)
          .accounts({ creator, agreement, milestone: milestonePda(agreement, i), systemProgram: SystemProgram.programId })
          .signers([wallets.buyer])
          .rpc({ commitment: "confirmed" });
      }
    }
    await escrow.methods
      .acceptTerms(DEADLINE, new BN(0), reviewFor(milestoneContract), { manual: {} }, redeliveryFor(milestoneContract), new BN(AMOUNT.toString()), Array(32).fill(7), milestoneContract ? 2 : 0)
      .accounts({ signer: wallets.seller.publicKey, agreement })
      .signers([wallets.seller])
      .rpc({ commitment: "confirmed" });
    return { agreement, vaultAuthority, vault };
  }

  type World = Awaited<ReturnType<typeof newAgreement>>;

  function submitProof(world: World, signer: Keypair, index: number) {
    return escrow.methods
      .submitProof(Array(32).fill(12), Array(32).fill(0))
      .accounts({
        submitter: signer.publicKey,
        agreement: world.agreement,
        proof: proofPda(world.agreement, index),
        coreProof: corePda(signer.publicKey, world.agreement, index),
        coreEventAuthority: pda(core.programId, Buffer.from("__event_authority")),
        ppvCoreProgram: core.programId,
        systemProgram: SystemProgram.programId,
      })
      .signers([signer])
      .rpc({ commitment: "confirmed" });
  }

  async function delivery(world: World, m: Model, builder: any): Promise<string> {
    const i = deliverable(m);
    const signed = builder.signers([wallets.seller]);
    const ready =
      i < m.proofs.length
        ? signed.accountsPartial(evidenceAccounts(escrow, core, world.agreement, wallets.seller.publicKey, i))
        : await withEvidence(escrow, core, signed, world.agreement, wallets.seller.publicKey);
    return ready.rpc({ commitment: "confirmed" });
  }

  function execute(world: World, m: Model, a: Action): Promise<string> {
    const commitment = { commitment: "confirmed" as const };
    const citationAccounts = (cite: Citation, choice: CoreChoice) => {
      const index = cite === "p1" ? 1 : 0;
      const settlementProof =
        cite === "none" ? null : cite === "foreign" ? foreign.proof : proofPda(world.agreement, index);
      const submitter = wallets[m.proofs[index]?.submitter ?? "seller"].publicKey;
      const matching = cite === "foreign" ? foreign.core : corePda(submitter, world.agreement, index);
      const coreProof =
        choice === "omitted" || (cite === "none" && choice === "matching")
          ? null
          : choice === "matching"
            ? matching
            : choice === "other"
              ? corePda(wallets.seller.publicKey, world.agreement, index === 0 ? 1 : 0)
              : choice === "foreign"
                ? foreign.core
                : world.vault;
      return { settlementProof, coreProof };
    };

    switch (a.kind) {
      case "submit":
        return submitProof(world, wallets[a.actor], m.proofs.length);
      case "approve":
      case "reject": {
        const method = a.kind === "approve" ? escrow.methods.approveProof() : escrow.methods.rejectProof();
        return method
          .accounts({ decider: wallets[a.actor].publicKey, agreement: world.agreement, proof: proofPda(world.agreement, a.proof) })
          .signers([wallets[a.actor]])
          .rpc(commitment);
      }
      case "revoke": {
        const submitter = wallets[m.proofs[a.proof]?.submitter ?? a.actor].publicKey;
        return core.methods
          .revokeProof()
          .accounts({ authority: wallets[a.actor].publicKey, proof: corePda(submitter, world.agreement, a.proof) })
          .signers([wallets[a.actor]])
          .rpc(commitment);
      }
      case "fund":
        return escrow.methods
          .fund()
          .accounts({ buyer: wallets.buyer.publicKey, agreement: world.agreement, mint, vault: world.vault, funderTokenAccount: buyerTokens, tokenProgram: TOKEN_PROGRAM_ID })
          .signers([wallets.buyer])
          .rpc(commitment);
      case "complete":
        return delivery(
          world,
          m,
          escrow.methods.markCompleted().accounts({ seller: wallets.seller.publicKey, agreement: world.agreement }),
        );
      case "cancel":
        return escrow.methods
          .cancel()
          .accounts({ creator: wallets.buyer.publicKey, agreement: world.agreement })
          .signers([wallets.buyer])
          .rpc(commitment);
      case "refund":
        return escrow.methods
          .refund()
          .accounts({ seller: wallets.seller.publicKey, agreement: world.agreement, mint, vault: world.vault, vaultAuthority: world.vaultAuthority, buyerTokenAccount: buyerTokens, tokenProgram: TOKEN_PROGRAM_ID })
          .signers([wallets.seller])
          .rpc(commitment);
      case "settle":
        return escrow.methods
          .settle()
          .accounts({ signer: wallets[a.actor].publicKey, agreement: world.agreement, mint, vault: world.vault, vaultAuthority: world.vaultAuthority, sellerTokenAccount: sellerTokens, ...citationAccounts(a.cite, a.core), tokenProgram: TOKEN_PROGRAM_ID })
          .signers([wallets[a.actor]])
          .rpc(commitment);
      case "approveSettlement":
        return escrow.methods
          .approveSettlement(new BN(AMOUNT.toString()), wallets.seller.publicKey, Array(32).fill(7))
          .accounts({ buyer: wallets[a.actor].publicKey, agreement: world.agreement, ...citationAccounts(a.cite, a.core) })
          .signers([wallets[a.actor]])
          .rpc(commitment);
      case "milestone": {
        const milestone = milestonePda(world.agreement, a.index);
        if (a.step === "submit") {
          return delivery(
            world,
            m,
            escrow.methods.submitMilestone().accounts({ signer: wallets.seller.publicKey, agreement: world.agreement, milestone }),
          );
        }
        // Nothing is rejected here, so a submitted tranche is on submission 1.
        return escrow.methods
          .approveMilestone(1, new BN(TRANCHE.toString()), wallets.seller.publicKey, Array(32).fill(31 + a.index))
          .accounts({ signer: wallets.buyer.publicKey, agreement: world.agreement, milestone, ...citationAccounts(a.cite, a.core) })
          .signers([wallets.buyer])
          .rpc(commitment);
      }
      case "settleMilestone":
        return escrow.methods
          .settleMilestone()
          .accounts({ signer: wallets[a.actor].publicKey, agreement: world.agreement, milestone: milestonePda(world.agreement, a.index), mint, vault: world.vault, vaultAuthority: world.vaultAuthority, sellerTokenAccount: sellerTokens, ...citationAccounts(a.cite, a.core), tokenProgram: TOKEN_PROGRAM_ID })
          .signers([wallets[a.actor]])
          .rpc(commitment);
    }
  }

  /** Every account an action could change, as one comparable string. */
  async function observe(world: World) {
    const keys = [
      world.agreement,
      world.vault,
      buyerTokens,
      sellerTokens,
      ...[0, 1].flatMap((i) => [
        proofPda(world.agreement, i),
        milestonePda(world.agreement, i),
        corePda(wallets.buyer.publicKey, world.agreement, i),
        corePda(wallets.seller.publicKey, world.agreement, i),
      ]),
    ];
    const infos = await connection.getMultipleAccountsInfo(keys, "confirmed");
    return infos.map((info) => info?.data.toString("base64") ?? "-").join("|");
  }

  const balance = async (key: PublicKey) => (await getAccount(connection, key, "confirmed")).amount;

  const coverage = new Map<string, number>();
  const count = (name: string) => coverage.set(name, (coverage.get(name) ?? 0) + 1);

  before(async () => {
    for (const wallet of Object.values(wallets)) await airdrop(wallet.publicKey);
    mint = await createMint(connection, payer, payer.publicKey, null, 6);
    buyerTokens = await createAssociatedTokenAccount(connection, payer, mint, wallets.buyer.publicKey);
    sellerTokens = await createAssociatedTokenAccount(connection, payer, mint, wallets.seller.publicKey);
    await mintTo(connection, payer, mint, buyerTokens, payer, AMOUNT * 10_000n);

    // Approved evidence that belongs to a different agreement.
    const other = await newAgreement(false);
    await escrow.methods
      .fund()
      .accounts({ buyer: wallets.buyer.publicKey, agreement: other.agreement, mint, vault: other.vault, funderTokenAccount: buyerTokens, tokenProgram: TOKEN_PROGRAM_ID })
      .signers([wallets.buyer])
      .rpc({ commitment: "confirmed" });
    await submitProof(other, wallets.seller, 0);
    foreign = { proof: proofPda(other.agreement, 0), core: corePda(wallets.seller.publicKey, other.agreement, 0) };
    await escrow.methods
      .approveProof()
      .accounts({ decider: wallets.buyer.publicKey, agreement: other.agreement, proof: foreign.proof })
      .signers([wallets.buyer])
      .rpc({ commitment: "confirmed" });
  });

  for (const seed of SEEDS) {
    it(`holds PR-1 … PR-6 (seed ${seed})`, async () => {
      await fc.assert(
        fc.asyncProperty(scenario, async ({ milestoneContract, approve, revoke, cited, depth, strike, wrongCore, wellFormed, tail }) => {
          const world = await newAgreement(milestoneContract);
          const m: Model = { milestoneContract, state: "open", proofs: [], tranches: ["pending", "pending"], paid: 0n, approvedCite: null, trancheCite: [null, null], citedBySettlement: null };
          const total = (await balance(sellerTokens)) + (await balance(world.vault));
          const sellerStart = await balance(sellerTokens);
          let funded = false;

          for (const [step, a] of [
            ...prefix(milestoneContract, approve, revoke, cited).slice(0, depth),
            ...[strike, wrongCore, wellFormed]
              .filter((x) => x !== null)
              .map((x) => (milestoneContract ? { kind: "settleMilestone", index: 0, ...x } : { kind: "settle", ...x }) as Action),
            ...tail,
          ].entries()) {
            // The program assigns the next index; the model tracks two.
            if (a.kind === "submit" && m.proofs.length >= 2) continue;
            const expected = refusal(m, a);
            const before = await observe(world);
            let error: any = null;
            try {
              await execute(world, m, a);
            } catch (caught) {
              error = caught;
            }
            const where = `step ${step} ${JSON.stringify(a)} model=${expected}`;
            const code: string | undefined = error?.error?.errorCode?.code;
            count("attempted");

            // PR-1 / PR-4
            assert.equal(error === null, expected === null, `${where}: program ${error ? `refused ${code ?? error}` : "accepted"}`);
            if (expected !== null) {
              // PR-2
              assert.equal(await observe(world), before, `${where}: refused action changed state`);
              if (a.kind === "settle" || a.kind === "settleMilestone" || a.kind === "approveSettlement") {
                count(`refused:${expected}`);
                // The revocation must be the reason, not an incidental failure.
                if (expected === "CoreProofRevoked") assert.equal(code, "CoreProofRevoked", where);
              }
              continue;
            }

            apply(m, a);
            count(`ok:${a.kind}${"cite" in a && a.cite !== "none" ? ":cited" : ""}`);
            if (a.kind === "fund") funded = true;

            // PR-3
            const vault = await balance(world.vault);
            const seller = await balance(sellerTokens);
            if (funded && m.state !== "refunded") {
              assert.equal(vault, AMOUNT - m.paid, `${where}: vault`);
              assert.equal(seller - sellerStart, m.paid, `${where}: seller`);
              assert.equal(seller + vault, total + AMOUNT, `${where}: conservation`);
            }
            // PR-5: a tranche records its citation on the milestone; the
            // agreement records one only when the last payout finishes it.
            if (a.kind === "settle" || a.kind === "settleMilestone") {
              const account = await escrow.account.escrowAgreement.fetch(world.agreement, "confirmed");
              const cited = m.citedBySettlement === null ? PublicKey.default : proofPda(world.agreement, m.citedBySettlement);
              const onAgreement = m.state === "settled" ? cited : PublicKey.default;
              assert.equal(account.settlementProof.toBase58(), onAgreement.toBase58(), `${where}: agreement citation`);
              if (a.kind === "settleMilestone") {
                const tranche = await escrow.account.milestone.fetch(milestonePda(world.agreement, a.index), "confirmed");
                assert.equal(tranche.proof.toBase58(), cited.toBase58(), `${where}: tranche citation`);
              }
            }
          }
        }),
        { seed, numRuns: SEQUENCES, endOnFailure: true },
      );
    });
  }

  after(() => {
    const got = Object.fromEntries([...coverage].sort());
    console.log(`PROOF_COVERAGE ${JSON.stringify(got)}`);
    // Reach floors: a run that never got here proved nothing about these.
    const floors = [
      "ok:submit",
      "ok:approve",
      "ok:revoke",
      "ok:approveSettlement:cited",
      "ok:milestone:cited",
      "ok:settle:cited",
      "ok:settleMilestone:cited",
      "refused:CoreProofRevoked",
      "refused:CoreProofRequired",
      "refused:CoreProofMismatch",
      "refused:ProofNotApproved",
      "refused:ApprovedEvidenceMismatch",
      "refused:ProofAgreementMismatch",
    ];
    const missed = floors.filter((name) => !got[name]);
    assert.deepEqual(missed, [], `proof lifecycle never reached: ${missed.join(", ")}`);
  });
});
