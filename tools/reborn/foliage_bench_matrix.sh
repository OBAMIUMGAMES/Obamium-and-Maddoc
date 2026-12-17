#!/bin/bash
# Foliage benchmark matrix: every run sequentially (never in parallel: the machine is a shared software rasteriser and
# parallel runs would corrupt the frame times), each under xvfb with --fixed-fps 30. Outputs production/qa/evidence/reborn/fol4_<name>/
# and one line per run in production/qa/evidence/reborn/fol4_matrix.log (tag, start/end epoch, exit code, load averages at start/end,
# so runs that overlapped other heavy work can be flagged).
#
#   nohup tools/reborn/foliage_bench_matrix.sh > /dev/null 2>&1 &            # PHASE=all: main matrix, then the extras
#   PHASE=main|extras  tools/reborn/foliage_bench_matrix.sh                  # one phase
#   TAGS="cell64 lod_dither" tools/reborn/foliage_bench_matrix.sh            # only these runs (names without the fol4_ prefix)
#
# main   : base_r1..r3 (clean worktree at 355cf85), cur_default_r1..r2, one run per flag, all_candidate. Routes le_walk then le_aerial in ONE
#          process (one cold load): 70 and 40 measured frames, 8 warm-up frames, fixed simulated clock 1/30 s.
# extras : idle scene (--only=zzz), le_canopy passes (base, cur_default, all_candidate), cur_default_r3, a second repeat (_r2) of every flag
#          run for the noise band.
# stills : tag fol4_s_<name>: --route=none --shots for base, cur_default and every flag: a fixed frame sequence, so the three PNGs are pixel-comparable
#          across configs (same shader TIME) and the draws/primitives/objects of the three still views are exact, noise-free counters.
# Environment: REPO (default /home/user/mnr), BASE (clean worktree, default /home/user/mnr_base), PHASE, TAGS, SKIP_DONE=1 (skip a tag whose
# summary.json exists), ROUTE_FRAMES (70), AERIAL_FRAMES (40), WARM (8).
# Frame times from this machine are desktop software GL (llvmpipe), not mobile numbers; a failed run never stops the script.
set -u
REPO=${REPO:-/home/user/mnr}
BASE=${BASE:-/home/user/mnr_base}
PHASE=${PHASE:-all}
WANT=${TAGS:-}
ROUTE_FRAMES=${ROUTE_FRAMES:-70}
AERIAL_FRAMES=${AERIAL_FRAMES:-40}
WARM=${WARM:-8}
HARNESS=$REPO/native-godot/tests/reborn/foliage_bench.gd
OUT=$REPO/production/qa/evidence/reborn
LOG=$OUT/fol4_matrix.log
export PATH=/home/user/tools-godot/bin:$PATH
mkdir -p "$OUT"
ROUTE_ARGS="--route=le_walk,le_aerial --frames=$ROUTE_FRAMES --frames-le_aerial=$AERIAL_FRAMES"
CANOPY_ARGS="--route=le_canopy --frames=$ROUTE_FRAMES"

# run <name> <project root> <--foliage flags> [extra harness args] [route args]
run() {
  local name=$1 proj=$2 flags=$3 extra=${4:-} rargs=${5:-$ROUTE_ARGS}
  local tag=fol4_$name
  if [ -n "$WANT" ] && ! echo " $WANT " | grep -q " $name "; then return 0; fi
  if [ "${SKIP_DONE:-0}" = "1" ] && [ -f "$OUT/$tag/summary.json" ]; then echo "skip $tag" >> "$LOG"; return 0; fi
  local s e rc l1 l2
  s=$(date +%s); l1=$(cut -d' ' -f1 /proc/loadavg)
  local fol=()
  if [ -n "$flags" ]; then fol=("--foliage=$flags"); fi
  (cd "$proj/native-godot/game" && timeout 2700 xvfb-run -a -s "-screen 0 1280x720x24" godot --rendering-method gl_compatibility \
    --resolution 1280x720 --fixed-fps 30 --script "$HARNESS" -- $rargs --warm=$WARM --out=$tag --outroot="$OUT" \
    --progress=25 "${fol[@]}" $extra) > "$OUT/$tag.log" 2>&1
  rc=$?
  e=$(date +%s); l2=$(cut -d' ' -f1 /proc/loadavg)
  echo "$tag start=$s end=$e rc=$rc load_start=$l1 load_end=$l2 proj=$(basename "$proj") flags=\"$flags\" extra=\"$extra\" route=\"$rargs\"" >> "$LOG"
}

