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
| 2 | Vegetation, shadows, draw order, grass, culling, streaming spikes | in progress: leaf sun per vertex, card cut in the shadow pass, no wind in the shadow pass, empty meshes out of it, draw order (A/B 'order'), grass trim (each patch draws only the tufts its nearest point still shows; meadow 431k -> 414k triangles, picture unchanged), the ladder's `lod` rung (finest prop level nearer), streaming spikes B6 (ring blocks and grass patches built over several frames, refills upload only what is filled; committed 9f25d4e/ad68ba9). Fau Swamp: the trees' middle-level reach cut to 80 m was measured and not adopted (calls up at Charred Forest, far canopy changed; see Benchmark results). Open: the spike maxima re-measured on a quiet machine |
| 3 | Terrain anti-tiling | done, merged (d67d959): hashed patch lattice, wide seam, one medium read; ground re-baked and its ASTC layers re-packed (3269c22). Notes: `phase3-terrain.md` |
| 4 | Lava | done, merged (1f4e83e): lava drawn before its bed without a discard (12-13% less frame time on SwiftShader at two lava cameras), fall faces, crust creep, blocks edge to edge. Notes: `phase4-6-lava-falls.md` |
| 5 | Coast and shore waves | done, merged (5b82266): smooth shoreline field, swash, foam, wet sand in the sea's own call; sea 8 -> 6 reads near, 4 far. Notes: `phase5-coast.md` |
| 6 | Waterfalls and splash | done, merged (1f4e83e): fall faces, splash (16-32 a foot, one call), mist capped at 32; the splash's re-pick no longer allocates (e8f45df) |
| 7 | Texture compression, shader warm-up | done: ASTC 6x6 in KTX 2.0 for the seven largest pictures (`tools/matanui/10_compress.mjs`, `assets/world/matanui/gpu/`): 15.1 MB on the GPU against 134.7 MB of RGBA8, the island loaded 2.1 s sooner headless (4.1 s against 6.2 s); the game loads only the texture script it uses (`matanui-gpu.js` where the GPU has ASTC, `matanui-tex.js` elsewhere). Same counts at six places, pictures PSNR 34.7-44.5 dB against RGBA8 with nothing visible (`production/qa/evidence/perf-overhaul/phase7/`). Shader warm-up: four prop shadow-depth shaders compiled mid-play (125-191 ms frames headless) now compile behind the loading screen (`warmShadowPass`; `tools/matanui/shadercheck.cjs --strict` failed before, passes after). The ground is re-packed after phase 3's re-bake |
| 8 | Village import pipeline (preparation only) | done, merged (2a6f0ea): `villagecheck`, `villagecost`, the budget in `MATA_NUI_VILLAGE_NPC_BUDGET.md` |
| 9 | NPC and mission performance infrastructure (no features) | done, merged (2a6f0ea): `simScheduler`, `animLod`, `pool` |
| 10 | Validation, documentation, APK | done: before/after, checks, paired timing and fpscheck; three faults fixed; APK 0.30.0 (versionCode 40) |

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

Phase 2, streaming spikes (B6; commit 9f25d4e):

| File | What |
|---|---|
| `src/js/world/props.js` | a ring block is built by a generator, a thing at a time, resumed next frame once `fade.buildMs` is spent (a half-built block left behind is given up); refills upload only the filled instances (`addUpdateRange`) |
| `src/js/world/groundCoverData.js`, `groundCover.js` | `coverPatchSteps`: a grass patch laid `cover.buildRows` lattice rows a frame, resumed; the wanted-patch list pooled |
| `src/js/world/propsData.js` | `fadeEdges` allocates nothing |
| `tests/unit/world/ground-cover.test.mjs` | a patch laid a few rows a frame is the same patch as one laid at once |

Phase 7 (texture compression and shader warm-up):

