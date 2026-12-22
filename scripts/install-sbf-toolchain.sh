#!/usr/bin/env bash
set -euo pipefail

# Install the Agave CLI, cargo-build-sbf and platform-tools pinned in
# toolchain.env. Downloads are checked against pinned SHA-256 values before they
# are unpacked. Prints the directories to put first on PATH; on GitHub Actions
# it adds them itself.

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
# shellcheck source=scripts/toolchain.env
source "${root}/scripts/toolchain.env"
prefix="${PPV_TOOLCHAIN_DIR:-${HOME}/.local/share/ppv-toolchain}"
agave="${prefix}/agave-${PPV_AGAVE_VERSION}"
builder="${prefix}/cargo-build-sbf-${PPV_CARGO_BUILD_SBF_VERSION}"
tools="${HOME}/.cache/solana/${PPV_PLATFORM_TOOLS}/platform-tools"

work="$(mktemp -d)"
trap 'rm -rf "${work}"' EXIT

fetch() { # <url> <sha256> <into>
  curl --proto '=https' --tlsv1.2 -sSfL -o "${work}/download" "$1"
  echo "$2  ${work}/download" | sha256sum --check --quiet
  rm -rf "$3.partial"
  mkdir -p "$3.partial"
  tar -xjf "${work}/download" -C "$3.partial"
  rm -rf "$3"
  mv "$3.partial" "$3"
}

[[ "$(uname -sm)" == "Linux x86_64" ]] || { echo "Pinned downloads are for Linux x86_64." >&2; exit 1; }

[[ -x "${agave}/solana-release/bin/solana" ]] || fetch \
  "https://github.com/anza-xyz/agave/releases/download/v${PPV_AGAVE_VERSION}/solana-release-x86_64-unknown-linux-gnu.tar.bz2" \
  "${PPV_AGAVE_SHA256}" "${agave}"
[[ -x "${tools}/rust/bin/rustc" ]] || fetch \
  "https://github.com/anza-xyz/platform-tools/releases/download/${PPV_PLATFORM_TOOLS}/platform-tools-linux-x86_64.tar.bz2" \
  "${PPV_PLATFORM_TOOLS_SHA256}" "${tools}"
[[ -x "${builder}/bin/cargo-build-sbf" ]] || {
  rustup toolchain install "${PPV_CARGO_BUILD_SBF_RUST}" --profile minimal
  cargo "+${PPV_CARGO_BUILD_SBF_RUST}" install cargo-build-sbf \
    --version "${PPV_CARGO_BUILD_SBF_VERSION}" --locked --root "${builder}"
}

"${agave}/solana-release/bin/solana" --version
"${builder}/bin/cargo-build-sbf" --version | head -1
"${tools}/rust/bin/rustc" --version | grep -F "rustc ${PPV_SBF_RUSTC}"
for dir in "${agave}/solana-release/bin" "${builder}/bin"; do
  if [[ -n "${GITHUB_PATH:-}" ]]; then echo "${dir}" >> "${GITHUB_PATH}"; else echo "PATH: ${dir}"; fi
done
