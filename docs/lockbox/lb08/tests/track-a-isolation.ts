/**
 * LB-08, CR-02: Track A runs on a chain that has no Escrow program.
 * Verification only: it changes no program and is not part of F1.
 * To repeat: copy to tests/svm/ of a clean clone of 53d6e7a with the published
 * binaries in target/, then PPV_CHAIN=svm mocha it like closure.ts. TRACK_A_BIN
 * names another directory with ppv_core.so and ppv_commerce.so to test instead.
 */
import * as anchor from "@coral-xyz/anchor";
import { address } from "@solana/kit";
import { Keypair, LAMPORTS_PER_SOL, PublicKey, SystemProgram } from "@solana/web3.js";
import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { SvmConnection } from "../harness/litesvm";

const BIN = process.env.TRACK_A_BIN ?? "target/deploy";
const ESCROW = new PublicKey(JSON.parse(readFileSync("target/idl/ppv_escrow.json", "utf8")).address);
const TOKEN_PROGRAMS = ["TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA", "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb"];
const sha = (...parts: (string | Buffer | Uint8Array)[]) =>
  [...createHash("sha256").update(Buffer.concat(parts.map((p) => Buffer.from(p as any)))).digest()];

describe("Track A without the Escrow program", () => {
  const connection = new SvmConnection();
  connection.setTime(1_800_000_000);
  const [a, b, stranger] = [Keypair.generate(), Keypair.generate(), Keypair.generate()];
  const provider = new anchor.AnchorProvider(connection, new anchor.Wallet(a), { commitment: "confirmed" });
  const load = (name: string) => {
    const idl = JSON.parse(readFileSync(`target/idl/${name}.json`, "utf8"));
    connection.svm.addProgramFromFile(address(idl.address), `${BIN}/${name}.so`);
    return new anchor.Program(idl, provider) as any;
  };
  const core = load("ppv_core");
  const commerce = load("ppv_commerce");
  const called = new Set<string>();
  const pda = (program: PublicKey, ...seeds: Uint8Array[]) => PublicKey.findProgramAddressSync(seeds, program)[0];
  const fails = (run: Promise<unknown>, code: string) =>
    assert.rejects(run, (e: any) => {
      const logs = [e.message, ...(e.logs ?? [])].join("\n");
      assert.match(logs, new RegExp(`Error Code: ${code}\\b`), logs);
      return true;
    });

  /** Sends, then notes every program the transaction ran. */
  async function send(builder: any, signer: Keypair): Promise<string> {
    const tx = await builder.transaction();
    tx.feePayer = signer.publicKey;
    const signature = await connection.sendTransaction(tx, [signer]);
    const seen = (await connection.getTransaction(signature)) as any;
    for (const line of seen.meta.logMessages) {
      const match = /^Program (\w{32,44}) invoke/.exec(line);
      if (match) called.add(match[1]!);
    }
    return signature;
  }
  const createProof = async (signer: Keypair, content: number[], context: number[], kind: object) => {
    const id = [...randomBytes(16)];
    const proof = pda(core.programId, Buffer.from("proof"), signer.publicKey.toBuffer(), Uint8Array.from(id));
    await send(core.methods.createProof(id, content, context, kind).accountsPartial({ authority: signer.publicKey, proof, systemProgram: SystemProgram.programId }), signer);
    return proof;
  };
  const createAgreement = async (content: number[], terms: number[]) => {
    const id = [...randomBytes(16)];
    const agreement = pda(commerce.programId, Buffer.from("agreement"), a.publicKey.toBuffer(), Uint8Array.from(id));
    await send(
      commerce.methods.createAgreement(id, b.publicKey, content, terms, new anchor.BN(1_800_000_000 + 86_400)).accountsPartial({ partyA: a.publicKey, agreement, systemProgram: SystemProgram.programId }),
      a,
    );
    return agreement;
  };
  const sign = (agreement: PublicKey, who: Keypair, version: number, content: number[], terms: number[]) =>
    send(commerce.methods.signAgreement(version, content, terms).accountsPartial({ signer: who.publicKey, agreement }), who);

  before(async () => {
    for (const k of [a, b, stranger]) connection.svm.airdrop(address(k.publicKey.toBase58()), BigInt(10 * LAMPORTS_PER_SOL) as any);
  });

  it("the chain has no Escrow program", async () => {
    assert.equal(await connection.getAccountInfo(ESCROW), null);
  });

  it("registers a proof that anyone can check from the account and the file alone", async () => {
    const file = Buffer.from("final deliverable, version 3");
    const proof = await createProof(a, sha(file), sha("client-1"), { deliverable: {} });
    const seen = await core.account.proofRecord.fetch(proof);
    assert.deepEqual([...seen.contentHash], sha(file));
    assert.notDeepEqual([...seen.contentHash], sha(Buffer.from("final deliverable, version 4")));
    assert.ok(seen.authority.equals(a.publicKey));
  });

  it("only the author can revoke a proof, once", async () => {
    const proof = await createProof(a, sha("draft"), sha("client-1"), { document: {} });
    const revoke = (who: Keypair) => send(core.methods.revokeProof().accountsPartial({ authority: who.publicKey, proof }), who);
    await assert.rejects(revoke(stranger), /Error Code: (ConstraintSeeds|ConstraintHasOne|Unauthorized)/);
    await revoke(a);
    assert.ok("revoked" in (await core.account.proofRecord.fetch(proof)).status);
    await assert.rejects(revoke(a), /Error Code: /);
  });

  it("creates, revises, signs and executes an agreement, and refuses what was not agreed", async () => {
    const [content1, terms1, content2, terms2] = [sha("text 1"), sha("amount 2500000"), sha("text 2"), sha("amount 3000000")];
    const agreement = await createAgreement(content1, terms1);
    await sign(agreement, a, 1, content1, terms1);
    await send(commerce.methods.proposeRevision(1, content2, terms2).accountsPartial({ signer: b.publicKey, agreement }), b);
    assert.equal((await commerce.account.agreement.fetch(agreement)).sigA, null, "a revision clears the signature");
    await fails(sign(agreement, a, 1, content2, terms2), "StaleVersion");
    await fails(sign(agreement, a, 2, content2, terms1), "TermsHashMismatch");
    await fails(sign(agreement, stranger, 2, content2, terms2), "NotAParty");
    await sign(agreement, a, 2, content2, terms2);
    await sign(agreement, b, 2, content2, terms2);
    const done = await commerce.account.agreement.fetch(agreement);
    assert.ok("executed" in done.state);
    await fails(send(commerce.methods.cancelAgreement().accountsPartial({ signer: a.publicKey, agreement }), a), "BadState");

    const bound = await createProof(a, [...done.termsHash], sha(agreement.toBuffer()), { agreement: {} });
    assert.deepEqual([...(await core.account.proofRecord.fetch(bound)).contentHash], terms2);
  });

  it("ran only Core, Commerce and the System Program: no token program, no Escrow", () => {
    const allowed = [core.programId.toBase58(), commerce.programId.toBase58(), SystemProgram.programId.toBase58()];
    assert.deepEqual([...called].sort(), allowed.sort());
    for (const id of [...TOKEN_PROGRAMS, ESCROW.toBase58()]) assert.ok(!called.has(id));
  });
});
