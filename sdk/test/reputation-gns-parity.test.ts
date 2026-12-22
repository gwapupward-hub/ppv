import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { isGwapDeliverableReferenceV1, isPpvReceiptV1, isReputationEventV1 } from "../src/index.js";

// The same file is vendored into GwapSpot and run against its copies of these
// validators, so the two repositories cannot disagree about a case listed here.
const { cases } = JSON.parse(
  readFileSync(new URL("./fixtures/gns-owner-parity-v1.json", import.meta.url), "utf8"),
) as { cases: { name: string; type: "event" | "receipt" | "deliverable"; valid: boolean; value: unknown }[] };

const validators = {
  event: isReputationEventV1,
  receipt: isPpvReceiptV1,
  deliverable: isGwapDeliverableReferenceV1,
};

test("GNS snapshot owner parity vectors", () => {
  assert.ok(cases.some((entry) => !entry.valid), "the vectors must include refusals");
  for (const entry of cases) {
    assert.equal(validators[entry.type](entry.value), entry.valid, entry.name);
  }
});
