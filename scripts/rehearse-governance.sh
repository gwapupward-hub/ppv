#!/usr/bin/env bash
# Rehearses an Escrow upgrade through a real Squads multisig, locally.
#
#   scripts/rehearse-governance.sh <squads-snapshot> <devnet-escrow.so> <candidate.so> <recovery.so>
#
# Snapshots come from scripts/snapshot-squads.mjs and scripts/snapshot-devnet.mjs,
# which only read. Members are thrown away; no real authority is touched.
set -euo pipefail
[[ $# -eq 4 ]] || { sed -n '4p' "$0" >&2; exit 2; }
squads=$(realpath "$1") released=$(realpath "$2") candidate=$(realpath "$3") recovery=$(realpath "$4")
cd "$(dirname "${BASH_SOURCE[0]}")/.."
escrow=7U1bCHQcr8Jg6J8G69JGaAWCRtsrZB1RYx4zo1sNEVF4
work=$(mktemp -d); pid=""
trap '[[ -z "$pid" ]] || { kill "$pid" 2>/dev/null || true; wait "$pid" 2>/dev/null || true; }; rm -rf "$work"' EXIT
mkdir "$work/accounts"

PPV_SQUADS_SNAPSHOT="$squads" PPV_RECOVERY_SO="$recovery" npm run test:svm -- tests/rehearsal/governance.ts

read -r payer vault < <(node tests/rehearsal/governance-localnet.mjs prepare "$work" "$escrow" "$candidate" "$squads")
# Inactive on devnet as of 2026-12-22 (docs/lockbox/evidence/devnet-features.txt).
# A local validator turns every gate on; with 0685 on, a program cannot be extended.
solana-test-validator --reset --deactivate-feature 646WmqJeuJ8HTPyt7dZ6nVsYPGm2ZtF7gC6K9WWdFtMY \
  --deactivate-feature ExtendProgCheckedWi11BeDe1eted11111111111111  --quiet --ledger "$work/ledger" --mint "$payer" --account-dir "$work/accounts" \
  --bpf-program SQDS4ep65T869zMMBKyuUq6aD6EgTu8psMjkvj52pCf "$squads/squads.so" \
  --upgradeable-program "$escrow" "$released" "$vault" >"$work/validator.log" 2>&1 &
pid=$!
for _ in $(seq 90); do solana -u http://127.0.0.1:8899 cluster-version >/dev/null 2>&1 && break; sleep 1; done
sleep 2
node tests/rehearsal/governance-localnet.mjs run "$work" "$escrow" "$candidate" "$squads" "$recovery"
