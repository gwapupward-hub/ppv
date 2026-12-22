# PF-03: private deliverable architecture (design only)

Storage is not chosen (FINAL-FD04). Nothing here is implemented. Hash-only proof
stays the supported mode.

## Today

The app's `POST /api/ppv/deliverables` takes at most 16 KiB of JSON, re-reads the
`ppv_core` proof from chain, and records a reference (hash, product object,
authority). No file bytes pass through PPV. The author keeps the file.

## What a hash does not give

* **Not confidentiality of guessable content.** A SHA-256 over a short or
  templated document can be confirmed by guessing. A private mode needs a random
  per-file salt kept with the file (a new, versioned commitment format).
* **Not availability.** A lost file leaves a proof of something nobody can show.
* **Not metadata privacy.** Wallet, time, size class and product object ids are
  linkable. On-chain data cannot be erased.

## Proposed private mode

1. The client encrypts with a fresh AES-256-GCM key per file and stores only
   ciphertext in an object store.
2. The key is wrapped to each authorised recipient's encryption key. Wallet
   signing keys are not reused for encryption.
3. The on-chain commitment stays `ppv_core`: a salted hash of the plaintext in
   `content_hash`, a manifest hash in `metadata_hash`. No program change.
4. Access goes through a server that checks agreement participation and issues
   short-lived URLs. Every grant is logged.

## Decisions FD04 must settle

| Question | Why it matters |
| --- | --- |
| Who holds keys (user only, or a recoverable service) | user-only loses data with the device; a service key can read everything |
| Storage provider and region | residency, cost, deletion guarantees |
| Retention and deletion | deleting ciphertext or keys is the only erasure available |
| Revocation | a recipient who already downloaded keeps the file; say so |
| Abuse and legal requests | what the operator can and cannot see or remove |
| Dispute evidence | who may disclose a file and its salt to a third party |

## Threats to test before release

Key substitution at wrap time; an unauthorised participant obtaining a URL; URL
replay after expiry or removal; plaintext or keys in logs, analytics or error
reports; filename and MIME leakage; oversized or hostile files (never render or
execute server-side); ciphertext substitution (GCM tag plus manifest hash).
