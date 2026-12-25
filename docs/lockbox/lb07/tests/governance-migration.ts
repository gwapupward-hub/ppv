/**
 * LB-07: changing today's real Escrow multisig (2 of 3, no wait) into the approved
 * one (3 of 5, 72 hours). Local rehearsal with throwaway members and the exact Squads
 * program devnet runs. The helpers are those of governance.ts at 53d6e7a, unchanged.
 * To repeat: put it in tests/rehearsal/ of a clean clone and run it like governance.ts.
 */
import { BN } from "@coral-xyz/anchor";
import * as multisig from "@sqds/multisig";
import { address, lamports } from "@solana/kit";
import {
  Keypair,
  LAMPORTS_PER_SOL,
  PublicKey,
  SystemProgram,
  SYSVAR_CLOCK_PUBKEY,
  SYSVAR_RENT_PUBKEY,
  Transaction,
  TransactionInstruction,
  TransactionMessage,
} from "@solana/web3.js";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { svmChain } from "../harness/litesvm";
import { AMOUNT, harness } from "../harness/world";

const HOUR = 3_600;
const LOADER = new PublicKey("BPFLoaderUpgradeab1e11111111111111111111111");
const { Permissions } = multisig.types;
const env = (name: string) => {
  const value = process.env[name];
  assert.ok(value, `${name} is required`);
  return value;
};
const key32 = (key: PublicKey) => key.toBuffer();
const u32 = (n: number) => {
  const b = Buffer.alloc(4);
  b.writeUInt32LE(n);
  return b;
};

