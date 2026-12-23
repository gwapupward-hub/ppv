/**
 * An in-process chain whose clock the test sets.
 *
 * The review period that may end in a release is at least 72 hours, which a
 * local validator cannot reach. LiteSVM runs the same compiled programs in the
 * same VM; this class gives it the few `Connection` methods Anchor and spl-token
 * use, so the harness and the suites are the ones the validator runs.
 */
import * as anchor from "@coral-xyz/anchor";
import { address, getTransactionDecoder } from "@solana/kit";
import {
  type AccountInfo,
  Connection,
  Keypair,
  LAMPORTS_PER_SOL,
  MessageV0,
  PublicKey,
  SendTransactionError,
  Transaction,
  VersionedTransaction,
} from "@solana/web3.js";
import { Clock, FailedTransactionMetadata, LiteSVM } from "litesvm";
import { readFileSync } from "node:fs";

const { bs58 } = anchor.utils.bytes;
const PROGRAMS = ["ppv_core", "ppv_escrow"] as const;

export class SvmConnection extends Connection {
  readonly svm = new LiteSVM();
  private readonly results = new Map<string, any>();

  constructor() {
    super("http://127.0.0.1:1", "confirmed"); // never contacted
    this.svm.withTransactionHistory(0n);
  }

  private read(key: PublicKey): AccountInfo<Buffer> | null {
    const account = this.svm.getAccount(address(key.toBase58()));
    if (!account.exists) return null;
    return {
      data: Buffer.from(account.data),
      executable: account.executable,
      lamports: Number(account.lamports),
      owner: new PublicKey(account.programAddress),
      rentEpoch: 0,
    };
  }
  override getAccountInfo = async (key: PublicKey) => this.read(key);
  override getAccountInfoAndContext = async (key: PublicKey) => ({ context: { slot: 0 }, value: this.read(key) }) as any;
  override getMultipleAccountsInfo = async (keys: PublicKey[]) => keys.map((key) => this.read(key));
  override getMinimumBalanceForRentExemption = async (size: number) =>
    Number(this.svm.minimumBalanceForRentExemption(BigInt(size)));
  override getLatestBlockhash = async () => ({ blockhash: this.svm.latestBlockhash() as string, lastValidBlockHeight: 1e9 });
  override requestAirdrop = async (key: PublicKey, lamports: number) => {
    this.svm.airdrop(address(key.toBase58()), BigInt(lamports) as any);
    return "airdrop";
  };
  override confirmTransaction = async () => ({ context: { slot: 0 }, value: { err: null } }) as any;
  override getTransaction = async (signature: string) => this.results.get(signature) ?? null;

  override sendTransaction = async (tx: any, signers?: any) => {
    if (tx instanceof Transaction) {
      tx.recentBlockhash = this.svm.latestBlockhash() as string;
      tx.feePayer ??= signers[0].publicKey;
      tx.sign(...signers);
    } else if (Array.isArray(signers)) tx.sign(signers);
    return this.sendRawTransaction(tx.serialize());
  };

  override sendRawTransaction = async (raw: Uint8Array | Buffer | number[]) => {
    const bytes = Uint8Array.from(raw);
    const result = this.svm.sendTransaction(getTransactionDecoder().decode(bytes) as any);
    // A new blockhash each time, so repeating an action is a new transaction.
    this.svm.expireBlockhash();
    const parsed = VersionedTransaction.deserialize(bytes);
    const signature = bs58.encode(parsed.signatures[0]!);
    if (result instanceof FailedTransactionMetadata) {
      throw new SendTransactionError({
        action: "send",
        signature,
        transactionMessage: `Transaction simulation failed: ${result.toString()}`,
        logs: result.meta().logs(),
      });
    }
    const message = parsed.message as MessageV0;
    this.results.set(signature, {
      slot: 0,
      transaction: { signatures: [signature], message },
      meta: {
        err: null,
        logMessages: result.logs(),
        computeUnitsConsumed: Number(result.computeUnitsConsumed()),
        innerInstructions: result.innerInstructions().map((list, index) => ({
          index,
          instructions: list.map((inner) => {
            const compiled = inner.instruction();
            return {
              programIdIndex: compiled.programIdIndex(),
              accounts: [...compiled.accounts()],
              data: bs58.encode(compiled.data()),
            };
          }),
        })),
      },
    });
    return signature;
  };

  /** As if the program had been deployed by `authority`. */
  setUpgradeAuthority(program: PublicKey, authority: PublicKey) {
    const loader = new PublicKey("BPFLoaderUpgradeab1e11111111111111111111111");
    const key = address(PublicKey.findProgramAddressSync([program.toBuffer()], loader)[0].toBase58());
    const account = this.svm.getAccount(key) as any;
    const data = Uint8Array.from(account.data);
    data.set([1, ...authority.toBytes()], 12);
    this.svm.setAccount({ ...account, data });
  }

  setTime(unixTimestamp: number) {
    const clock = this.svm.getClock();
    this.svm.setClock(
      new Clock(clock.slot, clock.epochStartTimestamp, clock.epoch, clock.leaderScheduleEpoch, BigInt(unixTimestamp)),
    );
  }
}

/** A fresh chain with the built programs loaded at the ids they declare. */
export function svmChain() {
  const connection = new SvmConnection();
  const payer = Keypair.generate();
  connection.svm.airdrop(address(payer.publicKey.toBase58()), BigInt(100_000 * LAMPORTS_PER_SOL) as any);
  connection.setTime(1_800_000_000);
  const provider = new anchor.AnchorProvider(connection, new anchor.Wallet(payer), { commitment: "confirmed" });
  const load = (name: (typeof PROGRAMS)[number]) => {
    const idl = JSON.parse(readFileSync(`target/idl/${name}.json`, "utf8"));
    connection.svm.addProgramFromFile(address(idl.address), `target/deploy/${name}.so`);
    return new anchor.Program(idl, provider) as any;
  };
  return { connection, provider, core: load("ppv_core"), escrow: load("ppv_escrow"), setTime: (at: number) => connection.setTime(at) };
}
export type SvmChain = ReturnType<typeof svmChain>;
