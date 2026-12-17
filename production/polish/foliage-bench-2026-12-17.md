# Foliage benchmark: harness and baseline (2026-12-17)

Owner: performance analyst. Phase 1 of 2 (harness + clean baseline). Phase 2 (flag matrix) is run by the lead once the other
specialists have landed. **Every frame time below comes from desktop software GL (Mesa llvmpipe under Xvfb) on a shared,
heavily loaded 4-core machine: it is not a mobile number and not an Android/S24/Tab S9 FE claim.** Draw calls, primitives, objects,
instance counts and memory counters are exact renderer facts and are the primary baseline.

## 1. Milestone log

| # | milestone | state |
|---|---|---|
| 1 | harness `native-godot/tests/reborn/foliage_bench.gd` | written; idle-scene smoke run passed on the baseline worktree and on HEAD c905bed (clock fixed 1/30, RSS, flags parsed) |
| 2 | report tool `tools/reborn/foliage_bench_report.py` | written, compiles; to be exercised on real summaries |
| 3 | method change (16:15): natural cold streaming needs one scatter job per frame and Le-Wahi queues ~3,200 jobs (measured: `pend=3157` after 350 frames, 0.5-0.9 s/frame), i.e. > 2,000 frames per cold load; the default settle is now `--settle=flush` (terrain `load_now`, then one timed `scatter.flush()`) | done |
| 4 | matrix `tools/reborn/foliage_bench_matrix.sh` launched 16:19 UTC, sequential, log `production/qa/evidence/reborn/fol4_matrix.log` | base_r1..r3 clean and finished 16:24Z |
| 6 | main matrix (base_r1..r3, cur_default_r1..r2, 12 flag runs) finished 16:50Z, all rc=0; extras and stills finished 17:03Z (`# matrix end`) | done |
| 5 | contamination (lead notice 16:28Z): uncommitted lead edits + a 12-layer terrain atlas were live in /home/user/mnr 16:23-16:28Z | `fol4_cur_default_r1`, `fol4_cur_default_r2`, `fol4_cell32` discarded; `godot --headless --import` re-run in /home/user/mnr (imported terrain atlas md5 = HEAD source md5 verified); all cur_* runs restarted 16:29Z from HEAD e4deec5 (`SKIP_DONE=1`, base runs kept: separate worktree, finished before the window) |

## 2. Engine API check (docs/engine-reference/godot/, read before use)

`breaking-changes.md` (4.6 -> 4.7 table, last verified 2026-10-17) and `deprecated-apis.md` were read. APIs the harness uses and
what was found:

| API | verdict |
|---|---|
| `Time.get_ticks_usec()` | the `Time` singleton is the listed replacement for `OS.get_ticks_msec()`; used, `OS.get_ticks_*` avoided |
| `RenderingServer.get_rendering_info(RENDERING_INFO_TOTAL_{DRAW_CALLS,PRIMITIVES,OBJECTS}_IN_FRAME)` | not in either list; works in gl_compatibility (probe: 1 draw / 12 primitives for one box) |
| `Performance.get_monitor(MEMORY_STATIC, RENDER_TEXTURE_MEM_USED, RENDER_BUFFER_MEM_USED, RENDER_VIDEO_MEM_USED)` | not in either list; all four are non-zero in gl_compatibility |
| `RenderingServer.viewport_get_measured_render_time_cpu/gpu` | **returns 0.0 in gl_compatibility** (probed) so it is not used; no GPU frame time is available from the engine in this renderer, which is why the device run needs an external GPU profiler |
| `Viewport.get_texture().get_image()`, `Image.save_png`, `FileAccess.open/store_string/get_line`, `JSON.stringify`, `DirAccess.make_dir_recursive_absolute`, `OS.get_cmdline_user_args` | not in either list. 4.4 note: `FileAccess.store_*` returns `bool` (ignored here, no change in behaviour) |
| `await process_frame` coroutine | unchanged; note a runtime error inside an awaited coroutine does not quit the SceneTree, so the harness could hang: always read the log |
| 4.7 packed-array element-write change | not relevant (the harness never relies on a packed array setter) |
| `Engine.get_version_info()` | used for the version string only |

Probed behaviours that are NOT in the docs and matter for the harness:
- `--fixed-fps 30` works with `--script` (every `_process(delta)` is exactly 0.03333 s), but the first ~7 frames are jittery
  (0.025, 0.0333, 0.0417, 0.0292, 0.030, 0.0325). The harness stores those 12 start-up deltas in `summary.json` (`clock.startup_deltas`)
  and judges only later frames. `--fixed-fps` is consumed by the engine and does not appear in `OS.get_cmdline_args()`.
- `FileAccess.get_file_as_string("/proc/self/status")` returns an empty string (reported length 0); the harness reads it line by line for RSS.
- **Concern for the engine programmer**: while it was being written, `reborn/foliage_config.gd` failed to parse
  (`_set(k: String, v: String)` overrides `Object._set(StringName, Variant) -> bool`; rename it, e.g. `_set_flag`). The harness
  tolerates a missing or non-loading config and records `foliage_note` in the summary, but `--foliage=` has no effect until it loads.

## 3. Harness: how it works

`native-godot/tests/reborn/foliage_bench.gd` (SceneTree script, same world as `terrain_render.gd`: streamed terrain, water, scatter,
sun, fog, no shadows, 1280x720, FOV 60). Arguments after `--`:
`--route=le_walk|le_canopy|le_aerial|le_all|none --frames=N --warm=N --out=<tag> --foliage=k=v,... --only=prefixes --shots --load-max=N --progress=N`.

- **Routes (Le-Wahi, constant speed, indexed by frame number, never by wall time).** Frame `i` of `N` is at arc length `i/(N-1) x length`.
  - `le_walk`: eye 1.8 m, Catmull-Rom through (-258,1048), (-240,1030), (-221.7,1014.3) [the le_buttress camera], (-212,1008), (-202,1005),
    (-193,1002) [the lake bank], (-186,996): 90.4 m, forest floor past the Ceiba at (-207.6,1019.4). Looks 14 m ahead. All points are land (checked against the water map).
  - `le_canopy`: the same corridor at 27 m above ground, looks 40 m ahead and 8 m lower.
  - `le_aerial`: an arc of radius 560 m around (-213,1042), bearing -90 to -50 degrees, 220 m above ground, always looking at (-213, ground, 1042).
  - `le_all` runs them in that order; before each route the camera is placed at its start and held until streaming has settled
    (scatter queue empty, terrain pending 0, 24 consecutive frames), then `--warm` frames, then the measured frames.
- **Simulated clock.** Run with `--fixed-fps 30`: the engine then hands exactly 1/30 s to every `_process`, so scatter streaming timers,
  wind/gust globals and shader TIME advance the same per rendered frame whatever the real frame time. `summary.json` records
  `clock.fixed_1_30` (true only if every frame after start-up was 1/30 s) and the harness warns if not.
