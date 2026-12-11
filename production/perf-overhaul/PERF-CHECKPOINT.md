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
  `file:///android_asset/www/index.html`. No JavaScript bridge, no thermal or refresh-rate code.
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
| 0 | Checkpoint, audit, instrumentation, benchmark route, A/B isolation | audit done; instrumentation in progress |
| 1 | Performance manager: 30/40/60 modes, vsync-aligned pacing, thermal bridge, adaptive ladder with hysteresis, pause and background throttling, gameplay timing independent of frame rate | next |
| 2 | Vegetation, shadows, draw order, grass, culling, streaming spikes | |
| 3 | Terrain anti-tiling | |
| 4 | Lava | |
| 5 | Coast and shore waves | |
| 6 | Waterfalls and splash | |
| 7 | Texture compression | |
| 8 | Village import pipeline (preparation only) | |
| 9 | NPC and mission performance infrastructure (no features) | |
| 10 | Validation, documentation, APK | |

## Modified files

(Filled in as phases land.)

## Benchmark results

(Filled in as phases land; SwiftShader numbers are relative only.)

## Exact next step

Phase 0 instrumentation: extend the PERF overlay (shadow pass counted, CPU time per frame, GPU time where the timer
query exists, renderer string, stalls) and write the in-game benchmark route with isolation switches; then Phase 1.
