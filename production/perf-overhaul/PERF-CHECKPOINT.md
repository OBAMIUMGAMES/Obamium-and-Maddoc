# Mobile performance and environment overhaul: checkpoint

This is the resumable progress record for the overhaul the owner asked for after build 0.29.1. If a session stops,
start here: what is done, what is next, which files changed, and what was measured.

- **Owner's brief:** "BIONICLE ITALIA: BRAWLERS: major mobile performance and environment rendering overhaul".
- **Before-evidence:** the owner's five S24 screenshots, in `production/qa/evidence/perf-overhaul/phone-before/`.
- **Checkpoint commit before any change:** `6eab296` (build 0.29.1). Local tag `checkpoint/pre-perf-overhaul-0.29.1`.
- **Final report:** `design/mata-nui/MATA_NUI_PERFORMANCE_OVERHAUL.md` (written as the phases land).

## What can and cannot be measured here

- **No Android hardware is attached to this environment.** No frame rate, GPU time, temperature or battery figure
  in these documents was measured on a phone unless it is marked as the owner's.
- **Software rendering only.** Headless Chromium draws with SwiftShader, a CPU rasterizer. Its timings only compare
  two builds on identical frames. Fragment-heavy work (overdraw, shadow filtering, texture reads) does show up in
  SwiftShader time, so it is a useful relative signal for GPU-side changes, but not an absolute one.
- **What this environment exposes:** WebGL 2 with `WEBGL_compressed_texture_astc`, `_etc`, `_etc1`, `_s3tc`, BPTC,
  RGTC, anisotropic filtering, `WEBGL_multi_draw`; maximum texture 8192, maximum array layers 2048. There is no
  `EXT_disjoint_timer_query_webgl2`, so no GPU timings.
- **For the phone:** the overhaul ships its own in-game measuring tools (an extended PERF overlay and a benchmark
  route with isolation switches), so the owner can measure on the S24 and send back screenshots of the results.

## The owner's measurements (S24, build 0.29.1, 1170x540 drawing buffer)

| Place | FPS | Frame | Worst | Triangles | Draw calls | Q |
|---|---|---|---|---|---|---|
| Lake of Fire | 60 | 16.7 ms | | 456k | 199 | |
| Ta-Wahi Beach | 60 | 16.7 ms | | 432k | 202 | |
| Ga-Wahi Beach | 60 | 16.7 ms | | 260k | 155 | |
| Naho Falls, waterfall | 60 | 16.7 ms | 33 ms | 489k | 243 | |
| Naho Falls, meadow | 34 | 29.4 ms | 100 ms | 463k | 242 | 55% |

