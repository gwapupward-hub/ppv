#!/usr/bin/env bash
# Removes each LB-01 / LB-02 guard in turn and requires its tagged test to fail.
#
#   tests/harness/mutation-qualify.sh <scratch-tree> <port-offset> <results> <mutant>...
#
# The scratch tree is a built copy of this repository; only its programs are
# touched. Each mutant gets a fresh local validator. A mutant is CAUGHT only if
# its test fails on an assertion or a program error; a build or setup error is
# INVALID.
set -u
repo=$(cd "$(dirname "$0")/../.." && pwd)
tree=$1 offset=$2 results=$3
shift 3
# shellcheck source=scripts/toolchain.env
source "$repo/scripts/toolchain.env"
export PATH="${SOLANA_BIN:+$SOLANA_BIN:}$PATH:$HOME/.cargo/bin"
export RUSTUP_TOOLCHAIN=${RUSTUP_TOOLCHAIN:-$PPV_IDL_NIGHTLY}

# Mocha has no environment switch for --grep, so the scratch tree gets one.
grep -q PPV_MOCHA_GREP "$tree/.mocharc.cjs" ||
  sed -i 's|timeout: 1_000_000,|timeout: 1_000_000,\n  grep: process.env.PPV_MOCHA_GREP \|\| undefined,|' "$tree/.mocharc.cjs"

validator_test() { # <glob> <log>
  local work validator url rc
  work=$(mktemp -d)
  solana-test-validator --reset --quiet --ledger "$work/ledger" \
    --rpc-port $((18999 + offset)) --faucet-port $((19900 + offset)) \
    --gossip-port $((18001 + offset)) --dynamic-port-range $((18100 + offset))-$((18200 + offset)) \
    >/dev/null 2>&1 &
  validator=$!
  url=http://127.0.0.1:$((18999 + offset))
  for _ in $(seq 90); do solana -u "$url" cluster-version >/dev/null 2>&1 && break; sleep 1; done
  solana -u "$url" airdrop 500 "$(solana-keygen pubkey)" >/dev/null 2>&1
  (cd "$tree" && PPV_ANCHOR_TEST_GLOB=$1 anchor test --skip-build --skip-local-validator --provider.cluster "$url" >"$2" 2>&1)
  rc=$?
  kill "$validator" 2>/dev/null
  wait "$validator" 2>/dev/null
  rm -rf "$work"
  return $rc
}

for mutant in "$@"; do
  rm -rf "$tree/programs" && cp -r "$repo/programs" "$tree/programs"
  (cd "$tree" && anchor keys sync >/dev/null 2>&1)
  if [ "$mutant" != BASELINE ]; then
    python3 -I "$repo/tests/harness/mutate.py" "$tree" "$mutant" || { echo "$mutant INVALID pattern" >>"$results"; continue; }
  fi
  if ! (cd "$tree" && cargo-build-sbf --tools-version "$PPV_PLATFORM_TOOLS" --arch "$PPV_SBPF_ARCH" \
      --manifest-path programs/ppv_escrow/Cargo.toml >"$results.$mutant.build" 2>&1 &&
      node "$repo/scripts/check-sbpf.mjs" target/deploy/ppv_escrow.so >>"$results.$mutant.build" 2>&1); then
    echo "$mutant INVALID build" >>"$results"
    continue
  fi
  case $mutant in G*) suite=tests/authorization.ts ;; M*) suite=tests/maep.ts ;; *) suite=tests/authorization.ts,tests/maep.ts ;; esac
  tag=${mutant%[abc]}
  if [ "$mutant" = BASELINE ]; then export PPV_MOCHA_GREP=; else export PPV_MOCHA_GREP="\\[$tag\\]"; fi
  log="$results.$mutant.log"
  validator_test "$suite" "$log"
  rc=$?
  passing=$(grep -oE '[0-9]+ passing' "$log" | tail -1)
  failing=$(grep -oE '[0-9]+ failing' "$log" | tail -1)
  reason=$(grep -m1 -E 'AssertionError|AnchorError|Error:' "$log" | sed 's/^ *//' | cut -c1-160)
  if [ "$mutant" = BASELINE ]; then verdict=$([ $rc = 0 ] && echo CLEAN || echo DIRTY)
  elif [ $rc != 0 ] && [ -n "$failing" ] && grep -qE 'AssertionError|AnchorError thrown' "$log"; then verdict=CAUGHT
  elif [ $rc = 0 ]; then verdict=SURVIVED
  else verdict=INVALID; fi
  echo "$mutant $verdict ${passing:-0 passing} ${failing:-0 failing} | $reason" >>"$results"
done
