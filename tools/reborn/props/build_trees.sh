#!/usr/bin/env bash
# Rebuilds the Le-Wahi giant-tree LOD GLBs from the downloaded Sketchfab models (tools/reborn/assets/fetch_sketchfab.py).
# Needs Blender 4.x on PATH and the raw models in tools/reborn/assets_src/sketchfab/<uid>/model.glb (git-ignored).
# Only the Ceiba command is recorded here: the banyan, gelmi and kobalt commands were run by an earlier session that did not write
# them down. Re-derive them from the matching rf_*.json (cards, bark, cluster) before re-running those.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
RAW="$HERE/../assets_src/sketchfab"
OUT="${1:-$HERE/../../../native-godot/game/reborn/props}"

# Ceiba (Valery.Li, CC BY): 1.62 M faces, buttresses are soft flutes 8-16 m wide at the foot. A flat 9k-face wood budget turned
# them into a cone, so the first 14 m of wood gets its own 5200 / 1500 / 350 triangles (owner review 4, LE2-1).
blender -b -P "$HERE/process_tree.py" -- "$RAW/9142b8f06e384f1c9554c9b10da79d2a/model.glb" "$OUT" rf_ceiba \
  cluster=3.5 cards=4500,1500,480 bark=9000,3000,900 basezone=14 basebark=5200,1500,350