The phone heats up. (Triangles and calls are the overlay's, which excludes the shadow pass; see audit defect 8.)

## Phase 0: architecture and bottleneck audit (done)

Five read-only audits, one per subsystem, are in `production/perf-overhaul/audit/`:

| Report | Subsystem |
|---|---|
| `01-terrain.md` | terrain tiles, terrain shader, anti-tiling, ground textures; the Ta-Wahi diamond diagnosis |
| `02-frame-loop.md` | rAF loop, timing, pause/background, PERF overlay, adaptive quality, renderer, Android host |
| `03-water-coast-falls-lava.md` | sea, coast, rivers, waterfalls, lava, spray; the staircase-coast diagnosis |
| `04-props-vegetation-shadows.md` | props, vegetation, ground cover, structures, shadow map, streaming |
| `05-assets-textures-cpu.md` | texture memory, compression, asset pipeline, CPU work outside rendering |

### Engine (verified, not assumed)

- three.js **0.170.0** on **WebGL 2**, bundled by esbuild into one classic script; no engine change.
- Android host: one `MainActivity` with a fullscreen `WebView` (minSdk 24, targetSdk 33), loading
  `file:///android_asset/www/index.html`. At the audit (0.29.1) it had no JavaScript bridge and no thermal or
  refresh-rate code; phase 1 adds `window.BibHost` (see below).
- Renderer: `antialias: true` (4x MSAA), pixel ratio `min(dpr, 1.5)`, PCF-soft shadows (16 taps), ACES tone mapping.
- Loop: `requestAnimationFrame`, one variable step and one render per display refresh, no cap, dt clamped to 50 ms.

### Bottlenecks, classified

| # | Bottleneck | Class | Evidence (audit) | Where it hurts |
|---|---|---|---|---|
| 1 | No frame-rate policy: renders every vsync, no thermal or battery awareness | **Thermal** | 02 §7.1, 05 §7.2 | Everywhere: the phone heats even where it holds 60 |
| 2 | Pause, world map and game over still render the full scene, shadow pass included, at display rate; screen kept on | **Thermal** | 02 §7.2 | Menus |
| 3 | Foliage (shrub crowns, flax, bamboo) pays 16-tap PCF-soft shadows plus about 4 more reads per pixel, double-sided, alpha-cut, several layers deep | **GPU fill** | 04 B1, B3 | Naho meadow, Le-Wahi |
| 4 | Shadow map redrawn every frame; empty instanced meshes still visit the shadow pass; every depth fragment discards; leaf cards cast solid quads (a three.js override) | **GPU + CPU**, thermal | 02 §7.3, 04 B2 | Everywhere on the island |
| 5 | Draw order defeats hidden-surface removal: terrain is fully shaded first, under props, grass and lava; every prop shader carries a discard | **GPU fill** | 04 B3, 03 §9.1, 01 §8.3 | Meadow, Lake of Fire |
| 6 | Grass: three alpha-cut cards per tuft; every tuft of a patch submitted, gone ones collapsed after full vertex work | **GPU** (vertex + fill) | 04 B4 | Meadow |
| 7 | Adaptive quality aims at 30 FPS (does nothing between 18.5 and 33.3 ms), is fed while paused and with unclamped hitches, and scales only grass reach and terrain detail distance | **Control** | 02 §7.4, 04 B5 | Meadow (Q stuck at 55%, no relief) |
| 8 | Main-thread spikes: every streaming system builds at least one unit a frame whatever the budget; budgets sum to 8.7 ms; refills upload full capacity; per-frame allocations | **CPU** | 02 §7.9, 04 B6, 05 §7.3-7.7 | The 33-100 ms worst frames |
| 9 | About 230 MB of uncompressed RGBA8 textures, read with 4-8x anisotropy; ImageBitmaps and a 45 MB CPU copy kept | **Memory bandwidth**, thermal | 05 §7.1, §7.5 | Everywhere, worst on the terrain |
| 10 | An intensity-0 PointLight evaluated in every lit fragment on the island | **GPU** | 02 §7.5 | Everywhere |
| 11 | Heavy terrain fragment shader (about 24 hashes, 2 sin/cos pairs, up to 22-45 reads) over the largest screen area | **GPU** | 01 §8.1 | Everywhere |
| 12 | Gameplay coupled to frame rate (jump apex, ragdoll damping, hit-stop, VS shake, lock-on scan) | **Correctness** for a 30/40 FPS mode | 02 §7.10 | Any capped mode |
| 13 | PERF overlay and budget tool exclude the shadow pass; "60 FPS" says nothing about headroom | **Measurement** | 02 §7.8 | Every reading |
| 14 | Background: AudioContext never suspended, JS timers keep running, resume not told to the page, Q floored on return | **Thermal/battery** | 02 §7.11 | Background |

### Visual defects, diagnosed

| Defect | Root cause (audit) |
|---|---|
| Ta-Wahi diamonds and chevrons | The 1 m `ash` scan with the highest broad contrast of all 42 grounds (re-baked for hex tiling in `5498de7`), shipped with the 5-reading `'patch'` anti-tiling; neighbouring bands turn the lattice by about 26° (01 §7) |
| Staircase coast (Ga-Wahi) | The generator pins y = 0 to a binary 3 m land mask, so the zero contour is a marching-squares outline; the sea's alpha and foam come from a clamped R8 depth texture on the same lattice and trace it (03 §7a) |
| Static shore | The sea's visible edge is fixed geometry at y = 0 plus a static texture; only the foam band breathes (03 §7b) |
| Stretched waterfall and lavafall | No dedicated meshes; world-space UVs at 12:1 to 20:1; 128² noise tiling every 2.25-2.7 m across; flow direction flipping along staircase lips; carried lava levels hanging in mid-air (03 §7c) |

## Plan and status

| Phase | Scope | Status |
|---|---|---|
| 0 | Checkpoint, audit, instrumentation, benchmark route, A/B isolation | done in code; device runs pending (owner) |
| 1 | Performance manager: 30/40/60 modes, vsync-aligned pacing, thermal bridge, adaptive ladder with hysteresis, pause and background throttling, gameplay timing independent of frame rate | done in code (gameplay timing merged: identical at 60 FPS, same jumps, runs and timers at 30/40); device runs pending |
| 2 | Vegetation, shadows, draw order, grass, culling, streaming spikes | in progress: leaf sun per vertex, card cut in the shadow pass, no wind in the shadow pass, empty meshes out of it, draw order (A/B 'order'), grass trim (each patch draws only the tufts its nearest point still shows), the ladder's `lod` rung (finest prop level nearer); streaming spikes (B6) open |
| 3 | Terrain anti-tiling | |
| 4 | Lava | |
| 5 | Coast and shore waves | |
| 6 | Waterfalls and splash | |
| 7 | Texture compression | |
| 8 | Village import pipeline (preparation only) | |
| 9 | NPC and mission performance infrastructure (no features) | |
| 10 | Validation, documentation, APK | |

## Modified files

Phase 0 and 1 (uncommitted until the next commit; then see `git log`):

| File | What |
|---|---|
| `src/js/perf/pacer.js` (new) | `FramePacer`: vsync-aligned pacing (every k-th refresh), refresh estimate (10th percentile, quickselect, no allocation; not below 47 Hz), `paceRate`, `snapRate`, `selectK` |
| `src/js/perf/qualityLadder.js` (new) | `QualityLadder`: 9 rungs in the owner's order, 2 s windows, 12 % late to step down, 12 s clean to step up, hold doubled on a relapse within 10 s (up to 120 s) |
| `src/js/perf/frameStats.js` (new) | `FrameStats` (ring of frames: mean, p50/95/99, worst, stalls, late share, CPU), `boundBy`, `percentile` |
| `src/js/perf/perfManager.js` (new) | modes, display rate request, thermal cap with 60 s release, battery floor, `levels()` |
| `src/js/perf/device.js` (new) | `createDeviceBridge(window)`: the JavaScript side of `BibHost`, safe when absent |
| `src/js/perf/gpuTimer.js` (new) | `EXT_disjoint_timer_query_webgl2` where present; renderer name |
| `src/js/perf/benchmark.js` (new) | the route, the A/B views, the report |
| `android/src/com/obamium/toaku/BibHost.java`, `ThermalWatch.java`, `HostUtil.java` (new); `MainActivity.java` | thermal status/headroom, battery temperature, refresh rates and request, device info, share, keep-screen-on, hardware layer; `pauseTimers`/`resumeTimers`, `__resumeGame`, `onDestroy` |
| `src/js/main.js` | the paced frame loop, ladder levels applied (pixel ratio, shadow redraw every n frames, island quality), frozen menus drawn once, page hidden or app paused: audio suspended, MODE and BENCHMARK buttons, the benchmark host, shadow pass counted apart in `renderer.info` |
| `src/js/perfOverlay.js` | the overlay rewritten: percentiles, stalls, late share, CPU, shadow pass, buffer size, mode/ladder/heat/GPU lines |
| `src/js/world/matanui.js`, `groundCoverData.js` | the island's quality follows the ladder (`setPerf`, `followQuality`) instead of its own frame-time controller |
| `src/js/audio.js` | `sleep(on)`: suspend and resume the audio context |
| `src/js/config.js` | `CONFIG.perf` (modes, thermal, ladder, levels, benchmark route) |
| `src/index.html`, `src/style.css` | MODE and BENCHMARK buttons, two-column pause menu, benchmark banner and results screen |
| `tools/build-web.mjs` | `__BUILD__` (the version in the benchmark report) |
| `tests/unit/perf/*.test.mjs` | pacer, ladder, manager, device bridge, benchmark |
| `src/js/timestep.js` (new) | frame-rate independence: `frames`, `perFrame`, `perFrameLerp`, `rateLerp`, `gravityLag`, `slowClock`/`slowedTime` (hit-stop and slow motion in real 1/60 s ticks), `everyPeriod` |
| `src/js/fighters.js`, `ragdoll.js`, `vsMode.js`, `input.js`, `clipFighter.js`, `toaku.js`, `dreadnought.js`, `tahu.js`, `bohrok.js`, `bohrokElements.js`, `weaponEvent.js`, `weapons.js`, `ultimate/ultimateSystem.js` | per-frame rules restated per 1/60 s of time (exact at a 1/60 step: the 60 Hz trace is byte-identical to before) |
| `tests/unit/fighters/framerate.test.mjs`, `tests/unit/vs/ragdoll-framerate.test.mjs`, `tests/unit/ui/input-framerate.test.mjs`, `tests/unit/combat/framerate-timing.test.mjs` | jumps, slides, run-up, ragdoll, camera turn, hit-stop, KO slow motion, lock-on scan, shake at 30/40/60 |

Phase 2 (so far):

| File | What |
|---|---|
| `src/js/world/props.js` | `LEAF_SUN`: leaves and leaf cards read the sun's map once per vertex (receiveShadow off: no 16-tap soft filter per pixel); the depth material cuts cards by their own alpha (three dropped the map/alphaTest it was given: crowns cast solid quads) and has no wind; a mesh with no instance casting leaves the shadow pass |
| `src/js/world/matanui.js` | `setDrawOrder`: grass and props before the terrain (`CONFIG.matanui.drawOrder`) |
| `src/js/main.js` | screen kept on only while the game plays itself; benchmark A/B `order` |
| `src/js/perf/benchmark.js` | a cheaper A/B view printed with its minus sign (regression test) |
| `src/js/world/groundCoverData.js`, `groundCover.js` | `sortCardsByGone`, `cardsReaching`: a patch's tufts farthest-going first; each frame a patch draws only those still there at its nearest point (`trimPatches`; `stats.drawn`) |
| `src/js/world/propsData.js`, `props.js` | `rule.fineScale` (the `lod` rung): the finest level hands over to the middle one sooner; other edges unchanged, rings not rebuilt; `props.setDetail` |
| `src/js/world/matanui.js` | `setPerf` passes the `lod` rung to the props and the levels to the water (`water.setPerf`, phases 4-6) |
| `tests/unit/world/props.test.mjs`, `ground-cover.test.mjs` | the detail rung moves only the finest edge; the tuft order and the count to draw |

Pictures, same camera and hour, before and after the leaf sun per vertex (`abshots.cjs`, canvas read back): the
meadow differs in 507 of 280,800 pixels, the Le-Wahi forest in 206 (mean brightness 95.51 / 95.49), the Charred
Forest in 8 - the leaves look as they did.

## Benchmark results

No phone here: no device numbers are claimed. The owner's S24 table above is the "before". The "after" needs the new
APK run on the phone: pause menu > BENCHMARK on the island (about 4 minutes), then SHARE; the report also stays in
the page's storage (`bib.bench.last`).

SwiftShader (headless Chromium, software GL) runs the island at about 1 FPS at 780x360, so its numbers only show
that the route, the switches and the report work, and compare builds relatively.

The whole route ran headless at 480x270 (all 15 stops placed, every A/B view, the report stored and shown). Exact
counts from it (main pass; shadow pass apart) - these are not times and hold on any device:

| Stop | Calls | Triangles | Shadow calls / triangles |
|---|---|---|---|
| Fau Swamp | 156-260 | 814k-1069k | 56 / 231k |
| Charred Forest | 153-184 | 470k-575k | 26 / 134k |
| Naho Falls pool | 145-225 | 321k-502k | 17 / 54k |
| Le-Koro | 195-242 | 430k-505k | 23 / 48k |
| Naho meadow | 185-205 | 367k-492k | 22-24 / 42k |

Fau Swamp is the heaviest place on the island (the owner did not photograph it), at the 1.05M triangle ceiling.
Per object (`attrib.cjs`, one frame): leaf cards 254k + 143k in the shadow pass, the far prop rings 263k, bark 126k
+ 63k shadow, ferns 108k. At the meadow: terrain 120k, scanned rocks 102k, rings 93k.

Gameplay at 30/40/60 FPS in the built game (`fpscheck.cjs`, the harness stepping at 1/fps): Toaku's jump apex
2.043 m at all three rates; air time the same to a frame; a second's run 5.74 / 5.76 / 5.79 m (Tahu 6.85 / 6.88 /
6.91, Dreadnought 3.41 / 3.43 / 3.45). The combat check (every fighter's moves and ultimate at the beach): no
problems.

## Exact next step

1. Check `phase2/` pictures and counts (meadow, Fau Swamp, Le-Wahi forest: build `dist` against `dist-check5`, all
   of phase 2): the grass trim must not change the picture; the triangle count must drop.
2. Phase 3 (terrain anti-tiling) and phases 5-4-6 (coast, lava, falls; all in `water.js`/`spray.js`) by agents in
   worktrees, merged back here; `water.setPerf(levels)` takes the `falls`, `effects` and `shader` rungs.
3. Phase 2 remainder: streaming spikes (B6).
