#!/usr/bin/env bash
# Builds the recovery candidate and proves it against state the normal build
# created: no new agreement or deposit, and every way out still open.
#
#   scripts/build-recovery.sh <output-dir>
#
# Needs the normal build in target/ (scripts/build-programs.sh). Deploys nothing.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
out=${1:?usage: build-recovery.sh <output-dir>}
# shellcheck source=scripts/toolchain.env
source scripts/toolchain.env
mkdir -p "$out"

RUSTUP_TOOLCHAIN="${PPV_IDL_TOOLCHAIN:-$PPV_IDL_NIGHTLY}" cargo-build-sbf \
  --tools-version "$PPV_PLATFORM_TOOLS" --arch "$PPV_SBPF_ARCH" \
  --manifest-path programs/ppv_escrow/Cargo.toml \
  --features ingress-closed --sbf-out-dir "$out" -- --locked
node scripts/check-sbpf.mjs "$out/ppv_escrow.so"
if cmp -s "$out/ppv_escrow.so" target/deploy/ppv_escrow.so; then
  echo "the recovery build is identical to the normal one" >&2; exit 1
fi
PPV_RECOVERY_SO="$out/ppv_escrow.so" npm run test:svm -- tests/rehearsal/recovery.ts
sha256sum "$out/ppv_escrow.so"
