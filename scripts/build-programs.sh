#!/usr/bin/env bash
set -euo pipefail

# Build every program and IDL with the pinned toolchain, then prove what came
# out. The flag asks for SBPF v3; scripts/check-sbpf.mjs reads the binaries and
# decides. Every gate and release workflow builds through this script.

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
# shellcheck source=scripts/toolchain.env
source "${root}/scripts/toolchain.env"
# The programs built are those of the current directory, so a workflow can build
# a candidate checkout with the checks of the ref it was dispatched from.

require() {
  local expected="$1" actual
  shift
  actual="$("$@" --version 2>/dev/null | head -1 || true)"
  [[ "${actual}" == "${expected}" || "${actual}" == "${expected} "* ]] || {
    echo "Expected ${expected}, found ${actual:-nothing}. Run scripts/install-sbf-toolchain.sh." >&2
    exit 1
  }
}
require "anchor-cli ${PPV_ANCHOR_VERSION}" anchor
require "cargo-build-sbf ${PPV_CARGO_BUILD_SBF_VERSION}" cargo-build-sbf

RUSTUP_TOOLCHAIN="${PPV_IDL_TOOLCHAIN:-${PPV_IDL_NIGHTLY}}" \
  anchor build -- --tools-version "${PPV_PLATFORM_TOOLS}" --arch "${PPV_SBPF_ARCH}"

node "${root}/scripts/check-sbpf.mjs" \
  target/deploy/ppv_core.so target/deploy/ppv_commerce.so target/deploy/ppv_escrow.so
