#!/usr/bin/env bash
set -euo pipefail

# PPV security-invariant gate (Lesson 12).
#
# Runs the model-based property suite in tests/invariants/ against a local
# validator this script owns, on the same architecture as scripts/verify-f1.sh:
# ephemeral program ids under the ignored target/ directory, a real
# `anchor build`, real deploys from those keypairs, and fail-closed restoration
# of the permanent identities on every exit path.
#
# It is a separate entry point from F1 rather than a flag on it because the two
# gates answer different questions and carry different budgets. F1 proves the
# build is reproducible and the deterministic suite passes; this proves the
# custody state machine survives randomized attack. F1 owns the double-build
# IDL determinism check and is not repeated here.
#
# Tiers (PPV_INVARIANT_TIER, default "pr"):
#   pr       100 sequences x <=20 actions, three fixed CI seeds
#   release  larger sequence count, more seeds, longer sequences
#   seed     one explicit PPV_INVARIANT_SEED, for replaying a counterexample
#
# Every budget knob is overridable by exporting the matching
# PPV_INVARIANT_* variable before calling this script.

# shellcheck source=scripts/toolchain.env
source "$(dirname "${BASH_SOURCE[0]}")/toolchain.env"
expected_anchor="anchor-cli ${PPV_ANCHOR_VERSION}"
expected_solana="solana-cli ${PPV_AGAVE_VERSION} "

# Same pin, same reason as verify-f1.sh: anchor-syn 0.30.1 calls an unstable
# proc-macro2 API that later nightlies removed, so an unpinned nightly makes the
# IDL build fail on a date rather than on a code change.
export RUSTUP_TOOLCHAIN="${PPV_IDL_TOOLCHAIN:-${PPV_IDL_NIGHTLY}}"

tier="${PPV_INVARIANT_TIER:-pr}"

case "${tier}" in
  pr)
    : "${PPV_INVARIANT_SEQUENCES:=100}"
    : "${PPV_INVARIANT_ACTIONS:=20}"
    : "${PPV_INVARIANT_SEEDS:=20260912,20260913,20260914}"
    : "${PPV_INVARIANT_MIN_OPERATIONS:=2000}"
    ;;
  release)
    : "${PPV_INVARIANT_SEQUENCES:=200}"
    : "${PPV_INVARIANT_ACTIONS:=32}"
    : "${PPV_INVARIANT_SEEDS:=20260912,20260913,20260914,20260915,20260916}"
    : "${PPV_INVARIANT_MIN_OPERATIONS:=12000}"
    ;;
  seed)
    if [[ -z "${PPV_INVARIANT_SEED:-}" ]]; then
      echo "PPV_INVARIANT_SEED must be set for the seed tier." >&2
      echo "Example: PPV_INVARIANT_SEED=20260912 npm run test:invariants:seed" >&2
      exit 1
    fi
    : "${PPV_INVARIANT_SEQUENCES:=100}"
    : "${PPV_INVARIANT_ACTIONS:=20}"
    # A replay reproduces one counterexample. Holding it to the PR tier's
    # budget floor would fail the replay for spending less than a full gate.
    : "${PPV_INVARIANT_MIN_OPERATIONS:=1}"
    ;;
  *)
    echo "Unknown PPV_INVARIANT_TIER '${tier}' (expected pr, release or seed)." >&2
    exit 1
    ;;
esac

export PPV_INVARIANT_SEQUENCES PPV_INVARIANT_ACTIONS PPV_INVARIANT_MIN_OPERATIONS
export PPV_INVARIANT_SEED="${PPV_INVARIANT_SEED:-}"
export PPV_INVARIANT_PATH="${PPV_INVARIANT_PATH:-}"
export PPV_INVARIANT_SEEDS="${PPV_INVARIANT_SEEDS:-}"
export PPV_ANCHOR_TEST_GLOB="tests/invariants/**/*.invariant.ts"

actual_anchor="$(anchor --version)"
actual_solana="$(solana --version)"

[[ "${actual_anchor}" == "${expected_anchor}" ]] || {
  echo "Expected ${expected_anchor}, found ${actual_anchor}" >&2
  exit 1
}
[[ "${actual_solana}" == "${expected_solana}"* ]] || {
  echo "Expected ${expected_solana}, found ${actual_solana}" >&2
  exit 1
}

workdir="$(mktemp -d)"

# `anchor keys sync` rewrites declare_id! and Anchor.toml with the ephemeral
# keys this script generates. Those ids are not deployable and must never be
# committed, so the tracked files are restored on every exit path.
id_sources=(
  Anchor.toml
  programs/ppv_core/src/lib.rs
  programs/ppv_commerce/src/lib.rs
  programs/ppv_escrow/src/lib.rs
)
for source in "${id_sources[@]}"; do
  install -D "${source}" "${workdir}/ids/${source}"
done

validator_pid=""

