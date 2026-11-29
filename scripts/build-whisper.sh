#!/usr/bin/env bash
set -Eeuo pipefail
[[ $# == 2 ]] || { echo "Usage: build-whisper.sh SOURCE_DIR BIN_DIR" >&2; exit 2; }
source_dir="$(realpath "$1")"
bin_dir="$(realpath "$2")"
build="$(mktemp -d)"
trap 'rm -rf -- "$build"' EXIT
# Static whisper/ggml libraries keep the CLI independent of build paths.
cmake -S "$source_dir" -B "$build" -DCMAKE_BUILD_TYPE=Release \
  -DBUILD_SHARED_LIBS=OFF -DWHISPER_BUILD_TESTS=OFF -DWHISPER_BUILD_EXAMPLES=ON \
  -DWHISPER_BUILD_SERVER=OFF -DGGML_NATIVE=OFF -DGGML_OPENMP=OFF
cmake --build "$build" --target whisper-cli --parallel 2
install -m 0755 "$build/bin/whisper-cli" "$bin_dir/whisper-cli"
"$bin_dir/whisper-cli" --help >/dev/null 2>&1
