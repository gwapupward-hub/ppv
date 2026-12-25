/**
 * The upgrade path through a real Squads v4 multisig, with its time lock really
 * waited out. In process: throwaway members, no network, no authority changed.
 *
 *   node scripts/snapshot-squads.mjs <dir>        (read-only, once)
 *   PPV_SQUADS_SNAPSHOT=<dir> PPV_RECOVERY_SO=<recovery .so> \
 *     npm run test:svm -- tests/rehearsal/governance.ts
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

describe("upgrade governance", () => {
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

  for (const [label, size, threshold, hours, name] of [
    ["Core, 2 of 3, 48 hours", 3, 2, 48, "ppv_core"],
    ["Commerce, 2 of 3, 48 hours", 3, 2, 48, "ppv_commerce"],
    ["Escrow, 3 of 5, 72 hours", 5, 3, 72, "ppv_escrow"],
  ] as const) {
    it(`${label}: upgrades only with the threshold and only after the wait`, async () => {
      const elf = candidate(name);
      // Any other valid program of this family stands in for the old release.
      const old = candidate(name === "ppv_core" ? "ppv_commerce" : "ppv_core");
      const c = await committee(size, threshold, hours * HOUR, Keypair.generate().publicKey, old);
      assert.ok(runs(await c.running(), old));
      const outsider = Keypair.generate();
      svm.airdrop(address(outsider.publicKey.toBase58()), lamports(BigInt(LAMPORTS_PER_SOL)));

      const proposal = await c.proposeUpgrade(c.buffer(elf));
      await refused(c.approve(proposal, outsider), /NotAMember/);
      for (let i = 0; i < threshold - 1; i += 1) await c.approve(proposal, c.members[i]!);
      await refused(c.approve(proposal, c.members[0]!), /AlreadyApproved/);
      wait(hours * HOUR);
      await refused(c.execute(proposal, c.members[0]!), /InvalidProposalStatus/);

      // The wait starts at the last approval, not at the proposal.
      await c.approve(proposal, c.members[threshold - 1]!);
      wait(hours * HOUR - 1);
      await refused(c.execute(proposal, c.members[0]!), /TimeLockNotReleased/);
      assert.ok(runs(await c.running(), old), "nothing changed before the lock ended");
      wait(1);
      await refused(c.execute(proposal, outsider), /NotAMember/);
      await c.execute(proposal, c.members[0]!);
      assert.ok(runs(await c.running(), elf), "the program runs exactly the proposed bytes");
      await refused(c.execute(proposal, c.members[0]!), /InvalidProposalStatus|Account|null|Unable/i);
    });
  }

  describe("Escrow custody committee, 3 of 5, 72 hours", () => {
    const fresh = () => committee(5, 3, 72 * HOUR, Keypair.generate().publicKey, candidate("ppv_core"));
    const passed = async (c: Awaited<ReturnType<typeof fresh>>, proposal: bigint, from = 0) => {
      for (const member of c.members.slice(from, from + 3)) await c.approve(proposal, member);
    };

    it("the approved bytes cannot be changed during the wait", async () => {
      const c = await fresh();
      const buffer = c.buffer(candidate("ppv_escrow"));
      await passed(c, await c.proposeUpgrade(buffer));
      const operator = Keypair.generate();
      const write = Buffer.concat([u32(1), u32(0), u32(4), Buffer.alloc(4), Buffer.from("evil")]);
      await refused(
        send(
          [
            new TransactionInstruction({
              programId: LOADER,
              keys: [
                { pubkey: buffer, isSigner: false, isWritable: true },
                { pubkey: operator.publicKey, isSigner: true, isWritable: false },
              ],
              data: write,
            }),
          ],
          operator,
        ),
        /IncorrectAuthority|Incorrect authority/i,
      );
    });

    it("a buffer the operator still controls cannot be deployed", async () => {
      const c = await fresh();
      const proposal = await c.proposeUpgrade(c.buffer(candidate("ppv_escrow"), Keypair.generate().publicKey));
      await passed(c, proposal);
      wait(72 * HOUR);
      await refused(c.execute(proposal, c.members[0]!), /IncorrectAuthority|authority/i);
      assert.ok(runs(await c.running(), candidate("ppv_core")));
    });

    it("an approved upgrade can be called off while it waits", async () => {
      const c = await fresh();
      const proposal = await c.proposeUpgrade(c.buffer(candidate("ppv_escrow")));
      await passed(c, proposal);
      for (const member of c.members.slice(2)) await c.cancel(proposal, member);
      wait(72 * HOUR);
      await refused(c.execute(proposal, c.members[0]!), /InvalidProposalStatus/);
    });

    it("the time lock cannot be shortened faster than it runs", async () => {
      const c = await fresh();
      const change = await c.proposeConfig([{ __kind: "SetTimeLock", newTimeLock: 0 }]);
      await passed(c, change);
      wait(72 * HOUR - 1);
      await refused(c.executeConfig(change, c.members[0]!), /TimeLockNotReleased/);
      assert.equal((await c.account()).timeLock, 72 * HOUR);
    });

    it("two lost signers can be replaced, and doing so voids what was pending", async () => {
      const c = await fresh();
      const pending = await c.proposeUpgrade(c.buffer(candidate("ppv_escrow")));
      const [a, b, d, lost, stolen] = c.members as [Keypair, Keypair, Keypair, Keypair, Keypair];
      // A stolen key votes for its own proposal, and the three who remain rotate.
      await c.approve(pending, stolen);
      const replacements = [Keypair.generate(), Keypair.generate()];
      const change = await c.proposeConfig([
        ...replacements.map((m) => ({ __kind: "AddMember" as const, newMember: { key: m.publicKey, permissions: Permissions.all() } })),
        ...[lost, stolen].map((m) => ({ __kind: "RemoveMember" as const, oldMember: m.publicKey })),
      ]);
      for (const member of [a, b, d]) await c.approve(change, member);
      wait(72 * HOUR);
      await c.executeConfig(change, a);
      const account = await c.account();
      assert.equal(account.threshold, 3);
      assert.equal(account.members.length, 5);
      await refused(c.approve(pending, a), /StaleProposal/);
      await refused(c.approve(pending, stolen), /NotAMember/);
    });

    it("two stolen signers cannot upgrade, and three lost ones freeze it", async () => {
      const c = await fresh();
      const proposal = await c.proposeUpgrade(c.buffer(candidate("ppv_escrow")));
      await c.approve(proposal, c.members[0]!);
      await c.approve(proposal, c.members[1]!);
      wait(30 * 24 * HOUR);
      await refused(c.execute(proposal, c.members[0]!), /InvalidProposalStatus/);
    });
  });

  it("a pause stops new deposits while the fix waits, and reaches nothing else", async () => {
    const DAY = 24 * HOUR;
    const live = h.escrow.programId as PublicKey;
    const custody = await committee(5, 3, 72 * HOUR, live, candidate("ppv_escrow"));
    // Its own committee, two of five and no wait: it can only say "not now".
    const guards = await committee(5, 2, 0, Keypair.generate().publicKey, candidate("ppv_core"));
    svm.airdrop(address(custody.vault.toBase58()), lamports(BigInt(LAMPORTS_PER_SOL)));
    const call = (builder: any) => builder.instruction() as Promise<TransactionInstruction>;
    const naming = await call(
      h.escrow.methods.createPause(guards.vault).accounts({ upgradeAuthority: custody.vault, payer: custody.vault }),
    );
    const setup = await custody.propose([naming]);
    for (const member of custody.members.slice(0, 3)) await custody.approve(setup, member);
    await refused(custody.execute(setup, custody.members[0]!), /TimeLockNotReleased/);
    wait(72 * HOUR);
    await custody.execute(setup, custody.members[0]!);

    const inside = await h.open("escrow", { deadline: 30 * DAY });
    const waiting = await h.open("escrow", { deadline: 30 * DAY });
    await inside.fund();

    // A defect is found. The fix is proposed, and the guards act at once.
    const fix = await custody.proposeUpgrade(custody.buffer(recovery()));
    for (const member of custody.members.slice(0, 3)) await custody.approve(fix, member);
    const stop = await guards.propose([
      await call(h.escrow.methods.pauseIngress(new BN(72 * HOUR)).accounts({ authority: guards.vault })),
    ]);
    await guards.approve(stop, guards.members[0]!);
    await refused(guards.execute(stop, guards.members[0]!), /InvalidProposalStatus/);
    await guards.approve(stop, guards.members[1]!);
    await guards.execute(stop, guards.members[0]!);
    await refused(waiting.fund(), /IngressPaused/);
    await refused(h.open("escrow"), /IngressPaused/);

    // The guards cannot hold it longer, and cannot touch what is inside.
    wait(HOUR);
    const longer = await guards.propose([
      await call(h.escrow.methods.pauseIngress(new BN(72 * HOUR)).accounts({ authority: guards.vault })),
    ]);
    for (const member of guards.members.slice(0, 2)) await guards.approve(longer, member);
    await refused(guards.execute(longer, guards.members[0]!), /PauseCoolingDown/);
    await inside.complete();
    await inside.approve();
    await inside.settle();
    assert.equal((await inside.balances()).seller, AMOUNT);

    // The fix lands before the pause ends, so no deposit reaches the old build.
    wait(71 * HOUR);
    await refused(waiting.fund(), /IngressPaused/);
    await custody.execute(fix, custody.members[0]!);
    assert.ok(runs(await custody.running(), recovery()));
    await refused(waiting.fund(), /IngressClosed/);
    wait(HOUR);
    await refused(waiting.fund(), /IngressClosed/);
    // Put the candidate back for the next case.
    svm.addProgramFromFile(address(live.toBase58()), "target/deploy/ppv_escrow.so");
  });

  it("the recovery build goes through the same path, and live agreements still finish", async () => {
    const w = await h.open("escrow", { deadline: 30 * 24 * HOUR });
    await w.fund();
    const live = h.escrow.programId as PublicKey;
    const c = await committee(5, 3, 72 * HOUR, live, candidate("ppv_escrow"));
    const proposal = await c.proposeUpgrade(c.buffer(recovery()));
    for (const member of c.members.slice(0, 3)) await c.approve(proposal, member);

    // Without a pause, deposits stay open during the wait.
    const during = await h.open("escrow", { deadline: 30 * 24 * HOUR });
    await during.fund();

    wait(72 * HOUR);
    await c.execute(proposal, c.members[0]!);
    assert.ok(runs(await c.running(), recovery()));
    await refused(h.open("escrow"), /IngressClosed/);
    await w.complete();
    await w.approve();
    await w.settle();
    assert.equal((await w.balances()).seller, AMOUNT);
    await during.refund();
    assert.equal((await during.balances()).buyer, AMOUNT);
  });
});