# name:flags
FLAG_RUNS=(
  "cell32:cell_m=32" "cell64:cell_m=64" "cell128:cell_m=128" "aabb_cons:aabb=conservative" "lod_off:lod_fade=off"
  "lod_dither:lod_fade=dither" "custom_data:custom_data=1" "wind_v2:wind=v2" "imp4:imp_views=4"
  "upload_perinst:upload=per_instance" "tint_ground:tint=ground"
  "all_candidate:cell_m=64,aabb=conservative,lod_fade=dither,custom_data=1,wind=v2,tint=ground"
)

if [ "$PHASE" = "all" ] || [ "$PHASE" = "main" ]; then
  echo "# matrix main start $(date -u +%FT%TZ) repo=$REPO base=$BASE" >> "$LOG"
  # make sure the current checkout's imported cache is complete (new atlases, shaders); idempotent
  (cd "$REPO/native-godot/game" && timeout 900 godot --headless --path . --import > "$OUT/fol4_import.log" 2>&1)
  echo "# import rc=$?" >> "$LOG"
  run base_r1 "$BASE" "" "--shots"
  run base_r2 "$BASE" ""
  run base_r3 "$BASE" ""
  run cur_default_r1 "$REPO" "" "--shots"
  run cur_default_r2 "$REPO" ""
  for fr in "${FLAG_RUNS[@]}"; do
    extra=""; [ "${fr%%:*}" = "all_candidate" ] && extra="--shots"
    run "${fr%%:*}" "$REPO" "${fr#*:}" "$extra"
  done
  echo "# matrix main end $(date -u +%FT%TZ)" >> "$LOG"
fi

if [ "$PHASE" = "all" ] || [ "$PHASE" = "extras" ]; then
  echo "# matrix extras start $(date -u +%FT%TZ)" >> "$LOG"
  run idle "$REPO" "" "--only=zzz --shots"
  run canopy_base "$BASE" "" "" "$CANOPY_ARGS"
  run canopy_cur_default "$REPO" "" "" "$CANOPY_ARGS"
  run canopy_all_candidate "$REPO" "cell_m=64,aabb=conservative,lod_fade=dither,custom_data=1,wind=v2,tint=ground" "" "$CANOPY_ARGS"
  run cur_default_r3 "$REPO" ""
  for fr in "${FLAG_RUNS[@]}"; do
    run "${fr%%:*}_r2" "$REPO" "${fr#*:}"
  done
  echo "# matrix extras end $(date -u +%FT%TZ)" >> "$LOG"
fi

if [ "$PHASE" = "all" ] || [ "$PHASE" = "stills" ]; then
  echo "# matrix stills start $(date -u +%FT%TZ)" >> "$LOG"
  SHOT_ARGS="--route=none"
  run "s_base" "$BASE" "" "--shots" "$SHOT_ARGS"
  run "s_cur_default" "$REPO" "" "--shots" "$SHOT_ARGS"
  for fr in "${FLAG_RUNS[@]}"; do
    run "s_${fr%%:*}" "$REPO" "${fr#*:}" "--shots" "$SHOT_ARGS"
  done
  echo "# matrix stills end $(date -u +%FT%TZ)" >> "$LOG"
fi
echo "# matrix end $(date -u +%FT%TZ)" >> "$LOG"
