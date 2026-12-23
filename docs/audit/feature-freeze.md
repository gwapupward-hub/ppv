# Protocol feature freeze

**In force from 2026-12-23, by founder instruction (LB-05).**

Frozen: `programs/`, their IDLs, and the toolchain pins, at `dc908edd9a7f82c330d870c94beca707f53328a0`.

| Allowed | Condition |
| --- | --- |
| Fixing a finding of the external audit or legal review | founder approval, a failing test first, smallest change, its own amendment and full requalification |
| Documents, evidence, tests that change no program | must not alter a hash in the [audit package](README.md) |

Not allowed without a new founder authorization: any new feature, LB-06, PF-05, PF-06, a
resolver or fallback, creating the pause account, a merge, a deployment or an upgrade, any
change of authority, custody activation, real-value use.

Lifted only by the founder, in writing.
