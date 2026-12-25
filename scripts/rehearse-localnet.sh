#!/usr/bin/env bash
# The devnet custody matrix and a mixed-version history replay, each on its own
# local validator with the programs from target/deploy at their permanent ids.
# Nothing here can reach a public cluster: both scripts refuse a non-loopback
# endpoint.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."

core=9cWE41ZDNQChvFrRoVuPQDeoVLg46ACTiZRCZaBZzfwU
commerce=GmRDoFuPrBrsxnvTX751WK5rLu14JXe4sgjh6vNwHzr3
escrow=7U1bCHQcr8Jg6J8G69JGaAWCRtsrZB1RYx4zo1sNEVF4
endpoint=http://127.0.0.1:8899
ledger=$(mktemp -d)
pid=""
stop() {
  if [[ -n "$pid" ]]; then kill "$pid" 2>/dev/null || true; wait "$pid" 2>/dev/null || true; pid=""; fi
}
trap 'stop; rm -rf "$ledger"' EXIT

npm run build --silent
for rehearsal in custody-localnet indexer-versions; do
  solana-test-validator --reset --quiet --ledger "$ledger" \
    --bpf-program "$core" target/deploy/ppv_core.so \
    --bpf-program "$commerce" target/deploy/ppv_commerce.so \
    --bpf-program "$escrow" target/deploy/ppv_escrow.so >"$ledger.log" 2>&1 &
  pid=$!
  for _ in $(seq 60); do
    solana --url "$endpoint" cluster-version >/dev/null 2>&1 && break
    kill -0 "$pid" 2>/dev/null || { cat "$ledger.log" >&2; exit 1; }
    sleep 1
  done
  node "tests/rehearsal/$rehearsal.mjs" "$endpoint"
  stop
  sleep 2
done
rm -f "$ledger.log"
echo "LOCALNET_REHEARSALS_PASSED"
