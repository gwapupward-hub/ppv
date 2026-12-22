/**
 * OF-ESC-01: reproduces current behaviour; it is not an invariant PPV wants.
 *
 * On a plain escrow the seller can move the whole vault to itself in one
 * transaction, with no buyer signature after funding and no window in which
 * `open_dispute` could land. Run explicitly; no release gate includes it:
 *
 *   PPV_ANCHOR_TEST_GLOB=tests/finality/*.ts anchor test
 *
 * If the program is changed to close this, this test should start failing and
 * be replaced by its inverse.
 */
import * as anchor from "@coral-xyz/anchor";
import { BN } from "@coral-xyz/anchor";
import { createAssociatedTokenAccount, createMint, getAccount, mintTo, TOKEN_PROGRAM_ID } from "@solana/spl-token";
import { Keypair, LAMPORTS_PER_SOL, PublicKey, SystemProgram, Transaction, sendAndConfirmTransaction } from "@solana/web3.js";
import assert from "node:assert/strict";

describe("OF-ESC-01 seller self-settlement (documents current behaviour)", () => {
  const provider = anchor.AnchorProvider.env();
  anchor.setProvider(provider);
  const escrow = anchor.workspace.PpvEscrow as any;
  const connection = provider.connection;
  const payer = (provider.wallet as anchor.Wallet).payer;

  it("lets the seller complete and settle atomically without the buyer", async () => {
    const buyer = Keypair.generate();
    const seller = Keypair.generate();
    for (const wallet of [buyer, seller]) {
      const latest = await connection.getLatestBlockhash("confirmed");
      const signature = await connection.requestAirdrop(wallet.publicKey, 5 * LAMPORTS_PER_SOL);
      await connection.confirmTransaction({ signature, ...latest }, "confirmed");
    }
    const mint = await createMint(connection, payer, payer.publicKey, null, 6);
    const buyerTokens = await createAssociatedTokenAccount(connection, payer, mint, buyer.publicKey);
    const sellerTokens = await createAssociatedTokenAccount(connection, payer, mint, seller.publicKey);
    await mintTo(connection, payer, mint, buyerTokens, payer, 1_000_000n);

    const id = new BN(41);
    const pda = (...seeds: Buffer[]) => PublicKey.findProgramAddressSync(seeds, escrow.programId)[0];
    const agreement = pda(Buffer.from("agreement"), buyer.publicKey.toBuffer(), id.toArrayLike(Buffer, "le", 8));
    const vaultAuthority = pda(Buffer.from("vault"), agreement.toBuffer());
    const vault = pda(Buffer.from("vault_token"), agreement.toBuffer());

    await escrow.methods
      .initializeAgreement(id, seller.publicKey, { escrow: {} }, new BN(1_000_000), Array(32).fill(7))
      .accounts({ creator: buyer.publicKey, mint, agreement, vaultAuthority, vault, tokenProgram: TOKEN_PROGRAM_ID, systemProgram: SystemProgram.programId })
      .signers([buyer])
      .rpc({ commitment: "confirmed" });
    await escrow.methods
      .fund()
      .accounts({ buyer: buyer.publicKey, agreement, mint, vault, funderTokenAccount: buyerTokens, tokenProgram: TOKEN_PROGRAM_ID })
      .signers([buyer])
      .rpc({ commitment: "confirmed" });

    const complete = await escrow.methods
      .markCompleted()
      .accounts({ seller: seller.publicKey, agreement })
      .instruction();
    const settle = await escrow.methods
      .settle()
      .accounts({ signer: seller.publicKey, agreement, mint, vault, vaultAuthority, sellerTokenAccount: sellerTokens, settlementProof: null, coreProof: null, tokenProgram: TOKEN_PROGRAM_ID })
      .instruction();
    await sendAndConfirmTransaction(connection, new Transaction().add(complete, settle), [seller], {
      commitment: "confirmed",
    });

    assert.equal((await getAccount(connection, sellerTokens, "confirmed")).amount, 1_000_000n);
    assert.equal((await getAccount(connection, vault, "confirmed")).amount, 0n);
  });
});
