#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd -- "$(dirname -- "$0")/../.." && pwd)"
IMAGE="${MOONCELLAR_TAURI_IMAGE:-localhost/mooncellar-tauri-build:latest}"

if ! podman image exists "$IMAGE"; then
  echo "==> building container image $IMAGE"
  podman build -t "$IMAGE" -f "$ROOT/tools/linux-dist/Containerfile" "$ROOT/tools/linux-dist"
fi

mkdir -p "${HOME}/.cache/mooncellar-tauri-cargo" "${HOME}/.cache/mooncellar-tauri-linuxdeploy"
echo "==> building Tauri 2 AppImage (with bundled webkit2gtk-4.1) inside $IMAGE"
podman run --rm \
  -e APPIMAGE_EXTRACT_AND_RUN=1 \
  -e NO_STRIP=true \
  -v "$ROOT:/work:Z" \
  -v "${HOME}/.cache/mooncellar-tauri-cargo:/usr/local/cargo/registry:Z" \
  -v "${HOME}/.cache/mooncellar-tauri-linuxdeploy:/root/.cache/tauri:Z" \
  -w /work \
  "$IMAGE" \
  bash -euo pipefail -c '
    bun install
    bunx tauri build --bundles appimage
  '

echo "==> done:"
ls -lh "$ROOT"/src-tauri/target/release/bundle/appimage/*.AppImage
