#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd -- "$(dirname -- "$0")/../.." && pwd)"
IMAGE="${MOONCELLAR_TAURI_IMAGE:-localhost/mooncellar-tauri-build:latest}"

if ! podman image exists "$IMAGE"; then
  echo "==> building container image $IMAGE"
  podman build -t "$IMAGE" -f "$ROOT/tools/linux-dist/Containerfile" "$ROOT/tools/linux-dist"
fi

mkdir -p "${HOME}/.cache/mooncellar-tauri-cargo"
echo "==> building frontend + Rust/Tauri Linux binary inside $IMAGE"
podman run --rm \
  -v "$ROOT:/work:Z" \
  -v "${HOME}/.cache/mooncellar-tauri-cargo:/usr/local/cargo/registry:Z" \
  -w /work \
  "$IMAGE" \
  bash -euo pipefail -c '
    bun install
    bun run build
    cd src-tauri
    cargo build --release
  '

echo "==> done: $ROOT/src-tauri/target/release/"
ls -lh "$ROOT/src-tauri/target/release/" | head -n 20