- **Per frame** (`frames.csv`): real frame ms (`Time.get_ticks_usec` delta between frame starts, i.e. the cost of the frame just rendered),
  draw calls, primitives, objects in frame, static / texture / buffer / video memory (MB, Performance monitors), process RSS (every 10th frame),
  `scatter.instance_count()`, `chunk_count()`, `pending()`, terrain pending/resident sectors, camera position, and one column per numeric key
  of `scatter.stats()` if that method exists (it does not in the baseline).
- **Streaming spikes**: a route frame longer than 3 x the median of the preceding 30 frames; listed with camera position and queue depth.
- **`summary.json`**: per route and for all measured frames: ms p50/p90/p95/p99/max/mean, draws, primitives, objects (min/mean/p50/p90/p95/p99/max),
  peak memory, scatter instances and chunks, spike count; run-level: cold load (ms and frames until the first stable frame), settle time after
  each teleport, peak memory, `headline` block, clock check, adapter, resolution, flags, and the three still views' exact counters.
- **`--shots`**: `ground_<tag>.png`, `canopy_<tag>.png`, `aerial_<tag>.png` at fixed cameras (ground = le_buttress; canopy = 30 m from the Ceiba
  at 27 m height; aerial = le_aerial), after `terrain.load_now` + `scatter.flush()` as in `terrain_render.gd`. Because the settle phase before
  them takes a build-dependent number of frames, shader TIME (wind phase) differs between builds in `--shots` after a route; for pixel-comparable
  stills use `--route=none --shots` (fixed frame sequence, identical TIME).
- **`--only=zzz`**: the idle scene (terrain + water, no foliage) whose numbers a later run subtracts.
- `tools/reborn/foliage_bench_report.py run_dir_or_summary.json ... [--route R] [--delta]` prints the markdown comparison table.

## 4. Commands

Baseline worktree (detached at the commit with the unchanged scatter), git-ignored generated data copied from the main checkout
(`reborn/data/terrain/*.bin`, `reborn/data/water/water_info.bin`, produced by `tools/reborn/terrain/generate.py` + `export_sectors.py`;
170 sector files, identical to the ones the main checkout renders with), then the import:

```
git -C /home/user/mnr worktree add --detach /home/user/mnr_base 355cf85
cp reborn/data/terrain/*.bin and reborn/data/water/water_info.bin  ->  the same paths in /home/user/mnr_base/native-godot/game/
godot --headless --path /home/user/mnr_base/native-godot/game --import      (the "main.gd / hud.gd generated/*.ttf" parse errors it prints are pre-existing, unrelated to Reborn)
cp native-godot/tests/reborn/foliage_bench.gd -> /home/user/mnr_base/native-godot/tests/reborn/
```

Per run (from `/home/user/mnr_base/native-godot/game`):

```
xvfb-run -a -s "-screen 0 1280x720x24" godot --rendering-method gl_compatibility --resolution 1280x720 --fixed-fps 30 \
  --script ../tests/reborn/foliage_bench.gd -- --route=le_all --frames=150 --warm=10 --out=fol0_base_r1 --shots
```
(r2, r3: the same without `--shots`; idle scene: `--only=zzz --shots --out=fol0_idle`.)

150 frames per route: the walk and canopy routes move 0.60 m/frame (18 m/s at 30 simulated fps, a sprint: a deliberate streaming stress,
harsher than walking) and the aerial arc 2.3 m/frame (~70 m/s). Routes are short because every frame costs about a second on this
shared software rasteriser; `--frames` is a parameter for longer, slower runs.

## 5. Reading guide (applies to every table below)

**All frame times are desktop software GL (llvmpipe) on a shared 4-core machine: not a mobile number, not an Android / S24 / Tab S9 FE claim.
GPU time is unavailable in gl_compatibility (`viewport_get_measured_render_time_gpu` returns 0.0, probed), and on llvmpipe the "GPU" is the CPU anyway.**

- **Exact (primary evidence):** draw calls, primitives, objects, scatter instances/chunks, Godot memory monitors. They are identical across repeats (spread 0.0 %).
- **Not exact: milliseconds.** Noise band = the largest (max-min)/mean among the three repeats of base_main and of cur_default: p50 27.5 % (walk) / 19.5 % (aerial),
  p95 up to 49 %, p99 up to 59 %. Another worker rendered on the machine during the matrix (load average 1.3-7 at run starts, see `fol4_matrix.log`) and single
  flag runs scatter even more (`upload_perinst` and `tint_ground` aerial p50 +43..47 % with identical draws and primitives). **A frame-time delta inside the band, and in practice
  anything under ~30 %, is noise; no flag below is accepted or rejected on milliseconds alone.**
- Flag rows are one run unless the column "runs" says otherwise (cell32: 2; the median of one run is the run). Tables give the mean over a config's runs.
- **Cold load** = terrain `load_now` + one timed `scatter.flush()` (all builds) + 20 empty-queue frames (`--settle=flush`). Natural streaming builds one job per frame and
  Le-Wahi queues about 3,200 jobs (measured: 3,157 still pending after 350 frames), i.e. more than 2,000 frames per cold load: a finding for the engine programmer, not benchmarked further.
