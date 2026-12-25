# Protocol feature freeze

**In force again from 2026-12-24, by founder instruction (LB-06).** First imposed on
2026-12-23 (LB-05). Lifted by the founder on 2026-12-24 only for FD-LB-25, FD-LB-26, the
regression gate correction and their requalification, which are complete.

Frozen: `programs/`, their IDLs, and the toolchain pins, at `8ced9dc5740056ca32773497b8d65a46f478936b`; the SDK, indexer, scripts, tests and workflows at `53d6e7a1f43afb87662353bfc2fd7f50d4973b9b`.

| Allowed | Condition |
| --- | --- |
| Fixing a finding of the external audit or legal review | founder approval, a failing test first, smallest change, its own amendment and full requalification |
| Documents, evidence, tests that change no program | must not alter a hash in the [audit package](README.md) |

Not allowed without a new founder authorization: any new feature or sprint, PF-05, PF-06,
Commerce to Escrow binding, a resolver or fallback, creating the pause account, a merge, a
deployment or an upgrade, any change of authority, custody activation, real-value use.

Lifted only by the founder, in writing.
