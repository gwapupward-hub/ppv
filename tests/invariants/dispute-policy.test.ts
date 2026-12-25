/**
 * A model of the dispute policy proposed in docs/lockbox/dispute-policy-proposal.md.
 * No program implements it. It exists so the proposal's claims about each
 * fallback are computed, not asserted.
 *
 * Every combination of work quality, dispute, resolver and fallback is walked.
 * Shares are of the disputed principal only: approved, expired and released
 * amounts never enter a dispute.
 */
import assert from "node:assert/strict";
import test from "node:test";

type Fallback = "none" | "buyer" | "seller" | "split";
type Resolver = "honest" | "absent" | "sides-with-buyer" | "sides-with-seller";
type Outcome = { seller: number; locked: boolean; days: number };

const FALLBACKS: Fallback[] = ["none", "buyer", "seller", "split"];
const RESOLVERS: Resolver[] = ["honest", "absent", "sides-with-buyer", "sides-with-seller"];
const RESOLVER_WINDOW_DAYS = 14;

/** What the seller is left with when neither party concedes. `good`: the work was as agreed. */
function stubborn(good: boolean, resolver: Resolver, fallback: Fallback): Outcome {
  const decided = { honest: good ? 1 : 0, "sides-with-buyer": 0, "sides-with-seller": 1, absent: null }[resolver];
  if (decided !== null) return { seller: decided, locked: false, days: RESOLVER_WINDOW_DAYS };
  if (fallback === "none") return { seller: 0, locked: true, days: Infinity };
  return { seller: { buyer: 0, seller: 1, split: 0.5 }[fallback], locked: false, days: RESOLVER_WINDOW_DAYS };
}
/** What a dishonest party keeps that it was not due, as a share. */
const buyerGain = (resolver: Resolver, fallback: Fallback) => {
  const o = stubborn(true, resolver, fallback);
  return o.locked ? 0 : 1 - o.seller;
};
const sellerGain = (resolver: Resolver, fallback: Fallback) => {
  const o = stubborn(false, resolver, fallback);
  return o.locked ? 0 : o.seller;
};

test("without a fallback, an absent resolver locks the money for good", () => {
  for (const good of [true, false]) assert.ok(stubborn(good, "absent", "none").locked);
});

test("with any fallback, every dispute ends within the resolver's window", () => {
  for (const good of [true, false])
    for (const resolver of RESOLVERS)
      for (const fallback of FALLBACKS.filter((f) => f !== "none"))
        assert.ok(stubborn(good, resolver, fallback).days <= RESOLVER_WINDOW_DAYS);
});

test("each one-sided fallback hands one dishonest party everything when the resolver is absent", () => {
  assert.equal(buyerGain("absent", "buyer"), 1, "dispute, wait, keep the work and the money");
  assert.equal(sellerGain("absent", "seller"), 1, "deliver nothing useful, wait, be paid");
});

test("a split halves the worst case for both, and is never exact for either", () => {
  assert.equal(Math.max(buyerGain("absent", "split"), sellerGain("absent", "split")), 0.5);
  const worst = (f: Fallback) => Math.max(buyerGain("absent", f), sellerGain("absent", f));
  for (const other of ["buyer", "seller"] as const) assert.ok(worst("split") < worst(other));
});

test("an honest resolver leaves no gain to either dishonest party, whatever the fallback", () => {
  for (const fallback of FALLBACKS) {
    assert.equal(buyerGain("honest", fallback), 0);
    assert.equal(sellerGain("honest", fallback), 0);
  }
});

test("a dishonest resolver can misjudge the whole disputed amount: the residual risk of having one", () => {
  for (const fallback of FALLBACKS) {
    assert.equal(buyerGain("sides-with-buyer", fallback), 1);
    assert.equal(sellerGain("sides-with-seller", fallback), 1);
  }
});
