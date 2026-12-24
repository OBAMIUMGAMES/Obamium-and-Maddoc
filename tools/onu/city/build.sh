#!/bin/bash
# build.sh <work dir>: the placed underworld (p/*.npz, plan/*.json) to the game's files in assets/world/onu/
# Kept light is used again unless LIGHT=1 (after anything was moved: about a minute). Needs numpy, scipy, Pillow, scikit-image, fast_simplification.
H=$(cd "$(dirname "$0")" && pwd); cd "${1:?a work directory}"; export OMP_NUM_THREADS=2; set -e
for f in plan plan_cave plan_mine stairs aprons walked places; do [ -f $f.json ] || cp "$H/plan/$f.json" .; done
mkdir -p p x v out/onu pg; for f in "$H"/pictures/*.jpg; do n=$(basename $f); [ -f pg/${n/_c./.} ] || cp $f pg/${n/_c./.}; done
python3 "$H/join.py"
if [ -n "$LIGHT" ]; then python3 "$H/world_light.py" rock; for i in 0 1 2 3; do python3 "$H/world_light.py" $i >/dev/null & done; wait; python3 "$H/world_light.py" join; fi
python3 "$H/lod_in.py"; node "$H/lods.mjs" x/[!@]*.bin >/dev/null & python3 "$H/land_in.py" raw & wait
node "$H/lods_land.mjs" first ${LAND_E:-.06}; python3 "$H/land_in.py" cells; node "$H/lods_land.mjs" cells; python3 "$H/world_out.py" | tail -4; python3 "$H/under_walk.py"
python3 "$H/world_data.py" out/onu; cp out/onu/* "$H/../../../assets/world/onu/"
