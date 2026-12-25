#!/usr/bin/env bash
set -euo pipefail

# LB-03C: rehearse upgrading devnet's current SBPF v0 programs to the SBPF v3
# candidate on a local validator. Local only: every key is thrown away and the
# test refuses any endpoint but 127.0.0.1.
#
# usage: rehearse-sbpfv3-upgrade.sh <snapshot-dir> <v3-dir> <v0-dir> <idl-dir> <released-escrow-idl.json>
#
#   snapshot-dir  <program>-devnet.so and accounts/*.json (scripts/snapshot-devnet.mjs)
#   v3-dir        the candidate's three .so files, SBPF v3
#   v0-dir        the same source built as SBPF v0, which the runtime must refuse
#   idl-dir       the candidate's three IDLs

[[ $# -eq 5 ]] || { sed -n '4,16p' "$0" >&2; exit 2; }
snapshot="$(realpath "$1")"; v3="$(realpath "$2")"; v0="$(realpath "$3")"; idl="$(realpath "$4")"; old="$(realpath "$5")"
port="${PPV_REHEARSAL_PORT:-8899}"
root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

work="$(mktemp -d)"
validator=""
cleanup() {
  [[ -z "${validator}" ]] || { kill "${validator}" 2>/dev/null || true; wait "${validator}" 2>/dev/null || true; }
  rm -rf "${work}"
}
trap cleanup EXIT
cd "${root}"

solana-keygen new --silent --no-bip39-passphrase --outfile "${work}/payer.json" >/dev/null
payer="$(solana-keygen pubkey "${work}/payer.json")"

programs=()
for program in ppv_core ppv_commerce ppv_escrow; do
  id="$(sed -n "s/^${program} = \"\(.*\)\"$/\1/p" "${root}/Anchor.toml" | head -1)"
  programs+=(--upgradeable-program "${id}" "${snapshot}/${program}-devnet.so" "${payer}")
done

# The CLI refuses to write SBPF v0 at all, so the v0 buffers are put in the
# ledger directly: what is under test is the runtime's refusal, not the CLI's.
mkdir "${work}/buffers"
node --input-type=module -e '
  import { readFileSync, writeFileSync } from "node:fs";
  import web3 from "@solana/web3.js";
  const [work, v0, snapshot, authority] = process.argv.slice(1);
  const index = {};
  for (const name of ["ppv_core", "ppv_commerce", "ppv_escrow"]) {
    for (const [kind, path] of [["v0", `${v0}/${name}.so`], ["released", `${snapshot}/${name}-devnet.so`]]) {
      const header = Buffer.alloc(5);
      header.writeUInt32LE(1);
      header[4] = 1;
      const data = Buffer.concat([header, new web3.PublicKey(authority).toBuffer(), readFileSync(path)]);
      const pubkey = web3.Keypair.generate().publicKey.toBase58();
      index[`${kind}:${name}`] = pubkey;
      const account = { lamports: 1e10, data: [data.toString("base64"), "base64"], owner: "BPFLoaderUpgradeab1e11111111111111111111111", executable: false, rentEpoch: 0, space: data.length };
      writeFileSync(`${work}/buffers/${pubkey}.json`, JSON.stringify({ pubkey, account }));
    }
  }
  writeFileSync(`${work}/buffers.json`, JSON.stringify(index));
' "${work}" "${v0}" "${snapshot}" "${payer}"

gate=B8JJXCy5amZyWG9r7EnUYLwzXSXTxG7GZ1qZ1qggo83g # SIMD-0500
url="http://127.0.0.1:${port}"
stop() { kill "${validator}" 2>/dev/null || true; wait "${validator}" 2>/dev/null || true; validator=""; }

rehearse() { # <expected gate state> <control: 0|1> <programs to upgrade> [validator flags]
  local state="$1" control="$2" upgraded="$3"
  shift 3
  solana-test-validator --reset --quiet --ledger "${work}/ledger" --mint "${payer}" \
    --rpc-port "${port}" --faucet-port "$((port + 1001))" --gossip-port "$((port + 2001))" \
    --dynamic-port-range "$((port + 2100))-$((port + 2200))" "$@" \
    --account-dir "${snapshot}/accounts" --account-dir "${work}/buffers" "${programs[@]}" >"${work}/validator.log" 2>&1 &
  validator=$!
  for _ in $(seq 1 90); do
    solana --url "${url}" cluster-version >/dev/null 2>&1 && break
    sleep 1
  done
  solana --url "${url}" feature status "${gate}" | grep -q "${state}" || {
    echo "SIMD-0500 is not '${state}' on the local validator" >&2
    exit 1
  }
  PPV_REHEARSAL_URL="${url}" PPV_REHEARSAL_SNAPSHOT="${snapshot}" PPV_REHEARSAL_V3="${v3}" PPV_REHEARSAL_BUFFERS="${work}/buffers.json" \
  PPV_REHEARSAL_IDL="${idl}" PPV_REHEARSAL_OLD_ESCROW_IDL="${old}" PPV_REHEARSAL_PAYER="${work}/payer.json" PPV_REHEARSAL_CONTROL="${control}" \
  PPV_REHEARSAL_PROGRAMS="${upgraded}" PPV_REHEARSAL_OUT="${PPV_REHEARSAL_OUT:+${PPV_REHEARSAL_OUT}.${upgraded//,/+}.json}" \
    node --import tsx tests/rehearsal/sbpfv3-upgrade.ts
  stop
}

# Control first: with the gate off, the same v0 buffers are accepted. So the
# refusals in the real run are the gate's, not a fault in how they are sent.
rehearse 'inactive' 1 all --deactivate-feature "${gate}"
rehearse 'active since' 0 ppv_core,ppv_commerce,ppv_escrow
# Core and Commerce source is unchanged, so an Escrow-only upgrade is the likely one.
rehearse 'active since' 0 ppv_escrow