| File | What |
|---|---|
| `tools/matanui/10_compress.mjs` (new) | the pack: slices the ground sheet as the game does, makes every mip level (colour averaged in linear light), compresses each with astcenc (apt `astcenc` 4.7), writes KTX 2.0 and `gpu.json` (sources' SHA-256, sizes, PSNR, the ground layers' mean colours) |
| `src/js/world/gpuTextures.js` (new) | KTX 2.0 ASTC reader/writer (`ktx-parse`, now a declared dev dependency), mip arithmetic, `gpuTexture` (CompressedTexture / CompressedArrayTexture), `supportsAstc` |
| `src/js/world/data/matanuiTexData.js`, `matanuiGpuData.js` (new); `matanuiData.js`; `tools/build-web.mjs` | the pictures left the island's main data script (38.5 -> 20.6 MB) for two scripts, of which the game loads one: `world/matanui-gpu.js` (ASTC, deflated) or `world/matanui-tex.js` (WebP/JPEG) |
| `src/js/world/loader.js` | `packedTextures` (the same textures and sampling from the pack; bytes let go after upload), `forgetWorldScript` |
| `src/js/world/matanui.js` | takes a ready layer texture and its means; the means are measured once, not three times |
| `src/js/main.js` | `worldTextures`: the pack where `supportsAstc` and `CONFIG.matanui.textures.gpu`, else the originals; the benchmark report names which |
| `tests/unit/world/gpu-textures.test.mjs` (new) | reader/writer round trip, refusals, the committed pack readable with full chains, made from the current pictures (stale-pack check), the ground sheet the game reads |
| `src/js/main.js` `warmShadowPass` | one frame behind the loading screen with every mesh shown and every one with its own depth material casting: the sun's shadow pass compiles each caster kind's depth shader at load, not mid-play |
| `tools/matanui/shadercheck.cjs` (new) | the island's route, 1.5 s walked at each stop: every shader a frame compiled after entry (and those compiled apart, by `compile`/`compileAsync`); `--strict` exits 1 on any |
| `README.md` | the pack's pipeline row (`astcenc` 4.7 from apt) |

| Texture | Size | ASTC 6x6 | RGBA8 | PSNR (level 0) |
|---|---|---|---|---|
| ground (array) | 512 x 512 x 43 | 6.50 MB | 57.33 MB | 38.3 dB mean, 31.7 worst layer |
| foliage | 2048 x 2048 | 2.38 MB | 21.33 MB | 33.5 dB (alpha edges included) |
| rock relief | 4096 x 1536 | 3.56 MB | 32.00 MB | 29.5 dB (data: normal x y, occlusion) |
| rock colour | 2048 x 768 | 0.89 MB | 8.00 MB | 38.7 dB |
| bark colour / relief | 2048 x 512 | 0.60 / 0.60 MB | 5.33 / 5.33 MB | 39.2 / 33.1 dB |
| cover | 1024 x 1024 | 0.60 MB | 5.33 MB | 38.5 dB |
| **all** | | **15.1 MB** | **134.7 MB** | |

