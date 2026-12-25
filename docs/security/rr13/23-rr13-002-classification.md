# RR13-002: classification (LB-04E)

**Proposed: ACCEPTED, tooling only. 2026-12-22.** The earlier
[disposition](16-rr13-002-disposition.md) is unchanged; this completes the review it
asked for. Accepting it is the founder's decision.

No reported vulnerability is in code that a deployed PPV program runs, or in anything
a user of the SDK or indexer installs (`npm audit --omit=dev`: 0).

## JavaScript: 15 reported, 13 left

`ws` (high) and `serialize-javascript` are fixed, and `glob` partly, by moving within
their allowed ranges. `ws` was the one that mattered: it talks to RPC servers.

| Package | Loaded by our scripts? | Why it stays | Reachable? |
| --- | --- | --- | --- |
| `bigint-buffer` | yes, through `@solana/web3.js` 1.x | no fixed version exists; `web3.js` 1.99.0 still depends on it | needs a non-buffer argument; both callers always pass a buffer |
| `toml` | yes, through Anchor's client | fixed only outside Anchor 0.30.1 | parses only our own `Anchor.toml` |
| `uuid` | yes, through `jayson` | pinned by `jayson` | advisory is about v3, v5 and v6; only v4 is used |
| `stream-json` | no | pinned by `jayson` | not loaded |
| `glob`, `minimatch`, `mocha` | tests only | newer majors | patterns are ours |

The other six (`@coral-xyz/anchor`, `@solana/spl-token`, `@solana/web3.js`,
`@solana/buffer-layout-utils`, `@sqds/multisig`, `jayson`) are listed only because
they depend on these. npm's suggested fixes are downgrades to versions from years ago,
or `web3.js` 1.99.0, which clears nothing; none was taken. The lasting fix is moving
the scripts from `@solana/web3.js` 1.x to `@solana/kit`.

**Residual:** a malicious RPC server or a poisoned npm release could still attack a
maintainer's machine. Keep signing keys off machines that run these scripts.

## Rust: first RustSec review

`cargo-audit` over `Cargo.lock` (262 crates), advisory database
`29d9e4e844651b31bd6068413007e75158cdb6e4`.

| | Count | In a compiled program? |
| --- | --- | --- |
| Vulnerabilities | 6, in `crossbeam-epoch`, `curve25519-dalek`, `ed25519-dalek`, `serde_json` | none. `serde_json` is compiled for the target but no symbol of it is linked |
| Unsound | 10 | `borsh` 0.9 and 0.10 only |
| Unmaintained | 11 | `bincode` only |

* `borsh` (RUSTSEC-2023-0033) needs a zero-size type inside a collection. No PPV
  account, argument or event has one.
* The rest come from `solana-program` 1.18.17's host-side dependencies and run only
  when building or testing.
* `anchor-lang` 0.30.1 is outside the affected range of both its 2026 advisories
  (RUSTSEC-2026-0144 and 0146, from 1.0.0).

Checked by comparing the crates built for the target and the symbols in the linked
programs, not by reading each crate.

## Not covered

GitHub's 16 alerts on `main` cannot be read with this session's access, so the counts
above are npm's and RustSec's, not Dependabot's. Dependabot's own update runs on `main`
fail for `bigint-buffer`, `glob`, `stream-json`, `toml` and `uuid`, which matches the
table.
