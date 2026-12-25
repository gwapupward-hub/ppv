# Devnet program `9D2JUUB2vUTtfxSZNGzrUXk1AFmvvqSbxZiXWLBYaBHB`

Read-only, finalized devnet, 2026-12-22. No key was requested and nothing signed.

| | |
| --- | --- |
| Loader | BPFLoaderUpgradeable, executable |
| ProgramData | `ALY36PLzNMYcfpAEeJ2QppHcb96SXou1pMumDf519boa` |
| Upgrade authority | `5QwqU6eBzuSsRAd4t7Q8tATSxBGahAyqxdEyYo52PxLe`, a single System-owned key, about 2.45 SOL |
| Deploy slot | 486671259 (about 2026-08-22) |
| Binary | 362,350 bytes allocated; first 329,408 hash to `7f05be69b57fe3485a3369cf884b6ac5c33d665b68b2cd51a38a24ba3d4980e4`, the rest zero |
| History | five transactions on 2026-08-22: deploy, IDL create, three IDL writes. Never upgraded |
| Accounts owned | one, the IDL account `2NCGp5XdWwAnsRpezEMjv4F1qfan582mY98p17tWbsEP` |

**Purpose and repository association.** The bytes match the artifact in
`docs/devnet-artifact-audit.md` on `origin/claude/update-fix-issues-tebhkf`, which
records it as not built from this repository and out of service.
`scripts/claim-core-admin.ts` (`4ddf57b`) targets it and was never executed.
Branches `chatgpt/ppv-core-permanent-id` and `feature/solana-founding-beta` set
this ID as `ppv_core` (`94dd466`, `1142a6f`, author "New Perspective").

**Relationship to the canonical programs:** none.

**Ownership: UNCONFIRMED.** Repository references show association, not control of
the key. Only the founder can confirm it.

**Status:** appears obsolete and experimental. No `CoreConfig` exists, so
`initialize_core` is still unclaimed: anyone could become its admin. That harms
nothing canonical but the ID should never be reused. No action is authorized.
