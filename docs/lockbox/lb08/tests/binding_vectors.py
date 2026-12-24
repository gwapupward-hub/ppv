"""LB-08, CR-05: second, independent implementation of the PROPOSED commitment.
Written from the table in commerce-escrow-binding-spec.md. Reads binding-vectors.json, whose
hashes come from binding-vectors.mts, and computes each again with the standard library only."""
import hashlib
import json
import pathlib
import struct


def digest(data):
    return hashlib.sha256(data).digest()


def commitment(t):
    root = digest(digest(b"ppv:escrow-schedule:v1") + bytes.fromhex(t["commerceAgreement"]))
    for index, m in enumerate(t["milestones"]):
        row = struct.pack("<IQq", index, int(m["amount"]), int(m["deliveryDeadline"]))
        root = digest(digest(b"ppv:escrow-milestone:v1") + root + row + bytes.fromhex(m["workHash"]))
    message = struct.pack(
        "<32s32s32sIB32s32s32s32sQBBBBqqqqBI32s",
        digest(b"ppv:escrow-terms:v1"),
        *(bytes.fromhex(t[k]) for k in ("escrowProgram", "commerceAgreement")),
        t["commerceVersion"],
        t["rulesVersion"],
        *(bytes.fromhex(t[k]) for k in ("buyer", "seller", "tokenProgram", "mint")),
        int(t["amount"]),
        *(t[k] for k in ("agreementType", "settlementPolicy", "evidencePolicy", "disputePolicy")),
        *(int(t[k]) for k in ("deliveryDeadline", "graceSeconds", "reviewSeconds", "redeliverySeconds")),
        t["redeliveryCount"],
        len(t["milestones"]),
        root,
    )
    return message, digest(message)


vectors = json.loads(pathlib.Path(__file__).with_name("binding-vectors.json").read_text())
bad = [v["name"] for v in vectors if [x.hex() for x in commitment(v["terms"])] != [v["preimage"], v["commitment"]]]
assert not bad, bad
assert len(vectors) == 26, "vectors missing"
print(f"{len(vectors)} vectors match the first implementation")
