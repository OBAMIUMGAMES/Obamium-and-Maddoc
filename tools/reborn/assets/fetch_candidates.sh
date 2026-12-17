#!/usr/bin/env bash
# Reproducible download of the owner-named candidate models into tools/reborn/assets_src (git-ignored).
# Writes SHA256 sums to tools/reborn/assets/candidates.sha256 . Sources and licences: design/mata-nui-reborn/ASSET-REGISTRY.md
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"; dst="$here/../assets_src/candidates"; mkdir -p "$dst/mint" "$dst/vinish"
# mint.gg - CC0 1.0 - https://mint.gg/free-3d-models/basalt-column-rock
curl -fsSL -m 90 -o "$dst/mint/basalt-column-rock.glb" https://mint.gg/free-3d-models/download/basalt-column-rock
# vinish.dev cliff kit - CC BY 4.0 (credit: "<name>" by vinish.dev) - https://vinish.dev/free-3d-models/cliffs
for m in basalt-column-cliff granite-cliff-wall granite-cliff-tall granite-cliff-outer-corner granite-cliff-inner-corner granite-cliff-ledge granite-cliff-overhang granite-cliff-end-slope granite-cliff-path-ramp sandstone-cliff-wall sea-cliff waterfall-cliff; do
  curl -fsSL -m 90 -o "$dst/vinish/$m.glb" "https://vinish-models.pages.dev/cliffs/$m.glb" || echo "MISSING $m"
  curl -fsSL -m 40 -o "$dst/vinish/$m.webp" "https://vinish-models.pages.dev/cliffs/$m.webp" || true
done
( cd "$dst" && find . -type f \( -name '*.glb' \) | sort | xargs sha256sum ) > "$here/candidates.sha256"
echo done; wc -l "$here/candidates.sha256"