- Code under test: HEAD e4deec5 (flag code from c905bed) after the 16:28Z re-import; baseline = clean worktree at 355cf85 (generated sector/water `.bin` files copied from the main checkout).
  Discarded for contamination: `cur_default_r1/r2`, `cell32` (lead's uncommitted edits and a 12-layer terrain atlas were live 16:23-16:28Z); re-run after `godot --import`.
- **Defaults are a no-op:** `cur_default` vs the 355cf85 baseline: identical draws, primitives, objects, instance and chunk counts on every route and all three stills,
  and the stills are pixel-identical (0.00 % pixels differ by more than 8/255).

## 6. Baseline (355cf85, three repeats) and the idle scene

Routes: le_walk (70 frames, 90 m, 0.6 m/frame) then le_aerial (40 frames, 2.3 m/frame), 1280x720, FOV 60, sun without shadows, `--fixed-fps 30`, `--warm=8`.
Runs `production/qa/evidence/reborn/fol4_base_r1..r3` (stills of r1: `ground_`, `canopy_`, `aerial_fol4_base_r1.png`).

**le_walk (ground, 1.8 m eye), desktop software GL (llvmpipe), not a mobile number:**

| metric | fol4_base_r1 | fol4_base_r2 | fol4_base_r3 |
|---|---:|---:|---:|
| frames measured | 70 | 70 | 70 |
| frame ms p50 | 505.29 | 519.94 | 519.87 |
| frame ms p90 | 641.89 | 655.90 | 624.38 |
| frame ms p95 | 679.29 | 731.16 | 715.83 |
| frame ms p99 | 721.21 | 798.65 | 812.19 |
| frame ms max | 721.21 | 798.65 | 812.19 |
| frame ms mean | 511.75 | 542.73 | 526.32 |
| draw calls mean | 577.1 | 577.1 | 577.1 |
| draw calls p95 | 626 | 626 | 626 |
| draw calls max | 628 | 628 | 628 |
| primitives mean | 742,635 | 742,635 | 742,635 |
| primitives max | 825,414 | 825,414 | 825,414 |
| objects in frame mean | 577.1 | 577.1 | 577.1 |
| objects in frame max | 628 | 628 | 628 |
| scatter instances (max, route) | 25,422 | 25,422 | 25,422 |
| scatter chunks (max, route) | 18,850 | 18,850 | 18,850 |
| streaming spikes (>3x median) | 0 | 0 | 0 |
| peak static mem MB (run) | 260.6 | 260.6 | 260.6 |
| peak texture mem MB (run) | 253.5 | 253.5 | 253.5 |
| peak buffer mem MB (run) | 34.2 | 34.2 | 34.2 |
| peak video mem MB (run) | 287.6 | 287.6 | 287.6 |
| peak RSS MB (run) | 1,204 | 1,192 | 1,198 |
| scatter instances (peak, run) | 29,018 | 29,018 | 29,018 |
| cold load ms (first stable frame) | 8,322 | 8,726 | 9,353 |
| cold load frames | 8 | 8 | 8 |
| cold load capped | no | no | no |
| cold terrain load ms (sync) | 62 | 93 | 63 |
| cold scatter flush ms (all builds) | 3,396 | 3,441 | 4,076 |
| cold flush instances | 24,316 | 24,316 | 24,316 |
| cold flush chunks (MultiMeshes) | 18,148 | 18,148 | 18,148 |
| scatter builds (run) | - | - | - |
| scatter worst single build ms | - | - | - |
| scatter instance buffers MB | - | - | - |
| scatter draw estimate (all live) | - | - | - |
| AABB volume legacy (m3, sum) | - | - | - |
| AABB volume conservative (m3, sum) | - | - | - |
| settle after teleport to le_aerial ms | 5,009 | 5,212 | 5,015 |
| still ground: draws | 577 | - | - |
| still ground: primitives | 769,490 | - | - |
| still ground: objects | 577 | - | - |
| still canopy: draws | 552 | - | - |
| still canopy: primitives | 808,065 | - | - |
| still canopy: objects | 552 | - | - |
| still aerial: draws | 291 | - | - |
| still aerial: primitives | 353,586 | - | - |
| still aerial: objects | 291 | - | - |

**le_aerial (220 m), desktop software GL (llvmpipe), not a mobile number:**

| metric | fol4_base_r1 | fol4_base_r2 | fol4_base_r3 |
|---|---:|---:|---:|
| frames measured | 40 | 40 | 40 |
| frame ms p50 | 314.05 | 346.85 | 330.61 |
| frame ms p90 | 370.66 | 417.86 | 444.71 |
| frame ms p95 | 382.21 | 428.86 | 468.31 |
| frame ms p99 | 459.52 | 532.18 | 483.69 |
| frame ms max | 459.52 | 532.18 | 483.69 |
| frame ms mean | 319.75 | 366.57 | 346.77 |
| draw calls mean | 293.1 | 293.1 | 293.1 |
| draw calls p95 | 299 | 299 | 299 |
| draw calls max | 307 | 307 | 307 |
| primitives mean | 389,553 | 389,553 | 389,553 |
| primitives max | 441,842 | 441,842 | 441,842 |
| objects in frame mean | 293.1 | 293.1 | 293.1 |
| objects in frame max | 307 | 307 | 307 |
| scatter instances (max, route) | 29,018 | 29,018 | 29,018 |
| scatter chunks (max, route) | 20,717 | 20,717 | 20,717 |
| streaming spikes (>3x median) | 0 | 0 | 0 |
| peak static mem MB (run) | 260.6 | 260.6 | 260.6 |
| peak texture mem MB (run) | 253.5 | 253.5 | 253.5 |
| peak buffer mem MB (run) | 34.2 | 34.2 | 34.2 |
| peak video mem MB (run) | 287.6 | 287.6 | 287.6 |
| peak RSS MB (run) | 1,204 | 1,192 | 1,198 |
| scatter instances (peak, run) | 29,018 | 29,018 | 29,018 |
| cold load ms (first stable frame) | 8,322 | 8,726 | 9,353 |
| cold load frames | 8 | 8 | 8 |
| cold load capped | no | no | no |
| cold terrain load ms (sync) | 62 | 93 | 63 |
| cold scatter flush ms (all builds) | 3,396 | 3,441 | 4,076 |
| cold flush instances | 24,316 | 24,316 | 24,316 |
| cold flush chunks (MultiMeshes) | 18,148 | 18,148 | 18,148 |
| scatter builds (run) | - | - | - |
| scatter worst single build ms | - | - | - |
| scatter instance buffers MB | - | - | - |
| scatter draw estimate (all live) | - | - | - |
| AABB volume legacy (m3, sum) | - | - | - |
| AABB volume conservative (m3, sum) | - | - | - |
| settle after teleport to le_aerial ms | 5,009 | 5,212 | 5,015 |
| still ground: draws | 577 | - | - |
| still ground: primitives | 769,490 | - | - |
| still ground: objects | 577 | - | - |
| still canopy: draws | 552 | - | - |
| still canopy: primitives | 808,065 | - | - |
| still canopy: objects | 552 | - | - |
| still aerial: draws | 291 | - | - |
| still aerial: primitives | 353,586 | - | - |
| still aerial: objects | 291 | - | - |

**Idle scene (`--only=zzz`: terrain + water, no foliage) and le_canopy (27 m) passes** (`fol4_idle`, `fol4_canopy_*`; columns: idle walk-and-aerial run, canopy of the baseline,
canopy of cur_default, canopy of all_candidate; the idle run's frame rows are empty here because this table is filtered to le_canopy, see its summary.json:
le_walk p50 297 ms, p95 400 ms, 62 draws, 257 k primitives; le_aerial 63 draws, 294 k primitives; cold load 2.7 s):

| metric | fol4_idle | fol4_canopy_base | fol4_canopy_cur_default | fol4_canopy_all_candidate |
|---|---:|---:|---:|---:|
| frames measured | - | 70 | 70 | 70 |
| frame ms p50 | - | 772.30 | 590.36 | 559.01 |
| frame ms p90 | - | 959.61 | 863.37 | 831.94 |
| frame ms p95 | - | 1,007 | 963.91 | 887.71 |
| frame ms p99 | - | 1,289 | 1,264 | 985.42 |
| frame ms max | - | 1,289 | 1,264 | 985.42 |
| frame ms mean | - | 786.92 | 645.33 | 613.95 |
| draw calls mean | - | 563.4 | 563.4 | 959.0 |
| draw calls p95 | - | 602 | 602 | 1,020 |
| draw calls max | - | 604 | 604 | 1,022 |
| primitives mean | - | 772,703 | 772,703 | 528,695 |
| primitives max | - | 887,044 | 887,044 | 608,947 |
| objects in frame mean | - | 563.4 | 563.4 | 959.0 |
| objects in frame max | - | 604 | 604 | 1,022 |
| scatter instances (max, route) | - | 25,422 | 25,422 | 25,422 |
| scatter chunks (max, route) | - | 18,850 | 18,850 | 12,524 |
| streaming spikes (>3x median) | - | 0 | 0 | 0 |
| peak static mem MB (run) | 100.8 | 232.6 | 233.5 | 212.9 |
| peak texture mem MB (run) | 53.8 | 248.8 | 248.8 | 248.8 |
| peak buffer mem MB (run) | 8.5 | 33.5 | 33.5 | 33.5 |
| peak video mem MB (run) | 62.3 | 282.4 | 282.4 | 282.4 |
| peak RSS MB (run) | 513.8 | 1,220 | 1,248 | 1,204 |
| scatter instances (peak, run) | 0 | 25,422 | 25,422 | 25,422 |
| cold load ms (first stable frame) | 2,666 | 8,367 | 8,059 | 12,517 |
| cold load frames | 8 | 8 | 8 | 8 |
| cold load capped | no | no | no | no |
| cold terrain load ms (sync) | 67 | 78 | 67 | 60 |
| cold scatter flush ms (all builds) | 0 | 3,236 | 3,328 | 5,286 |
| cold flush instances | 0 | 24,316 | 24,316 | 24,316 |
| cold flush chunks (MultiMeshes) | 0 | 18,148 | 18,148 | 12,077 |
| scatter builds (run) | 0 | - | 3,541 | 3,541 |
| scatter worst single build ms | 0.0 | - | 103.2 | 144.4 |
| scatter instance buffers MB | 0.00 | - | 5.36 | 6.71 |
| scatter draw estimate (all live) | 0 | - | 19,395 | 12,762 |
| AABB volume legacy (m3, sum) | 0 | - | 18,625,515,728 | 14,949,671,548 |
| AABB volume conservative (m3, sum) | 0 | - | 0 | 3,063,526,277 |
| settle after teleport to le_aerial ms | 4,236 | - | - | - |
| still ground: draws | 52 | - | - | - |
| still ground: primitives | 255,090 | - | - | - |
| still ground: objects | 52 | - | - | - |
| still canopy: draws | 55 | - | - | - |
| still canopy: primitives | 291,174 | - | - | - |
| still canopy: objects | 55 | - | - | - |
| still aerial: draws | 68 | - | - | - |
| still aerial: primitives | 284,774 | - | - | - |
| still aerial: objects | 68 | - | - | - |

Foliage cost = baseline minus idle (exact counters, le_walk route means): **+515 draws, +486 k primitives**; le_aerial: +230 draws, +95 k primitives; peak texture memory
+200 MB (53.8 -> 253.5), static memory +160 MB (100.8 -> 260.6), buffer memory +25.7 MB (8.5 -> 34.2), process RSS +690 MB (514 -> 1,204; includes llvmpipe's software buffers).
Cold scatter build: 24,316 instances in 18,148 MultiMeshes, 6,051 builds, worst single build 128 ms (on this machine), 3.3-4.1 s for the whole flush.

## 7. Flag matrix (per config, deltas against base_main and cur_default)

Reference for every delta = `cur_default` (mean of 3). `d p50 vs base` is against the 355cf85 mean. Tables are the unedited output of
`python3 -I tools/reborn/foliage_bench_report.py --matrix production/qa/evidence/reborn --route <route>`.

#### Matrix, route le_walk: desktop software GL (llvmpipe), not a mobile number; GPU time is unavailable in gl_compatibility

Noise band (largest (max-min)/mean over the repeats of base_main and cur_default; a delta inside it is noise):

| metric | p50 | p95 | p99 | max | mean | draws | prims | flush | rss |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| band | 27.5% | 37.9% | 58.9% | 58.9% | 28.9% | 0.0% | 0.0% | 18.7% | 2.7% |

- `base` repeats (3): p50 505.29, 519.94, 519.87 ms; p95 679.29, 731.16, 715.83 ms; draws 577.1, 577.1, 577.1
- `cur_default` repeats (3): p50 446.57, 566.85, 434.21 ms; p95 600.80, 827.26, 574.38 ms; draws 577.1, 577.1, 577.1
- spread of p50 between the repeats of each flag run: cell32 46.7%

| config | runs | p50 ms | p95 ms | p99 ms | max ms | draws mean | prims mean | tex MB | static MB | buf MB | RSS MB | spikes | cold flush ms | cold load ms | d p50 vs base | d p50 vs cur | d draws vs cur | d prims vs cur |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| base | 3 | 515.03 | 708.76 | 777.35 | 777.35 | 577.1 | 742,635 | 253.5 | 260.6 | 34.2 | 1,198 | 0.0 | 3,638 | 8,801 | +0.0% | +6.7% | +0.0% | +0.0% |
| cur_default | 3 | 482.54 | 667.48 | 774.57 | 774.57 | 577.1 | 742,635 | 253.5 | 261.6 | 34.2 | 1,213 | 0.0 | 3,348 | 8,963 | -6.3% | +0.0% | +0.0% | +0.0% |
| aabb_cons | 1 | 489.67 | 624.73 | 738.37 | 738.37 | 396.8 | 589,818 | 253.5 | 261.4 | 34.2 | 1,213 | 0.0 | 3,490 | 7,967 | -4.9% | +1.5% | -31.2% | -20.6% |
| all_candidate | 1 | 498.66 | 670.65 | 757.46 | 757.46 | 1,020 | 513,500 | 253.5 | 238.7 | 34.2 | 1,229 | 0.0 | 5,233 | 10,374 | -3.2% | +3.3% | +76.8% | -30.9% |
| cell128 | 1 | 413.49 | 546.92 | 598.43 | 598.43 | 512.4 | 425,594 | 253.5 | 164.8 | 34.2 | 1,137 | 0.0 | 3,495 | 7,629 | -19.7% | -14.3% | -11.2% | -42.7% |
| cell32 | 2 | 564.46 | 760.71 | 806.73 | 806.73 | 2,442 | 841,977 | 253.5 | 338.3 | 34.2 | 1,319 | 0.0 | 3,483 | 8,295 | +9.6% | +17.0% | +323.1% | +13.4% |
| cell64 | 1 | 592.36 | 779.87 | 909.99 | 909.99 | 1,169 | 608,768 | 253.5 | 222.7 | 34.2 | 1,189 | 0.0 | 3,242 | 8,217 | +15.0% | +22.8% | +102.6% | -18.0% |
| custom_data | 1 | 463.49 | 582.78 | 614.58 | 614.58 | 577.1 | 742,635 | 253.5 | 274.9 | 34.2 | 1,252 | 0.0 | 5,104 | 12,270 | -10.0% | -3.9% | +0.0% | +0.0% |
| imp4 | 1 | 421.60 | 560.51 | 590.57 | 590.57 | 577.1 | 742,635 | 191.5 | 261.6 | 34.2 | 1,200 | 0.0 | 3,328 | 10,022 | -18.1% | -12.6% | +0.0% | +0.0% |
| lod_dither | 1 | 483.76 | 607.16 | 640.20 | 640.20 | 565.7 | 725,947 | 253.5 | 266.6 | 34.2 | 1,219 | 0.0 | 3,730 | 8,796 | -6.1% | +0.3% | -2.0% | -2.2% |
| lod_off | 1 | 437.87 | 508.13 | 520.55 | 520.55 | 450.9 | 618,062 | 253.5 | 261.6 | 34.2 | 1,173 | 0.0 | 3,292 | 7,260 | -15.0% | -9.3% | -21.9% | -16.8% |
| tint_ground | 1 | 528.02 | 689.17 | 925.55 | 925.55 | 577.1 | 742,635 | 253.5 | 268.8 | 34.2 | 1,236 | 0.0 | 3,402 | 8,109 | +2.5% | +9.4% | +0.0% | +0.0% |
| upload_perinst | 1 | 657.46 | 864.53 | 1,008 | 1,008 | 577.1 | 742,635 | 253.5 | 261.6 | 34.2 | 1,226 | 0.0 | 3,535 | 8,191 | +27.7% | +36.2% | +0.0% | +0.0% |
| wind_v2 | 1 | 460.23 | 635.82 | 641.77 | 641.77 | 577.1 | 742,635 | 253.5 | 261.6 | 34.2 | 1,205 | 0.0 | 3,574 | 8,563 | -10.6% | -4.6% | +0.0% | +0.0% |

Verdicts (reference = cur_default; band = the noise band above; exact counters use a 0.5 % floor):

| flag run | draws | p50 | p95 | prims | memory (tex/buf/RSS) | stills vs cur_default (% px > 8/255: ground/canopy/aerial) | verdict |
|---|---|---|---|---|---|---|---|
| aabb_cons | -31.2% | +1.5% | -6.4% | -20.6% | +0.0% / +0.0% / -0.0% | 0.01/0.02/0.00 | ENABLE BY DEFAULT (stills match) |
| all_candidate | +76.8% | +3.3% | +0.5% | -30.9% | +0.0% / +0.0% / +1.3% | 31.36/54.02/0.93 | KEEP OFF (regresses draws) |
| cell128 | -11.2% | -14.3% | -18.1% | -42.7% | +0.0% / +0.0% / -6.3% | 6.18/23.23/0.01 | PERF-ELIGIBLE, visual sign-off needed (stills differ) |
| cell32 | +323.1% | +17.0% | +14.0% | +13.4% | +0.0% / +0.0% / +8.7% | 1.86/4.52/0.01 | KEEP OFF (regresses draws,prims) |
| cell64 | +102.6% | +22.8% | +16.8% | -18.0% | +0.0% / +0.0% / -2.0% | 4.18/8.68/0.01 | KEEP OFF (regresses draws) |
| custom_data | +0.0% | -3.9% | -12.7% | +0.0% | +0.0% / +0.0% / +3.1% | 11.73/8.17/1.06 | KEEP OFF (within noise) |
| imp4 | +0.0% | -12.6% | -16.0% | +0.0% | -24.5% / +0.0% / -1.1% | 0.81/0.88/18.64 | KEEP OFF (within noise) |
| lod_dither | -2.0% | +0.3% | -9.0% | -2.2% | +0.0% / +0.0% / +0.4% | 44.66/7.10/0.01 | PERF-ELIGIBLE, visual sign-off needed (stills differ) |
| lod_off | -21.9% | -9.3% | -23.9% | -16.8% | +0.0% / +0.0% / -3.3% | 8.17/10.52/0.01 | PERF-ELIGIBLE, visual sign-off needed (stills differ) |
| tint_ground | +0.0% | +9.4% | +3.3% | +0.0% | +0.0% / +0.0% / +1.9% | 0.07/0.00/0.00 | KEEP OFF (within noise) |
| upload_perinst | +0.0% | +36.2% | +29.5% | +0.0% | +0.0% / +0.0% / +1.0% | 0.00/0.00/0.00 | KEEP OFF (within noise) |
| wind_v2 | +0.0% | -4.6% | -4.7% | +0.0% | +0.0% / +0.0% / -0.7% | 22.32/44.51/0.00 | KEEP OFF (within noise) |

Still views (exact counters, no noise; fixed frame sequence, so shader TIME is identical across configs):

| config | ground draws | ground prims | canopy draws | canopy prims | aerial draws | aerial prims | draws vs cur (g/c/a) | prims vs cur (g/c/a) | px differing vs cur (g/c/a) |
|---|---:|---:|---:|---:|---:|---:|---|---|---|
| aabb_cons | 293 | 551,967 | 289 | 617,343 | 238 | 324,455 | -42.5% / -40.2% / -9.2% | -25.9% / -21.1% / -5.5% | 0.01%/0.02%/0.00% |
| all_candidate | 566 | 530,061 | 544 | 548,819 | 1,267 | 313,351 | +11.0% / +12.6% / +383.6% | -28.8% / -29.8% / -8.7% | 31.36%/54.02%/0.93% |
| base | 510 | 744,422 | 483 | 781,973 | 262 | 343,298 | +0.0% / +0.0% / +0.0% | +0.0% / +0.0% / +0.0% | 0.00%/0.00%/0.00% |
| cell128 | 302 | 391,597 | 300 | 445,758 | 557 | 335,051 | -40.8% / -37.9% / +112.6% | -47.4% / -43.0% / -2.4% | 6.18%/23.23%/0.01% |
| cell32 | 1,547 | 860,818 | 1,485 | 907,606 | 2,991 | 332,764 | +203.3% / +207.5% / +1041.6% | +15.6% / +16.1% / -3.1% | 1.86%/4.52%/0.01% |
| cell64 | 723 | 641,064 | 695 | 666,926 | 1,365 | 340,571 | +41.8% / +43.9% / +421.0% | -13.9% / -14.7% / -0.8% | 4.18%/8.68%/0.01% |
| cur_default | 510 | 744,422 | 483 | 781,973 | 262 | 343,298 | +0.0% / +0.0% / +0.0% | +0.0% / +0.0% / +0.0% | 0.00%/0.00%/0.00% |
| custom_data | 510 | 744,422 | 483 | 781,973 | 262 | 343,298 | +0.0% / +0.0% / +0.0% | +0.0% / +0.0% / +0.0% | 11.73%/8.17%/1.06% |
| imp4 | 510 | 744,422 | 483 | 781,973 | 262 | 343,298 | +0.0% / +0.0% / +0.0% | +0.0% / +0.0% / +0.0% | 0.81%/0.88%/18.64% |
| lod_dither | 498 | 735,210 | 475 | 777,140 | 248 | 337,815 | -2.4% / -1.7% / -5.3% | -1.2% / -0.6% / -1.6% | 44.66%/7.10%/0.01% |
| lod_off | 329 | 592,808 | 370 | 664,620 | 246 | 337,551 | -35.5% / -23.4% / -6.1% | -20.4% / -15.0% / -1.7% | 8.17%/10.52%/0.01% |
| tint_ground | 510 | 744,422 | 483 | 781,973 | 262 | 343,298 | +0.0% / +0.0% / +0.0% | +0.0% / +0.0% / +0.0% | 0.07%/0.00%/0.00% |
| upload_perinst | 510 | 744,422 | 483 | 781,973 | 262 | 343,298 | +0.0% / +0.0% / +0.0% | +0.0% / +0.0% / +0.0% | 0.00%/0.00%/0.00% |
| wind_v2 | 510 | 744,422 | 483 | 781,973 | 262 | 343,298 | +0.0% / +0.0% / +0.0% | +0.0% / +0.0% / +0.0% | 22.32%/44.51%/0.00% |


#### Matrix, route le_aerial: desktop software GL (llvmpipe), not a mobile number; GPU time is unavailable in gl_compatibility

Noise band (largest (max-min)/mean over the repeats of base_main and cur_default; a delta inside it is noise):

| metric | p50 | p95 | p99 | max | mean | draws | prims | flush | rss |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| band | 19.5% | 49.1% | 59.5% | 59.5% | 25.3% | 0.0% | 0.0% | 18.7% | 2.7% |

- `base` repeats (3): p50 314.05, 346.85, 330.61 ms; p95 382.21, 428.86, 468.31 ms; draws 293.1, 293.1, 293.1
- `cur_default` repeats (3): p50 324.52, 267.59, 284.21 ms; p95 526.42, 326.21, 369.54 ms; draws 293.1, 293.1, 293.1
- spread of p50 between the repeats of each flag run: cell32 10.4%

| config | runs | p50 ms | p95 ms | p99 ms | max ms | draws mean | prims mean | tex MB | static MB | buf MB | RSS MB | spikes | cold flush ms | cold load ms | d p50 vs base | d p50 vs cur | d draws vs cur | d prims vs cur |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| base | 3 | 330.50 | 426.46 | 491.79 | 491.79 | 293.1 | 389,553 | 253.5 | 260.6 | 34.2 | 1,198 | 0.0 | 3,638 | 8,801 | +0.0% | +13.1% | +0.0% | +0.0% |
| cur_default | 3 | 292.11 | 407.39 | 492.10 | 492.10 | 293.1 | 389,553 | 253.5 | 261.6 | 34.2 | 1,213 | 0.0 | 3,348 | 8,963 | -11.6% | +0.0% | +0.0% | +0.0% |
| aabb_cons | 1 | 290.58 | 343.07 | 362.02 | 362.02 | 264.9 | 363,895 | 253.5 | 261.4 | 34.2 | 1,213 | 0.0 | 3,490 | 7,967 | -12.1% | -0.5% | -9.6% | -6.6% |
| all_candidate | 1 | 312.74 | 423.18 | 442.81 | 442.81 | 1,260 | 345,625 | 253.5 | 238.7 | 34.2 | 1,229 | 0.0 | 5,233 | 10,374 | -5.4% | +7.1% | +329.7% | -11.3% |
| cell128 | 1 | 292.36 | 361.37 | 402.14 | 402.14 | 578.7 | 381,558 | 253.5 | 164.8 | 34.2 | 1,137 | 0.0 | 3,495 | 7,629 | -11.5% | +0.1% | +97.4% | -2.1% |
| cell32 | 2 | 297.47 | 339.84 | 389.49 | 389.49 | 2,932 | 380,161 | 253.5 | 338.3 | 34.2 | 1,319 | 0.0 | 3,483 | 8,295 | -10.0% | +1.8% | +900.2% | -2.4% |
| cell64 | 1 | 285.95 | 351.08 | 366.08 | 366.08 | 1,367 | 381,983 | 253.5 | 222.7 | 34.2 | 1,189 | 0.0 | 3,242 | 8,217 | -13.5% | -2.1% | +366.4% | -1.9% |
| custom_data | 1 | 304.64 | 387.71 | 426.59 | 426.59 | 293.1 | 389,553 | 253.5 | 274.9 | 34.2 | 1,252 | 0.0 | 5,104 | 12,270 | -7.8% | +4.3% | +0.0% | +0.0% |
| imp4 | 1 | 371.62 | 437.60 | 471.23 | 471.23 | 293.1 | 389,553 | 191.5 | 261.6 | 34.2 | 1,200 | 0.0 | 3,328 | 10,022 | +12.4% | +27.2% | +0.0% | +0.0% |
| lod_dither | 1 | 489.09 | 634.08 | 685.80 | 685.80 | 281.9 | 377,230 | 253.5 | 266.6 | 34.2 | 1,219 | 0.0 | 3,730 | 8,796 | +48.0% | +67.4% | -3.8% | -3.2% |
| lod_off | 1 | 315.41 | 390.83 | 412.27 | 412.27 | 279.5 | 375,648 | 253.5 | 261.6 | 34.2 | 1,173 | 0.0 | 3,292 | 7,260 | -4.6% | +8.0% | -4.6% | -3.6% |
| tint_ground | 1 | 418.91 | 519.94 | 607.24 | 607.24 | 293.1 | 389,553 | 253.5 | 268.8 | 34.2 | 1,236 | 0.0 | 3,402 | 8,109 | +26.7% | +43.4% | +0.0% | +0.0% |
| upload_perinst | 1 | 428.34 | 565.36 | 626.21 | 626.21 | 293.1 | 389,553 | 253.5 | 261.6 | 34.2 | 1,226 | 0.0 | 3,535 | 8,191 | +29.6% | +46.6% | +0.0% | +0.0% |
| wind_v2 | 1 | 380.26 | 481.23 | 528.51 | 528.51 | 293.1 | 389,553 | 253.5 | 261.6 | 34.2 | 1,205 | 0.0 | 3,574 | 8,563 | +15.1% | +30.2% | +0.0% | +0.0% |

Verdicts (reference = cur_default; band = the noise band above; exact counters use a 0.5 % floor):

| flag run | draws | p50 | p95 | prims | memory (tex/buf/RSS) | stills vs cur_default (% px > 8/255: ground/canopy/aerial) | verdict |
|---|---|---|---|---|---|---|---|
| aabb_cons | -9.6% | -0.5% | -15.8% | -6.6% | +0.0% / +0.0% / -0.0% | 0.01/0.02/0.00 | ENABLE BY DEFAULT (stills match) |
| all_candidate | +329.7% | +7.1% | +3.9% | -11.3% | +0.0% / +0.0% / +1.3% | 31.36/54.02/0.93 | KEEP OFF (regresses draws) |
| cell128 | +97.4% | +0.1% | -11.3% | -2.1% | +0.0% / +0.0% / -6.3% | 6.18/23.23/0.01 | KEEP OFF (regresses draws) |
| cell32 | +900.2% | +1.8% | -16.6% | -2.4% | +0.0% / +0.0% / +8.7% | 1.86/4.52/0.01 | KEEP OFF (regresses draws) |
| cell64 | +366.4% | -2.1% | -13.8% | -1.9% | +0.0% / +0.0% / -2.0% | 4.18/8.68/0.01 | KEEP OFF (regresses draws) |
| custom_data | +0.0% | +4.3% | -4.8% | +0.0% | +0.0% / +0.0% / +3.1% | 11.73/8.17/1.06 | KEEP OFF (within noise) |
| imp4 | +0.0% | +27.2% | +7.4% | +0.0% | -24.5% / +0.0% / -1.1% | 0.81/0.88/18.64 | KEEP OFF (within noise) |
| lod_dither | -3.8% | +67.4% | +55.6% | -3.2% | +0.0% / +0.0% / +0.4% | 44.66/7.10/0.01 | KEEP OFF (regresses p95) |
| lod_off | -4.6% | +8.0% | -4.1% | -3.6% | +0.0% / +0.0% / -3.3% | 8.17/10.52/0.01 | PERF-ELIGIBLE, visual sign-off needed (stills differ) |
| tint_ground | +0.0% | +43.4% | +27.6% | +0.0% | +0.0% / +0.0% / +1.9% | 0.07/0.00/0.00 | KEEP OFF (within noise) |
| upload_perinst | +0.0% | +46.6% | +38.8% | +0.0% | +0.0% / +0.0% / +1.0% | 0.00/0.00/0.00 | KEEP OFF (within noise) |
| wind_v2 | +0.0% | +30.2% | +18.1% | +0.0% | +0.0% / +0.0% / -0.7% | 22.32/44.51/0.00 | KEEP OFF (within noise) |

Still views (exact counters, no noise; fixed frame sequence, so shader TIME is identical across configs):

| config | ground draws | ground prims | canopy draws | canopy prims | aerial draws | aerial prims | draws vs cur (g/c/a) | prims vs cur (g/c/a) | px differing vs cur (g/c/a) |
|---|---:|---:|---:|---:|---:|---:|---|---|---|
| aabb_cons | 293 | 551,967 | 289 | 617,343 | 238 | 324,455 | -42.5% / -40.2% / -9.2% | -25.9% / -21.1% / -5.5% | 0.01%/0.02%/0.00% |
| all_candidate | 566 | 530,061 | 544 | 548,819 | 1,267 | 313,351 | +11.0% / +12.6% / +383.6% | -28.8% / -29.8% / -8.7% | 31.36%/54.02%/0.93% |
| base | 510 | 744,422 | 483 | 781,973 | 262 | 343,298 | +0.0% / +0.0% / +0.0% | +0.0% / +0.0% / +0.0% | 0.00%/0.00%/0.00% |
| cell128 | 302 | 391,597 | 300 | 445,758 | 557 | 335,051 | -40.8% / -37.9% / +112.6% | -47.4% / -43.0% / -2.4% | 6.18%/23.23%/0.01% |
| cell32 | 1,547 | 860,818 | 1,485 | 907,606 | 2,991 | 332,764 | +203.3% / +207.5% / +1041.6% | +15.6% / +16.1% / -3.1% | 1.86%/4.52%/0.01% |
| cell64 | 723 | 641,064 | 695 | 666,926 | 1,365 | 340,571 | +41.8% / +43.9% / +421.0% | -13.9% / -14.7% / -0.8% | 4.18%/8.68%/0.01% |
| cur_default | 510 | 744,422 | 483 | 781,973 | 262 | 343,298 | +0.0% / +0.0% / +0.0% | +0.0% / +0.0% / +0.0% | 0.00%/0.00%/0.00% |
| custom_data | 510 | 744,422 | 483 | 781,973 | 262 | 343,298 | +0.0% / +0.0% / +0.0% | +0.0% / +0.0% / +0.0% | 11.73%/8.17%/1.06% |
| imp4 | 510 | 744,422 | 483 | 781,973 | 262 | 343,298 | +0.0% / +0.0% / +0.0% | +0.0% / +0.0% / +0.0% | 0.81%/0.88%/18.64% |
| lod_dither | 498 | 735,210 | 475 | 777,140 | 248 | 337,815 | -2.4% / -1.7% / -5.3% | -1.2% / -0.6% / -1.6% | 44.66%/7.10%/0.01% |
| lod_off | 329 | 592,808 | 370 | 664,620 | 246 | 337,551 | -35.5% / -23.4% / -6.1% | -20.4% / -15.0% / -1.7% | 8.17%/10.52%/0.01% |
| tint_ground | 510 | 744,422 | 483 | 781,973 | 262 | 343,298 | +0.0% / +0.0% / +0.0% | +0.0% / +0.0% / +0.0% | 0.07%/0.00%/0.00% |
| upload_perinst | 510 | 744,422 | 483 | 781,973 | 262 | 343,298 | +0.0% / +0.0% / +0.0% | +0.0% / +0.0% / +0.0% | 0.00%/0.00%/0.00% |
| wind_v2 | 510 | 744,422 | 483 | 781,973 | 262 | 343,298 | +0.0% / +0.0% / +0.0% | +0.0% / +0.0% / +0.0% | 22.32%/44.51%/0.00% |


## 8. Verdicts (rule: ENABLE BY DEFAULT only if draws or CPU frame time improve beyond the noise band without a visual regression; otherwise KEEP OFF; EXPERIMENTAL = keep behind the flag, a quality or memory feature or a fallback that needs sign-off)

All performance statements: exact counters, plus llvmpipe frame times that are inside the noise band unless stated; desktop software GL, not a mobile number.

| flag | evidence (exact counters; stills = fixed ground/canopy/aerial views, identical shader TIME) | visual check (stills vs cur_default) | verdict |
|---|---|---|---|
| `aabb=conservative` | walk draws -31.2 %, primitives -20.6 %; stills draws -42.5 / -40.2 / -9.2 %, primitives -25.9 / -21.1 / -5.5 %; aerial draws -9.6 %; memory unchanged; cold build +4 % (inside band) | 0.01 / 0.02 / 0.00 % of pixels differ | **ENABLE** (matches the lead's flip; draws and primitives beyond the 0.5 % exact floor, p50 inside the noise band) |
| `cell_m=32` | walk draws +323 %, stills +203 / +207 / +1,042 %, primitives +13 % (walk); static memory +77 MB; 2 runs, p50 +17 % (noise) | 1.9 / 4.5 / 0.0 % | **KEEP OFF** (cell_m stays 0) |
| `cell_m=64` | walk draws +103 %, stills +42 / +44 / +421 %, primitives -18 %; static memory -39 MB | 4.2 / 8.7 / 0.0 % | **KEEP OFF** |
| `cell_m=128` | walk draws -11 %, primitives -43 % (stills ground/canopy: draws -41 / -38 %, primitives -47 / -43 %) but aerial draws +97 % (stills +113 %); the canopy still shows different LODs and foliage (side-by-side reviewed) | 6.2 / 23.2 / 0.0 % | **KEEP OFF** (the saving is a visual change: a large cell is range-tested at its centre, so near trees fall into the wrong tier; the per-tier grid is better; cell_m stays 0) |
| `lod_fade=off` | walk draws -21.9 %, primitives -16.8 %; stills draws -35.5 / -23.4 / -6.1 %, primitives -20.4 / -15.0 / -1.7 %; no spikes | 8.2 / 10.5 / 0.0 %: mid-distance foliage is thinner at the hard cut (ground still reviewed) | **EXPERIMENTAL**: the low-cost fallback the contract asks for (a device-tier switch for the weakest phones), not a default |
| `lod_fade=dither` | walk draws -2.0 %, primitives -2.2 %; stills draws -2.4 / -1.7 / -5.3 %; aerial p50 +67 % is a single-run outlier (draws/primitives lower) | 44.7 / 7.1 / 0.0 %: the frozen cross-fade band is visible in the ground still | **EXPERIMENTAL**: no meaningful performance gain; its value is removing the unsupported native fade. Needs an in-motion visual check (stills cannot judge a transition) |
| `custom_data=1` | draws/primitives identical; static memory +13.3 MB (+5 %); cold flush 5.1 s vs 3.3 s (+52 %, beyond the 19 % band: the bake CPU cost); p50 -4 % (noise) | 11.7 / 8.2 / 1.1 %: baked sun access / AO change the shading (intended) | **EXPERIMENTAL**: perf-neutral per frame, build-time cost +1.8 s on this CPU; art sign-off on the shading decides |
| `wind=v2` | draws/primitives identical; frame time inside the noise (p50 -4.6 % walk, +30 % aerial single run); vertex cost on a real GPU not measurable here | 22.3 / 44.5 / 0.0 % (a different sway phase at the same TIME) | **EXPERIMENTAL**: needs a device measurement and an in-motion review |
| `imp_views=4` | draws/primitives identical; **texture memory -62 MB (253.5 -> 191.5, -24.5 %, exact)**; frame time inside the noise | 0.8 / 0.9 / 18.6 %: the aerial still differs through the 4-view azimuth blend, at thumbnail scale it looks the same (reviewed) | **EXPERIMENTAL, strongest ENABLE candidate**: a large exact memory saving for mobile, held for the technical artist's silhouette/azimuth check |
| `upload=per_instance` | everything identical; cold flush 3.5 s vs 3.3 s (+5.6 %, inside the 19 % band); p50 +36 % is noise | 0.0 / 0.0 / 0.0 % | **KEEP OFF** (bulk `mm.buffer` stays: no advantage shown; per_instance remains a benchmark-only path) |
| `tint=ground` | draws/primitives identical; cold flush +1.6 % (noise); static memory +7 MB | 0.07 / 0.00 / 0.00 %: almost no visible change at these three views | **EXPERIMENTAL**: free, but nothing to see yet; art tuning needed before it is worth enabling |
| all six (`cell_m=64, aabb=conservative, lod_fade=dither, custom_data=1, wind=v2, tint=ground`) | walk draws +77 %, stills +11 / +13 / +384 % (all from `cell_m=64`), primitives -31 %; static -23 MB; cold flush +56 % | 31.4 / 54.0 / 0.9 % | **KEEP OFF as specified**; drop `cell_m` and re-run the combination |

Decisions recorded from the lead (2026-12-17): **`aabb=conservative` is now the default** (basis: the deterministic draw and triangle counts above plus the same-camera pixel check:
0.01-0.02 % of pixels differ). **Uniform `cell_m` is worse than the per-tier grid, so `cell_m` stays 0** (32 and 64 multiply draw calls, 128 trades draws for wrong LOD tiers
and more draws from the air).

## 9. Findings and open items

1. Draw calls are the lever on this content, not frame time on llvmpipe: the ground view issues about 510-577 draws for 740 k primitives; the foliage is 89 % of the draws and 66 % of the primitives.
2. Native `VISIBILITY_RANGE_FADE_SELF` costs draws without fading in Compatibility: `lod_fade=off` removes 23-36 % of the draws at eye level and 6 % from the air, which indicates both tiers are submitted across the margin. `dither` keeps a (narrower) overlap, hence only -2 %.
3. The per-tier cell grid is right; large cells fail on LOD correctness, small cells on draw count. A better lever than a uniform size is the cell edge per tier (not benchmarked).
4. Memory: `imp_views=4` saves 62 MB of texture memory (exact); foliage textures total about 200 MB of the 253 MB peak: the first thing to look at against a mobile budget.
5. Streaming: the walk and aerial passes recorded 0 spikes (frame > 3x rolling median) after a flush; natural streaming (one job per frame, ~3,200 jobs) was not measured to completion. Worst single build 128 ms on this machine.
6. Not measured, and not claimed: any Android, Galaxy S24 or Tab S9 FE number; GPU time; thermal behaviour; the dithering and wind animation in motion (stills only).
7. Shaders compile lazily in Compatibility; first-use stalls fall into the warm-up frames (8) and the flush frame, not into the measured route frames in these runs.
8. `foliage_bench.gd` records `renderer` from the project setting (`mobile`), not the command-line override; the real renderer is `gl_compatibility` (adapter llvmpipe, OpenGL 4.5 Compatibility, per the engine banner). Cosmetic; fix with `RenderingServer.get_current_rendering_method()`.

## 10. Reproduce

```
nohup tools/reborn/foliage_bench_matrix.sh > /dev/null 2>&1 &            # PHASE=all (main + extras + stills); PHASE=main|extras|stills, TAGS="cell64 lod_off", SKIP_DONE=1
python3 -I tools/reborn/foliage_bench_report.py --matrix production/qa/evidence/reborn --route le_walk
python3 -I tools/reborn/foliage_bench_report.py production/qa/evidence/reborn/fol4_base_r1 production/qa/evidence/reborn/fol4_cur_default_r1 --route le_walk --delta
```
Files: `native-godot/tests/reborn/foliage_bench.gd`, `tools/reborn/foliage_bench_report.py`, `tools/reborn/foliage_bench_matrix.sh`, this report, evidence `production/qa/evidence/reborn/fol4_*`
(`fol4_matrix.log` has one line per run with start/end epoch, exit code and load averages; `fol4_s_*` = pixel-comparable stills runs; `fol4_idle`, `fol4_canopy_*`).

Evidence committed: every run's `summary.json` and `frames.csv` and the three pixel-comparison stills that carry the
`aabb=conservative` decision (`fol4_s_base`, `fol4_s_cur_default`, `fol4_s_aabb_cons`). The run logs (`*.log`, including `fol4_matrix.log`) are git-ignored and not committed. The other 11 still sets (about 54 PNG, 84 MB) were
not committed; re-running `tools/reborn/foliage_bench_matrix.sh` regenerates them, and the pixel columns above can only be reproduced from a re-run.

