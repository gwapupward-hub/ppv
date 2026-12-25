/** The evidence a delivery must carry, for suites whose subject is something else. */
import { PublicKey, SystemProgram } from "@solana/web3.js";
import { createHash } from "node:crypto";

const u32 = (n: number) => {
  const b = Buffer.alloc(4);
  b.writeUInt32LE(n);
  return b;
};
const pda = (program: PublicKey, ...seeds: Buffer[]) => PublicKey.findProgramAddressSync(seeds, program)[0];

export function evidenceAccounts(escrow: any, core: any, agreement: PublicKey, submitter: PublicKey, index: number) {
  const id = createHash("sha256")
    .update(Buffer.concat([Buffer.from("ppv:escrow:core-proof:v1"), agreement.toBuffer(), u32(index)]))
    .digest()
    .subarray(0, 16);
  return {
    evidence: pda(escrow.programId, Buffer.from("proof"), agreement.toBuffer(), u32(index)),
    coreProof: pda(core.programId, Buffer.from("proof"), submitter.toBuffer(), id),
  };
}

/**
 * Attaches evidence to a `markCompleted` or `submitMilestone` call. When the
 * signer is the seller, fresh evidence is committed in the same transaction, so
 * a refused delivery leaves none behind. Anyone else has none to offer, and the
 * call must be refused for who they are.
 */
export async function withEvidence(escrow: any, core: any, builder: any, agreement: PublicKey, signer: PublicKey) {
  const account = await escrow.account.escrowAgreement.fetchNullable(agreement, "confirmed");
  if (!account || !account.counterparty.equals(signer)) {
    return builder.accountsPartial({ evidence: null, coreProof: null });
  }
  const accounts = evidenceAccounts(escrow, core, agreement, signer, account.proofCount);
  const commit = await escrow.methods
    .submitProof(Array(32).fill(61), Array(32).fill(0))
    .accounts({
      submitter: signer,
      agreement,
      proof: accounts.evidence,
      coreProof: accounts.coreProof,
      coreEventAuthority: pda(core.programId, Buffer.from("__event_authority")),
      ppvCoreProgram: core.programId,
      systemProgram: SystemProgram.programId,
    })
    .instruction();
  return builder.accountsPartial(accounts).preInstructions([commit]);
}