cleanup() {
  status=$?
  if [[ -n "${validator_pid}" ]]; then
    kill "${validator_pid}" 2>/dev/null || true
    wait "${validator_pid}" 2>/dev/null || true
  fi
  for source in "${id_sources[@]}"; do
    cp "${workdir}/ids/${source}" "${source}"
  done
  rm -rf "${workdir}"

  # Prove the restoration rather than assuming it, exactly as F1 does. This
  # harness substitutes program ids in a working checkout, so it is also the
  # thing that has to demonstrate it put the permanent ones back.
  if ! PPV_REPO_ROOT="$(pwd)" ./scripts/verify-devnet-readiness.sh --repo-only >/dev/null 2>&1; then
    echo >&2
    echo "The invariant gate did not restore the permanent program identities cleanly." >&2
    echo "Run ./scripts/verify-devnet-readiness.sh --repo-only to see what differs," >&2
    echo "and do not commit this checkout until it passes." >&2
    exit 1
  fi
  exit "${status}"
}
trap cleanup EXIT

# Same local-only provider identity F1 uses: created outside the repository,
# only ever signs against solana-test-validator, never deployed anywhere.
provider_wallet="${HOME}/.config/solana/id.json"
if [[ ! -f "${provider_wallet}" ]]; then
  mkdir -p "$(dirname "${provider_wallet}")"
  solana-keygen new --silent --no-bip39-passphrase --outfile "${provider_wallet}"
fi

./scripts/prepare-ephemeral-program-ids.sh

./scripts/build-programs.sh

# The three places a program id lives must agree before anything is deployed.
for program in ppv_core ppv_commerce ppv_escrow; do
  keypair_id="$(solana-keygen pubkey "target/deploy/${program}-keypair.json")"
  declared_id="$(sed -n 's/^declare_id!("\(.*\)");$/\1/p' "programs/${program}/src/lib.rs")"
  manifest_id="$(sed -n "s/^${program} = \"\(.*\)\"$/\1/p" Anchor.toml | head -1)"

  if [[ "${keypair_id}" != "${declared_id}" ]] || [[ "${keypair_id}" != "${manifest_id}" ]]; then
    echo "Program id mismatch for ${program}:" >&2
    echo "  keypair:     ${keypair_id}" >&2
    echo "  declare_id!: ${declared_id}" >&2
    echo "  Anchor.toml: ${manifest_id}" >&2
    exit 1
  fi
done

wait_for_validator() {
  for _ in $(seq 1 60); do
    if solana --url http://127.0.0.1:8899 cluster-version >/dev/null 2>&1; then
      return 0
    fi
    sleep 1
  done
  echo "solana-test-validator did not become ready" >&2
  return 1
}

# A validator that stopped accepting transactions answers RPC and rejects every
# blockhash, which reads like a protocol failure and is not one. Print what it
# was actually doing so the next reader does not have to guess.
#
# The first version of this tailed 40 raw lines, which at the validator's INFO
# level is forty lines of banking-stage metrics and none of the failure. The
# signal is whatever the validator complained about, so that is what it prints;
# the raw tail is kept short and last, as context rather than as the answer.
dump_validator_state() {
  local ledger="$1"
  local log="${ledger}/validator.log"
  echo >&2
  echo "--- solana-test-validator complaints (${ledger}) ---" >&2
  if [[ -r "${log}" ]]; then
    local complaints
    complaints="$(grep -E ' (WARN|ERROR) ' "${log}" | tail -n 15 || true)"
    if [[ -n "${complaints}" ]]; then
      printf '%s\n' "${complaints}" >&2
    else
      echo "(none: the validator logged no warnings or errors)" >&2
    fi
    echo "--- last 8 lines, for context ---" >&2
    tail -n 8 "${log}" | cut -c1-200 >&2
  else
    echo "(no validator.log at ${log})" >&2
  fi
  echo "--- disk ---" >&2
  df -h "${ledger}" >&2 2>/dev/null || true
  du -sh "${ledger}" >&2 2>/dev/null || true
}

# Free space, reported per seed.
#
# A GitHub-hosted runner starts this job with the Rust toolchains, the cargo
# registry and an `anchor build` target/ already on disk, and the release tier
# then asks for five validators in sequence. A run that died on the first seed
# after 61 of its 3,209 usual operations did so with 7.6G of 72G left, and
# nothing in the output said so. Reporting headroom before each seed turns
# "the suite failed strangely" into a number a reader can act on.
report_headroom() {
  local label="$1"
  local avail
  avail="$(df -BG --output=avail / 2>/dev/null | tail -1 | tr -dc '0-9' || echo "")"
  if [[ -z "${avail}" ]]; then
    echo "  disk headroom: unknown"
    return 0
  fi
  echo "  disk headroom before ${label}: ${avail}G free on /"
  if (( avail < 8 )); then
    echo "  WARNING: under 8G free. The validator writes its ledger and its" >&2
    echo "  snapshots here; a seed that dies early with little free space is" >&2
    echo "  more likely short of disk than short of correctness." >&2
  fi
}