describe("LB-07 governance migration", () => {
  const chain = svmChain();
  const { connection } = chain;
  const { svm } = connection;
  const snapshot = env("PPV_SQUADS_SNAPSHOT");
  const h = harness(chain);
  const payer = Keypair.generate();
  let clock = 1_800_000_000;
  let slot = 1_000n;

  const put = (key: PublicKey, owner: PublicKey, data: Uint8Array, executable = false) =>
    svm.setAccount({
      address: address(key.toBase58()),
      programAddress: address(owner.toBase58()),
      data: Uint8Array.from(data),
      lamports: lamports(BigInt(10 * LAMPORTS_PER_SOL) * 10n),
      executable,
      space: BigInt(data.length),
    } as any);
  const wait = (seconds: number) => {
    clock += seconds;
    chain.setTime(clock);
  };
  const nextSlot = () => {
    svm.warpToSlot((slot += 10n));
    chain.setTime(clock);
  };
  const send = (instructions: TransactionInstruction[], ...signers: Keypair[]) =>
    connection.sendTransaction(new Transaction().add(...instructions), [payer, ...signers]);
  async function refused(run: Promise<unknown>, reason: RegExp) {
    await assert.rejects(run, (error: any) => {
      const text = `${error.message} ${(error.logs ?? []).join(" ")}`;
      assert.match(text, reason);
      return true;
    });
  }
  const programData = (id: PublicKey) => PublicKey.findProgramAddressSync([key32(id)], LOADER)[0];

  before(async () => {
    await h.setup();
    svm.airdrop(address(payer.publicKey.toBase58()), lamports(BigInt(1_000 * LAMPORTS_PER_SOL)));
    svm.addProgramFromFile(address(multisig.PROGRAM_ID.toBase58()), `${snapshot}/squads.so`);
    for (const { pubkey, owner, data } of JSON.parse(readFileSync(`${snapshot}/accounts.json`, "utf8"))) {
      put(new PublicKey(pubkey), new PublicKey(owner), Buffer.from(data, "base64"));
    }
    nextSlot();
  });

  /** A committee holding the upgrade authority of `program`, which runs `elf`. */
  async function committee(size: number, threshold: number, timeLock: number, program: PublicKey, elf: Buffer) {
    const members = Array.from({ length: size }, () => Keypair.generate());
    for (const m of members) svm.airdrop(address(m.publicKey.toBase58()), lamports(BigInt(10 * LAMPORTS_PER_SOL)));
    const createKey = Keypair.generate();
    const [multisigPda] = multisig.getMultisigPda({ createKey: createKey.publicKey });
    const [vault] = multisig.getVaultPda({ multisigPda, index: 0 });
    const config = multisig.accounts.ProgramConfig.fromAccountInfo(
      (await connection.getAccountInfo(multisig.getProgramConfigPda({})[0]))!,
    )[0];
    await send(
      [
        multisig.instructions.multisigCreateV2({
          treasury: config.treasury,
          creator: payer.publicKey,
          multisigPda,
          configAuthority: null,
          threshold,
          members: members.map((m) => ({ key: m.publicKey, permissions: Permissions.all() })),
          timeLock,
          createKey: createKey.publicKey,
          rentCollector: null,
        }),
      ],
      createKey,
    );

    // Room to grow: in process the loader does not resize. governance-localnet does.
    const slotBytes = Buffer.alloc(8);
    put(programData(program), LOADER, Buffer.concat([u32(3), slotBytes, Buffer.from([1]), key32(vault), elf, Buffer.alloc(800_000)]));
    put(program, LOADER, Buffer.concat([u32(2), key32(programData(program))]), true);

    const c = {
      members,
      multisigPda,
      vault,
      account: async () => multisig.accounts.Multisig.fromAccountInfo((await connection.getAccountInfo(multisigPda))!)[0],
      /** A buffer written by an operator and handed to the vault. */
      buffer: (bytes: Buffer, authority = vault) => {
        const buffer = Keypair.generate().publicKey;
        put(buffer, LOADER, Buffer.concat([u32(1), Buffer.from([1]), key32(authority), bytes]));
        return buffer;
      },
      next: async () => BigInt((await c.account()).transactionIndex.toString()) + 1n,
      proposeUpgrade: (buffer: PublicKey, member = members[0]!) => {
        const upgrade = new TransactionInstruction({
          programId: LOADER,
          keys: [
            ...[programData(program), program, buffer, vault].map((pubkey) => ({ pubkey, isSigner: false, isWritable: true })),
            ...[SYSVAR_RENT_PUBKEY, SYSVAR_CLOCK_PUBKEY].map((pubkey) => ({ pubkey, isSigner: false, isWritable: false })),
            { pubkey: vault, isSigner: true, isWritable: false },
          ],
          data: u32(3),
        });
        return c.propose([upgrade], member);
      },
      propose: async (instructions: TransactionInstruction[], member = members[0]!) => {
        const transactionIndex = await c.next();
        await send(
          [
            multisig.instructions.vaultTransactionCreate({
              multisigPda,
              transactionIndex,
              creator: member.publicKey,
              vaultIndex: 0,
              ephemeralSigners: 0,
              transactionMessage: new TransactionMessage({
                payerKey: vault,
                recentBlockhash: SystemProgram.programId.toBase58(),
                instructions,
              }),
            }),
            multisig.instructions.proposalCreate({ multisigPda, transactionIndex, creator: member.publicKey }),
          ],
          member,
        );
        return transactionIndex;
      },
      proposeConfig: async (actions: multisig.types.ConfigAction[], member = members[0]!) => {
        const transactionIndex = await c.next();
        await send(
          [
            multisig.instructions.configTransactionCreate({ multisigPda, transactionIndex, creator: member.publicKey, actions }),
            multisig.instructions.proposalCreate({ multisigPda, transactionIndex, creator: member.publicKey }),
          ],
          member,
        );
        return transactionIndex;
      },
      approve: (transactionIndex: bigint, member: Keypair) =>
        send([multisig.instructions.proposalApprove({ multisigPda, transactionIndex, member: member.publicKey })], member),
      cancel: (transactionIndex: bigint, member: Keypair) =>
        send([multisig.instructions.proposalCancelV2({ multisigPda, transactionIndex, member: member.publicKey })], member),
      execute: async (transactionIndex: bigint, member: Keypair) => {
        const { instruction } = await multisig.instructions.vaultTransactionExecute({
          connection, multisigPda, transactionIndex, member: member.publicKey,
        });
        nextSlot();
        await send([instruction], member);
        nextSlot();
      },
      executeConfig: (transactionIndex: bigint, member: Keypair) =>
        send([multisig.instructions.configTransactionExecute({ multisigPda, transactionIndex, member: member.publicKey, rentPayer: member.publicKey })], member),
      running: async () => {
        const data = (await connection.getAccountInfo(programData(program)))!.data;
        assert.ok(new PublicKey(data.subarray(13, 45)).equals(vault), "the vault still holds the upgrade authority");
        return data.subarray(45);
      },
    };
    nextSlot();
    return c;
  }
  const runs = (deployed: Buffer, elf: Buffer) =>
    deployed.subarray(0, elf.length).equals(elf) && deployed.subarray(elf.length).every((byte) => byte === 0);

  const candidate = (name: string) => readFileSync(`target/deploy/${name}.so`);
  const recovery = () => readFileSync(env("PPV_RECOVERY_SO"));

  const DAY3 = 72 * HOUR;
  const newcomers = () => Array.from({ length: 5 }, () => {
    const m = Keypair.generate();
    svm.airdrop(address(m.publicKey.toBase58()), lamports(BigInt(10 * LAMPORTS_PER_SOL)));
    return m;
  });
  const today = () => committee(3, 2, 0, h.escrow.programId, readFileSync(env("PPV_RELEASED_SO")));
  type C = Awaited<ReturnType<typeof today>>;
  const migrate = async (c: C, five: Keypair[]) => {
    const change = await c.proposeConfig([
      ...five.map((m) => ({ __kind: "AddMember" as const, newMember: { key: m.publicKey, permissions: Permissions.all() } })),
      ...c.members.map((m) => ({ __kind: "RemoveMember" as const, oldMember: m.publicKey })),
      { __kind: "ChangeThreshold", newThreshold: 3 },
      { __kind: "SetTimeLock", newTimeLock: DAY3 },
    ]);
    for (const m of c.members.slice(0, 2)) await c.approve(change, m);
    await c.executeConfig(change, c.members[0]!);
  };
  const passes = async (c: C, id: bigint, by: Keypair[]) => { for (const m of by) await c.approve(id, m); };

  it("today: two signers replace the program at once, with no warning", async () => {
    const c = await today();
    const elf = candidate("ppv_escrow");
    const id = await c.proposeUpgrade(c.buffer(elf));
    await passes(c, id, c.members.slice(0, 2));
    await c.execute(id, c.members[0]!);
    assert.ok(runs(await c.running(), elf));
  });

  it("option A: one proposal changes members, threshold and wait together; the upgrade authority stays the same", async () => {
    const c = await today();
    const five = newcomers();
    await migrate(c, five);
    const a = await c.account();
    assert.deepEqual([a.threshold, a.timeLock, a.members.length], [3, DAY3, 5]);
    assert.deepEqual(new Set(a.members.map((m) => m.key.toBase58())), new Set(five.map((m) => m.publicKey.toBase58())));
    const elf = candidate("ppv_escrow");
    const id = await c.proposeUpgrade(c.buffer(elf), five[0]!);
    await refused(c.approve(id, c.members[0]!), /NotAMember/);
    await passes(c, id, five.slice(0, 2));
    await refused(c.execute(id, five[0]!), /InvalidProposalStatus/);
    await passes(c, id, five.slice(2, 3));
    wait(DAY3 - 1);
    await refused(c.execute(id, five[0]!), /TimeLockNotReleased/);
    wait(1);
    await c.execute(id, five[0]!);
    assert.ok(runs(await c.running(), elf));
  });

  it("option A, trap: an upgrade the old signers had approved survives the change, unless it is cancelled", async () => {
    for (const cancel of [false, true]) {
      const c = await today();
      const five = newcomers();
      const elf = candidate("ppv_escrow");
      const id = await c.proposeUpgrade(c.buffer(elf));
      await passes(c, id, c.members.slice(0, 2));
      await migrate(c, five);
      await refused(c.execute(id, c.members[0]!), /NotAMember/);
      await refused(c.execute(id, five[0]!), /TimeLockNotReleased/);
      if (cancel) for (const m of five.slice(0, 3)) await c.cancel(id, m);
      wait(DAY3);
      if (cancel) { await refused(c.execute(id, five[0]!), /InvalidProposalStatus/); continue; }
      await c.execute(id, five[0]!);
      assert.ok(runs(await c.running(), elf), "one new member alone could execute it");
    }
  });

  it("option B: the authority can be handed to a new multisig, but only without its consent", async () => {
    const c = await today();
    const other = await committee(5, 3, DAY3, Keypair.generate().publicKey, candidate("ppv_core"));
    const pd = programData(h.escrow.programId);
    const hand = (kind: number) => c.propose([new TransactionInstruction({
      programId: LOADER,
      keys: [
        { pubkey: pd, isSigner: false, isWritable: true },
        { pubkey: c.vault, isSigner: true, isWritable: false },
        { pubkey: other.vault, isSigner: kind === 7, isWritable: false },
      ],
      data: u32(kind),
    })]);
    // SetAuthorityChecked wants both to sign. A vault signs only inside its own multisig.
    const checked = await hand(7);
    await passes(c, checked, c.members.slice(0, 2));
    await refused(c.execute(checked, c.members[0]!), /signature verif|Missing signature|missing required signature|unknown signer/i);
    const unchecked = await hand(4);
    await passes(c, unchecked, c.members.slice(0, 2));
    await c.execute(unchecked, c.members[0]!);
    const data = (await connection.getAccountInfo(pd))!.data;
    assert.ok(new PublicKey(data.subarray(13, 45)).equals(other.vault));
  });

  it("three stolen signers of five: the two honest ones see it for 72 hours and cannot stop it", async () => {
    const c = await today();
    const five = newcomers();
    await migrate(c, five);
    const evil = candidate("ppv_commerce");
    const id = await c.proposeUpgrade(c.buffer(evil), five[0]!);
    await passes(c, id, five.slice(0, 3));
    for (const m of five.slice(3)) await c.cancel(id, m);
    const change = await c.proposeConfig([{ __kind: "RemoveMember", oldMember: five[0]!.publicKey }], five[3]!);
    await passes(c, change, five.slice(3));
    await refused(c.executeConfig(change, five[3]!), /InvalidProposalStatus/);
    wait(DAY3);
    await c.execute(id, five[0]!);
    assert.ok(runs(await c.running(), evil));
  });
});
