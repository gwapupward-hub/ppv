#!/usr/bin/env bash
# Removes each authorization, expiry, conditional-settlement, dispute-split,
# redelivery and pause guard in turn
# and requires the suites to notice. See tests/harness/mutate.py for the guards.
#
#   scripts/mutation-qualify-guards.sh [--shard i/n] [mutant ...]
#
# Works on a copy, never on this tree. Each mutant is compiled with the pinned
# SBF toolchain and run in process (tests/harness/litesvm.ts), so the binary is
# the real one and no validator is needed. CAUGHT means the guard's own tagged
# test failed on an assertion or a program error; a mutant that does not apply
# or does not compile is INVALID and fails the run. BASELINE runs everything
# against the unmodified program and must be clean.
set -euo pipefail
repo=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
# shellcheck source=scripts/toolchain.env
source "$repo/scripts/toolchain.env"
export RUSTUP_TOOLCHAIN=${RUSTUP_TOOLCHAIN:-$PPV_IDL_NIGHTLY}

shard=0 shards=1
if [[ "${1:-}" == --shard ]]; then shard=${2%/*} shards=${2#*/}; shift 2; fi
if (( $# == 0 )); then
  mapfile -t all < <(python3 -I "$repo/tests/harness/mutate.py" --list)
  set -- BASELINE
  for i in "${!all[@]}"; do (( i % shards == shard )) && set -- "$@" "${all[$i]}"; done
fi

work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
(cd "$repo" && tar -cf - programs Cargo.toml Cargo.lock tests tsconfig.json package.json target/idl target/deploy/ppv_core.so) | tar -xf - -C "$work"
ln -s "$repo/node_modules" "$work/node_modules"
cd "$work"

suite() { # <grep> <log> <file>...
  local grep=$1 log=$2; shift 2
  PPV_CHAIN=svm node --import tsx ./node_modules/mocha/bin/mocha.js --no-config --timeout 600000 ${grep:+--grep "$grep"} "$@" </dev/null >"$log" 2>&1
}

failed=()
for mutant in "$@"; do
  rm -rf programs && cp -r "$repo/programs" programs
  if [[ "$mutant" != BASELINE ]] && ! python3 -I "$repo/tests/harness/mutate.py" "$work" "$mutant"; then
    echo "$mutant INVALID pattern"; failed+=("$mutant"); continue
  fi
  if ! cargo-build-sbf --tools-version "$PPV_PLATFORM_TOOLS" --arch "$PPV_SBPF_ARCH" \
      --manifest-path programs/ppv_escrow/Cargo.toml >"$mutant.build" 2>&1; then
    echo "$mutant INVALID build: $(grep -m1 '^error' "$mutant.build")"; failed+=("$mutant"); continue
  fi
  node "$repo/scripts/check-sbpf.mjs" target/deploy/ppv_escrow.so >/dev/null
  log="$mutant.log"
  case $mutant in
    BASELINE) files=(tests/authorization.ts tests/maep.ts tests/svm/*.ts) ;;
    G*) files=(tests/authorization.ts) ;;
    M*) files=(tests/maep.ts) ;;
    C*) files=(tests/svm/conditional.ts) ;;
    D*) files=(tests/svm/closure.ts) ;;
  esac
  tag=""; [[ "$mutant" == BASELINE ]] || tag="\\[${mutant%[abc]}\\]"
  rc=0; suite "$tag" "$log" "${files[@]}" || rc=$?
  counts="$(grep -oE '[0-9]+ passing' "$log" | tail -1), $(grep -oE '[0-9]+ failing' "$log" | tail -1 || true)"
  reason=$(grep -m1 -E 'AssertionError|AnchorError|Error:' "$log" | sed 's/^ *//' | cut -c1-140 || true)
  if [[ "$mutant" == BASELINE ]]; then
    if (( rc == 0 )); then verdict=CLEAN; else verdict=DIRTY; failed+=("$mutant"); fi
  elif (( rc != 0 )) && grep -qE 'AssertionError|AnchorError thrown' "$log"; then verdict=CAUGHT
  elif (( rc == 0 )); then verdict=SURVIVED; failed+=("$mutant")
  else verdict=INVALID; failed+=("$mutant"); fi
  # The randomized suite must notice a missing C or D guard too,
  # without being told where to look. What it cannot see is listed in the report.
  random=""
  if [[ "$mutant" == [CD]* ]]; then
    if suite "" "$mutant.random" tests/svm/conditional.invariant.ts; then random=" | randomized: missed"
    elif grep -qE 'S[1-6] ' "$mutant.random"; then random=" | randomized: caught"
    else random=" | randomized: coverage floor"; fi
  fi
  echo "$mutant $verdict ${counts%, }$random | $reason"
done
(( ${#failed[@]} == 0 )) || { echo "GUARD_MUTATION_FAILED: ${failed[*]}" >&2; exit 1; }
echo "GUARD_MUTATION_PASSED ($# runs)"