start_validator() {
  local ledger="$1"
  solana-test-validator --reset --quiet --ledger "${ledger}" >/dev/null 2>&1 &
  validator_pid=$!
  if ! wait_for_validator; then
    dump_validator_state "${ledger}"
    return 1
  fi
  solana --url http://127.0.0.1:8899 airdrop 100 \
    "$(solana-keygen pubkey "${provider_wallet}")" >/dev/null
}

stop_validator() {
  if [[ -z "${validator_pid}" ]]; then
    return 0
  fi
  kill "${validator_pid}" 2>/dev/null || true
  wait "${validator_pid}" 2>/dev/null || true
  validator_pid=""
  # Every seed binds the same RPC port, so the next one must not race this
  # one's shutdown. Wait for the port to stop answering, not just for the
  # process to be reaped.
  for _ in $(seq 1 30); do
    if ! solana --url http://127.0.0.1:8899 cluster-version >/dev/null 2>&1; then
      return 0
    fi
    sleep 1
  done
  echo "a previous solana-test-validator is still serving 127.0.0.1:8899" >&2
  return 1
}

# One validator per seed.
#
# `solana-test-validator` degrades under sustained load: the release budget put
# roughly 7,500 transactions through a single instance over ten minutes, after
# which it stayed up, answered RPC, and rejected every transaction with
# "Blockhash not found" — including the two seeds that had not started, which
# attempted zero operations. The PR budget finishes below that ceiling, so the
# failure only appeared once the release tier ran for real.
#
# Restarting per seed changes no budget: same seeds, same sequence count, same
# sequence length, same total floor, asserted over the sum below. It only stops
# the gate from asking one validator process to do the whole run.
#
# The same ceiling came back when more randomized suites joined the glob: they
# spent a seed's validator for twelve minutes before the protocol suite began, and
# a legal `cancel` was then refused with "Blockhash not found". So each suite gets
# its own validator too. The list is read from disk: a new suite cannot be missed.
mapfile -t suites < <(find tests/invariants -name '*.invariant.ts' | sort)
(( ${#suites[@]} > 0 )) || { echo "no invariant suites found" >&2; exit 1; }
if [[ -n "${PPV_INVARIANT_SEED:-}" ]]; then
  run_seeds=("${PPV_INVARIANT_SEED}")
else
  IFS=',' read -r -a run_seeds <<< "${PPV_INVARIANT_SEEDS}"
fi

# Each execution still proves it did real work, but the tier's floor belongs to
# the whole gate and is asserted once, over every seed that ran. Half the even
# share leaves room for a seed that happens to generate shorter sequences
# without excusing one that generated nothing.
per_seed_floor=$(( PPV_INVARIANT_MIN_OPERATIONS / ${#run_seeds[@]} / 2 ))
(( per_seed_floor > 0 )) || per_seed_floor=1

coverage_dir="${workdir}/coverage"
mkdir -p "${coverage_dir}"

echo "PPV security invariants — tier ${tier}"
echo "  sequences per seed : ${PPV_INVARIANT_SEQUENCES}"
echo "  actions per seq    : <= ${PPV_INVARIANT_ACTIONS}"
echo "  seeds              : ${run_seeds[*]}"
echo "  minimum operations : ${PPV_INVARIANT_MIN_OPERATIONS} over the run, ${per_seed_floor} per seed"
echo "  suites             : ${#suites[@]}"
echo "  validators         : one per seed and suite, reset between them"

for seed in "${run_seeds[@]}"; do
  ledger="${workdir}/test-ledger-${seed}"
  for suite in "${suites[@]}"; do
    echo
    echo "=== seed ${seed} — $(basename "${suite}" .invariant.ts) — fresh validator ==="
    report_headroom "seed ${seed}"
    start_validator "${ledger}"

    if ! PPV_INVARIANT_SEED="" \
         PPV_INVARIANT_SEEDS="${seed}" \
         PPV_INVARIANT_MIN_OPERATIONS="${per_seed_floor}" \
         PPV_INVARIANT_COVERAGE_OUT="${coverage_dir}/${seed}.json" \
         PPV_ANCHOR_TEST_GLOB="${suite}" \
         anchor test --skip-build --skip-local-validator; then
      dump_validator_state "${ledger}"
      stop_validator
      exit 1
    fi

    stop_validator
    rm -rf "${ledger}"
  done

  # Suites that move the clock run the same binaries in process.
  echo
  echo "=== seed ${seed} — in process ==="
  PPV_INVARIANT_SEED="" PPV_INVARIANT_SEEDS="${seed}" npm run test:svm -- tests/svm/*.invariant.ts
done

echo
node scripts/sum-invariant-coverage.mjs \
  "${coverage_dir}" "${PPV_INVARIANT_MIN_OPERATIONS}" "${run_seeds[@]}"

echo "SECURITY_INVARIANTS_GREEN (tier ${tier})"
echo "Permanent identity restoration is asserted by the cleanup trap below."
