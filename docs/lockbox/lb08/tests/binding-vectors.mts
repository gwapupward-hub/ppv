/**
 * LB-08, CR-05: test vectors for the PROPOSED terms commitment. Not a program
 * and not the binding: it fixes the bytes so that two implementations can be compared.
 *   node --import tsx binding-vectors.mts write   writes binding-vectors.json
 *   node --import tsx binding-vectors.mts check   recomputes it; with PPV_WEB=<gwapspot-web clone>
 *                                                also shows today's check accepting a wrong amount
 *   python3 binding_vectors.py                   the second implementation
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

export type Milestone = { amount: string; deliveryDeadline: string; workHash: string };
export type Terms = {
  escrowProgram: string; commerceAgreement: string; commerceVersion: number; rulesVersion: number;
  buyer: string; seller: string; tokenProgram: string; mint: string; amount: string;
  agreementType: number; settlementPolicy: number; evidencePolicy: number; disputePolicy: number;
  deliveryDeadline: string; graceSeconds: string; reviewSeconds: string;
  redeliverySeconds: string; redeliveryCount: number; milestones: Milestone[];
};
const sha = (...parts: Buffer[]) => createHash("sha256").update(Buffer.concat(parts)).digest();
const tag = (name: string) => sha(Buffer.from(name, "ascii"));
const key = (hex: string) => {
  assert.match(hex, /^[0-9a-f]{64}$/);
  return Buffer.from(hex, "hex");
};
const int = (value: number | string, bytes: number, signed = false) => {
  const n = BigInt(value);
  const [min, max] = signed ? [-(1n << 63n), (1n << 63n) - 1n] : [0n, (1n << BigInt(8 * bytes)) - 1n];
  assert.ok(n >= min && n <= max, `out of range: ${value}`);
  const out = Buffer.alloc(8);
  signed ? out.writeBigInt64LE(n) : out.writeBigUInt64LE(n);
  return out.subarray(0, bytes);
};

export function schedule(t: Terms): Buffer {
  return t.milestones.reduce<Buffer>(
    (root, m, i) => sha(tag("ppv:escrow-milestone:v1"), root, int(i, 4), int(m.amount, 8), int(m.deliveryDeadline, 8, true), key(m.workHash)),
    sha(tag("ppv:escrow-schedule:v1"), key(t.commerceAgreement)),
  );
}
export function preimage(t: Terms): Buffer {
  return Buffer.concat([
    tag("ppv:escrow-terms:v1"), key(t.escrowProgram), key(t.commerceAgreement), int(t.commerceVersion, 4), int(t.rulesVersion, 1),
    key(t.buyer), key(t.seller), key(t.tokenProgram), key(t.mint), int(t.amount, 8),
    int(t.agreementType, 1), int(t.settlementPolicy, 1), int(t.evidencePolicy, 1), int(t.disputePolicy, 1),
    int(t.deliveryDeadline, 8, true), int(t.graceSeconds, 8, true), int(t.reviewSeconds, 8, true),
    int(t.redeliverySeconds, 8, true), int(t.redeliveryCount, 1), int(t.milestones.length, 4), schedule(t),
  ]);
}
export const commitment = (t: Terms) => sha(preimage(t)).toString("hex");

const h = (byte: string) => byte.repeat(32);
const base: Terms = {
  escrowProgram: h("e1"), commerceAgreement: h("c1"), commerceVersion: 3, rulesVersion: 1,
  buyer: h("b1"), seller: h("a1"), tokenProgram: h("06"), mint: h("d1"), amount: "2500000",
  agreementType: 2, settlementPolicy: 1, evidencePolicy: 1, disputePolicy: 0,
  deliveryDeadline: "1800086400", graceSeconds: "3600", reviewSeconds: "259200",
  redeliverySeconds: "604800", redeliveryCount: 2,
  milestones: [
    { amount: "1000000", deliveryDeadline: "1800086400", workHash: h("11") },
    { amount: "1500000", deliveryDeadline: "1800172800", workHash: h("22") },
  ],
};
const other: Partial<Record<keyof Terms, any>> = {
  escrowProgram: h("e2"), commerceAgreement: h("c2"), commerceVersion: 4, rulesVersion: 2, buyer: h("b2"), seller: h("a2"),
  tokenProgram: h("07"), mint: h("d2"), amount: "9999999", agreementType: 0, settlementPolicy: 0, evidencePolicy: 0, disputePolicy: 1,
  deliveryDeadline: "1800086401", graceSeconds: "3601", reviewSeconds: "259201", redeliverySeconds: "604801", redeliveryCount: 3,
};
const [m0, m1] = base.milestones as [Milestone, Milestone];
function cases(): { name: string; terms: Terms }[] {
  return [
    { name: "base", terms: base },
    ...Object.entries(other).map(([field, value]) => ({ name: `${field} changed`, terms: { ...base, [field]: value } as Terms })),
    { name: "buyer and seller swapped", terms: { ...base, buyer: base.seller, seller: base.buyer } },
    { name: "milestones reordered", terms: { ...base, milestones: [m1, m0] } },
    { name: "milestone amount moved to the other, same total", terms: { ...base, milestones: [{ ...m0, amount: "1000001" }, { ...m1, amount: "1499999" }] } },
    { name: "milestone deadline changed", terms: { ...base, milestones: [m0, { ...m1, deliveryDeadline: "1800172801" }] } },
    { name: "milestone work changed", terms: { ...base, milestones: [m0, { ...m1, workHash: h("23") }] } },
    { name: "milestone removed", terms: { ...base, milestones: [m0] } },
    { name: "no milestones", terms: { ...base, milestones: [] } },
  ];
}

const file = fileURLToPath(new URL("binding-vectors.json", import.meta.url));
const vectors = cases().map((c) => ({ ...c, preimage: preimage(c.terms).toString("hex"), commitment: commitment(c.terms) }));
if (process.argv[2] === "write") writeFileSync(file, JSON.stringify(vectors, null, 1) + "\n");
assert.deepEqual(JSON.parse(readFileSync(file, "utf8")), vectors);
assert.ok(vectors.every((v) => v.preimage.length === vectors[0]!.preimage.length), "every preimage has one fixed length");
assert.equal(new Set(vectors.map((v) => v.commitment)).size, vectors.length, "every change gives another commitment");
console.log(`${vectors.length} vectors, preimage ${vectors[0]!.preimage.length / 2} bytes, all commitments distinct`);

if (process.env.PPV_WEB) {
  const { assertCommerceEscrowBinding } = await import(`${process.env.PPV_WEB}/app/lib/ppv/commerce-binding.ts`);
  const signed = commitment(base);
  const shown = { ...base, amount: "9999999" };
  const snapshot = { buyerWallet: base.buyer, sellerWallet: base.seller, mint: base.mint, amountBaseUnits: shown.amount, scheduleHash: h("33") };
  const input = {
    agreement: { state: "executed", version: 3, partyA: base.buyer, partyB: base.seller, contentHash: h("44"), termsHash: signed },
    reviewedContentHash: h("44"), reviewedTermsHash: signed, reviewedTerms: snapshot, escrow: snapshot,
  };
  assert.equal(assertCommerceEscrowBinding(input).amountBaseUnits, "9999999");
  console.log("today's web check: signed 2500000, ACCEPTED 9999999");
  assert.notEqual(commitment(shown), signed);
  console.log("recomputing the commitment from what is shown: REFUSED, hashes differ");
}
