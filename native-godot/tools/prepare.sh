#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p build game/generated
node tools/interchange.mjs
node tools/swarm.mjs
godot --headless --path . --script tools/actors.gd
node tools/world.mjs
godot --headless --path . --script tools/bake.gd
python3 tools/textures.py
godot --headless --path game --import