ETC2 is not shipped: every GPU that can run the game's WebGL2 on Android and also has ASTC LDR (all OpenGL ES 3.2
GPUs; the S24's Adreno 750 and Xclipse 940) takes the pack, and a GPU without ASTC gets the RGBA8 originals as before -
a third copy of the pictures in ETC2 (twice ASTC 6x6's size) would only serve old ES 3.0 phones. KTX2's Basis Universal
route is not used: three r170's KTX2Loader needs its transcoder fetched and cannot make an array texture from raw ASTC.

Same build, same frames, RGBA8 (`CONFIG.matanui.textures.gpu = false`) against the pack (headless, 780x360):

| Place | Calls / triangles (both) | Pixels differing by more than 8 | PSNR |
|---|---|---|---|
| Ta-Wahi beach | 144 / 288k | 2.06% | 40.6 dB |
| Naho meadow | 209 / 414k | 5.76% | 34.7 dB |
| Le-Wahi forest | 79 / 86k | 4.91% | 36.2 dB |
| Mount Ihu | 163 / 511k | 0.64% | 44.5 dB |
| Lake of Fire | 107 / 216k | 1.34% | 43.4 dB |
| Ga-Wahi beach | 196 / 334k | 1.53% | 37.6 dB |

The differences are per-texel noise in the ground and the alpha edges of grass blades (the sheets' difference panels, x4); no blocks, banding or colour shift. Island load: 4.1 s with the pack, 6.2 s decoding the originals (WebP/JPEG decode and the CPU-side slicing skipped); the JS heap read the same at the beach (347 MB on both).

Shader programs compiled by a frame after entry, the 16-stop route (`shadercheck.cjs`): before, 4 (prop shadow-depth shaders: giant trees' cards and bark at the Charred Forest, bamboo and harakeke paint and leaves at Ga-Wahi; 125-191 ms frames headless); after `warmShadowPass`, 0 (82 programs at entry instead of 78). The space scene's 8 shaders compile apart with `compileAsync` once its picture is decoded: where the GPU compiles in parallel (KHR_parallel_shader_compile) that blocks no frame.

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

Fau Swamp, tried and not adopted: the trees' middle level (about 1,000 triangles a rain tree, 2,300 a giant) is drawn
out to 120 m (`props.detail.tree.near` [8, 90, 120]); most of Fau's level-1 trees stand beyond 80 m (rain_b 40 of 60,
rain_c 23 of 42, rain_a 25 of 41). With the reach cut to 80 m ([8, 60, 80], same build, same frames, 780x360):

| Place | Calls | Triangles | Shadow |
|---|---|---|---|
| Fau Swamp | 245 -> 243 | 906k -> 783k | 223k -> 204k |
| Charred Forest | 164 -> 182 | 485k -> 487k | 144k -> 136k |
| Le-Wahi forest | 79 -> 75 | 86k -> 80k | 25k -> 20k |

Fau loses 14% of its triangles, but Charred Forest gains 18 draw calls for nothing (its trees go to the merged ring's
blocks sooner), and Fau's far canopy changes shape (3.5% of pixels by more than 8, PSNR 37.0 dB, visible in the crowns
over 80 m). Kept at 120 m. Fau stays the island's heaviest place at 0.9M, under the 1.05M ceiling; under load the
ladder's `lod` rung brings the finest level in. Pictures: scratchpad only (not evidence: nothing shipped).

Gameplay at 30/40/60 FPS in the built game (`tools/matanui/fpscheck.cjs`, the harness stepping at 1/fps): Toaku's
jump apex 2.043 m at all three rates; air time the same to a frame; a second's run 5.74 / 5.76 / 5.79 m (Tahu 6.85 /
6.88 / 6.91, Dreadnought 3.41 / 3.43 / 3.45). 0.29.1 on the same check: apex 2.043 / 2.000 / 1.957 m, runs 5.74 /
5.79 / 5.84 (Tahu 6.85 / 6.91 / 6.97, Dreadnought the same). The arena's wave spawns Bohrok at random spots: the
check clears them every tick, or one in the way cuts a run short on either build. The combat check (every fighter's
moves and ultimate at the beach): no problems.

## Exact next step

The overhaul is complete and released as APK 0.30.0 (versionCode 40, signed with the owner's key: installs as an
update over 0.29.1). Phase 10's validation found three faults and fixed them: palm-crown shadows (ee27cf3, a unit
test seen failing first), the PERF overlay timing the gap before a resume (a32fa9a, the smoke check seen failing
first), the splash's grey disc (785bba6, before/after pictures `phase10/18`, `19`). Report: `design/mata-nui/MATA_NUI_PERFORMANCE_OVERHAUL.md`, every section written; evidence in
`production/qa/evidence/perf-overhaul/phase10/` (19 sheets, 2 shots of the APK's build, `checks/`).

Next is the owner's: the S24 runs in report section 9 (BENCHMARK three times in BALANCED, then once at 60 and once
at 30; the five places of the owner's 0.29.1 screenshots are stops on the route). Their results decide what section 10 leaves open: the dense places over
200 calls / 300k triangles (10.2), the download size (10.2), and the visual items in 10.3. Nothing else is pending
here; tasks #160, #161 and #218 are older and were not part of this brief.
