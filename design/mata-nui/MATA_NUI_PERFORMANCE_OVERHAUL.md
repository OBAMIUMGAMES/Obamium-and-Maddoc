# MATA NUI: mobile performance and environment rendering overhaul

The owner's brief after build 0.29.1 ("BIONICLE ITALIA: BRAWLERS: major mobile performance and environment rendering
overhaul") asked for better-looking environments at a lower sustained CPU, GPU, memory and thermal cost on the
Samsung Galaxy S24, in measurable and reversible phases. This is the final report. The working record, with every
step and measurement as it happened, is `production/perf-overhaul/PERF-CHECKPOINT.md`.

## 0. What was and was not measured

**No phone was measured.** This environment has no Android device and no GPU: headless Chromium draws with
SwiftShader, a CPU rasterizer at about 1 FPS on the island. Every frame rate, frame time, temperature and battery
figure in this report is the owner's own (marked "S24") or is not given. What the environment does give exactly:

- **Counts** (draw calls, triangles, shader programs, texture bytes, compiled shaders, instance counts). These are the
  same on any device for the same frame.
- **Pictures** of identical frames, before and after, compared pixel by pixel.
- **Relative** SwiftShader timings of two builds on identical frames, used only to compare, never quoted as a phone's.
- **Gameplay traces** at a fixed step (30, 40 and 60 FPS) in the built game.

The APK carries its own measuring tools so the owner can measure on the S24: the PERF overlay (percentiles, stalls,
late frames, CPU time, shadow pass, buffer size, mode, ladder rung, temperature) and the island BENCHMARK (pause menu
on the island: the same 15-stop route on every phone, A/B views, a shareable report). Section 9 says what to run.

## 1. The owner's "before" (S24, 0.29.1, 1170x540)

| Place | FPS | Frame | Worst | Triangles | Calls |
|---|---|---|---|---|---|
| Lake of Fire | 60 | 16.7 ms | | 456k | 199 |
| Ta-Wahi Beach | 60 | 16.7 ms | | 432k | 202 |
| Ga-Wahi Beach | 60 | 16.7 ms | | 260k | 155 |
| Naho Falls, waterfall | 60 | 16.7 ms | 33 ms | 489k | 243 |
| Naho Falls, meadow | 34 | 29.4 ms | 100 ms | 463k | 242 |

Also reported: the phone heats up; diamonds and chevrons on Ta-Wahi's ash; a staircase coast at Ga-Wahi; a static
shore; a lavafall that reads as a stretched sheet; no splash or mist under the waterfall. Screenshots:
`production/qa/evidence/perf-overhaul/phone-before/`.

## 2. Audit (phase 0)

Five read-only audits, one per subsystem, in `production/perf-overhaul/audit/` (terrain; frame loop; water, coast,
falls and lava; props, vegetation and shadows; assets, textures and CPU). The bottlenecks they found, by class:

| # | Bottleneck | Class | Fixed in |
|---|---|---|---|
| 1 | No frame-rate policy: a frame every vsync, no thermal or battery awareness | Thermal | phase 1 |
| 2 | Pause, world map and game over still drew the full scene with its shadow pass at display rate | Thermal | phase 1 |
| 3 | Foliage paid 16-tap soft shadows plus more reads per pixel, double-sided, alpha-cut, several layers deep | GPU fill | phase 2 |
| 4 | Shadow map redrawn every frame; empty instanced meshes visited the shadow pass; leaf cards cast solid quads | GPU + CPU | phases 1-2 |
| 5 | Draw order: the terrain fully shaded first, under props, grass and lava | GPU fill | phase 2 |
| 6 | Grass: every tuft of a patch submitted, gone ones collapsed after full vertex work | GPU | phase 2 |
| 7 | Adaptive quality aimed at 30 FPS, did nothing between 18.5 and 33.3 ms, scaled only two things | Control | phase 1 |
| 8 | Main-thread spikes: every streaming system built at least one unit a frame whatever its budget; full-capacity uploads | CPU | phase 2 |
| 9 | About 230 MB of uncompressed RGBA8 textures | Memory bandwidth, thermal | phase 7 |
| 10 | Shaders compiled mid-play the first time a kind of caster entered the shadow pass | CPU stall | phase 7 |
| 11 | Heavy terrain fragment shader over the largest screen area | GPU | phase 3 |
| 12 | Gameplay tied to the frame rate (jump apex, ragdoll, hit-stop, shake, lock-on scan) | Correctness at 30/40 | phase 1 |
| 13 | The overlay and budget tool left out the shadow pass | Measurement | phases 1, 8 |
| 14 | In the background: audio running, timers running, no resume signal | Thermal, battery | phase 1 |

The visual defects' root causes (diamonds, staircase coast, static shore, stretched falls) are in the same audits
and in sections 4.3-4.6 below.

## 3. Engine

No engine change: three.js 0.170 on WebGL 2, one classic script built by esbuild, in an Android WebView
(`MainActivity`). Island scale, combat and the characters' mechanics are unchanged.

## 4. What was done

### 4.1 Phase 1: the performance manager

- **Modes** (pause menu > MODE, remembered): BATTERY SAVER 30 FPS, BALANCED 40 FPS (the default), PERFORMANCE 60
  FPS. Frames are paced on the display's refresh (every k-th vsync; 40 FPS on a 120 Hz panel is every third); the
  refresh rate is estimated from the frames themselves (`src/js/perf/pacer.js`).
- **Thermal bridge** (`android/src/com/obamium/toaku/BibHost.java`, `ThermalWatch.java`): Android's thermal status and
  forecast headroom every 5 s. From "moderate" the frame rate is held at 40 at most, from "severe" at 30; a cap lifts
  after 60 s of lower readings. The battery's temperature and the display's refresh rates are read too.
- **Quality ladder with hysteresis** (`src/js/perf/qualityLadder.js`, `CONFIG.perf.ladder`/`levels`): 2 s windows; more
  than 12% late frames steps one rung down, 12 s clean steps one up, and a relapse within 10 s doubles the wait (to
  120 s at most). The rungs, in the brief's order: shadow map every 2nd frame; distant vegetation x0.75; optional
  effects x0.5; finer LOD handed over sooner (x0.7); waterfall particles x0.5; ground and water shader detail; pixel
  ratio 1.25, then 1.0; last, the frame rate one mode lower.
- **Gameplay timing independent of the frame rate** (`src/js/timestep.js` and the fighters, ragdoll, VS, input,
  weapons and ultimates): every per-frame rule restated per 1/60 s. At 60 FPS the trace is byte-identical to before;
  at 30 and 40 FPS Toaku's jump apex is 2.043 m at all three rates and a second's run 5.74 / 5.76 / 5.79 m (0.29.1:
  2.043 / 2.000 / 1.957 m and 5.74 / 5.79 / 5.84 m; all three fighters in 5.3).
- **Pause and background**: frozen menus are drawn once, not every vsync; in the background the audio is suspended,
  the WebView's timers paused and the page told when it resumes; the screen is kept on only while the game plays.
- **Measurement**: the PERF overlay rewritten (p50/p95/p99, worst, stalls of 50 ms or more, share of late frames, CPU
  time, the shadow pass apart, the drawing buffer, mode, rung, temperature, GPU name) and the BENCHMARK route.

### 4.2 Phase 2: rendering across the island

- **Foliage and shadows** (`src/js/world/props.js`): leaves and leaf cards read the sun's shadow map once per vertex
  instead of a 16-tap soft filter per pixel; the leaf cards' shadow depth material cuts cards by their own alpha
  (three.js had dropped the map, so crowns cast solid quads) and has no wind; a mesh with no instance that can cast
  leaves the shadow pass. Pictures before and after: 507, 206 and 8 of 280,800 pixels differ at three places. The
  card cut first lacked the drawn card's mip compensation and thinned Ga-Wahi's palm shadows; fixed in phase 10
  (5.4).
- **Draw order** (`matanui.js setDrawOrder`, `CONFIG.matanui.drawOrder`): grass and props before the terrain, so the
  terrain's pixels under them are rejected by depth before they are shaded.
- **Grass trim** (`groundCoverData.js`): each patch's tufts sorted farthest-going first; a patch draws only the tufts
  still there at its nearest point. Naho meadow: 431k to 414k triangles, the picture unchanged.
- **LOD rung**: the finest prop level hands over to the middle one sooner under load (`rule.fineScale`).
- **Streaming spikes** (`props.js`, `groundCover.js`): a ring block and a grass patch are built over several frames
  within their budget, a thing (or a few rows) at a time; refills upload only the filled instances.

### 4.3 Phase 3: terrain anti-tiling

Full notes: `production/perf-overhaul/phase3-terrain.md`. Pictures (23 cameras, every biome):
`production/qa/evidence/perf-overhaul/phase3/`.

- **The causes of the diamonds and chevrons on Ta-Wahi's ash.** Five things together:
  - **The ash photograph** repeated every 1 m with the strongest broad light and shade of all 42 grounds: three
    times the next ground's, per metre of repeat.
  - **The anti-tiling bands** gave the whole island only 4-5 rotations of the photograph, 26-42 degrees apart.
  - **Their seams** were narrow, so two rotated lattices met along a sharp line: a chevron.
  - **The band borders** followed a noise on an axis-aligned grid, so they ran along the world's axes and
    diagonals.
  - **The rock-edge noise** lay along the terrain mesh's own diagonals, drawing a 6 m diamond pattern.
- **Photographs** (`tools/matanui/05_textures.py`, re-baked; same layout and size):
  - the ash is now 1.5 m a repeat, with its broad contrast evened out, so it is no longer the worst ground three
    times over but the fifth;
  - the mud, leaf mud, scree, forest leaves and shore rocks are evened too (Le-Wahi's herringbone on the mud);
  - `island.json` changes only the ash's tile size.
- **Patches** (`terrainMaterial.js`, shader version 14):
  - a lattice of patch centres 5 m apart, turned 7.4 degrees off the world's axes and wandering up to 2 m, with
    unequal sizes;
  - every patch reads every photograph shifted, scaled (±10%) and turned to any angle by its own hash, with no sine
    or cosine;
  - a wide seam (median 0.62 m, against 0.34 m) that the higher grain wins, symmetric so nothing pops.
- **Rock-edge noise**: two octaves turned at least 15 degrees off the mesh's directions, computed only where rock
  shows.
- **Cheaper too.** The medium detail is read once instead of twice, so every terrain pixel makes one texture read
  fewer at every distance. No trigonometry remains.
  - Flat ground near the camera: 22.3 reads a pixel on average, now 21.3.
  - Beyond 30 m: 6.3 reads, now 5.3.
  - Ground with no rock showing also drops 4 hashes a pixel.
  - Relative frame time on SwiftShader, same frames: -8% and -16% at two Ta-Wahi cameras.
- **Unchanged**:
  - draw calls and triangles: identical at all 22 cameras;
  - gameplay data: `height.bin`, `fluid.bin`, `fluidh.bin` byte-identical;
  - the climb and vault survey: 56 climbs, 31 vaults, as before.
- **Tests**: `tests/unit/world/terrain-patches.test.mjs`, 11 tests. Against the old code, 5 of 11 fail.
- **What the pictures show**: the diamonds, chevrons, crosshatch and grid are gone on every ash camera, and the
  herringbone on Le-Wahi's mud is much weaker. On the strongest lattice, a measure of regularity (the spectrum's
  strongest peak against its ring) fell from 90.9 to 11.9. Biomes with no lattice before have none after.

### 4.4 Phase 4: lava

Full notes: `production/perf-overhaul/phase4-6-lava-falls.md`. Pictures: `production/qa/evidence/perf-overhaul/phase4/`.

- **The cause of the cost.** three.js drew the terrain before the lava over it: same group, same draw order, and the
  terrain's material is older. So every pixel of lava also paid for a fully shaded ground pixel 2.5 m under it. The
  lava's `discard` also kept the GPU from rejecting hidden pixels early.
- **The fix.** The lava is drawn first (`CONFIG.matanui.water.lava.order`, -1) and has no `discard`, so the depth
  test rejects its bed before it is shaded. Where the lava's edge runs under the bank, the ground drawn after it
  covers it. Same build, only the draw order switched (SwiftShader, relative):

  | Camera | Lava first | three.js order | Change |
  |---|---|---|---|
  | Lake of Fire from 60 m up | 778 ms | 888 ms | 12% less |
  | Ta-Koro fall from above | 682 ms | 787 ms | 13% less |

  On a phone the gain depends on its own early depth test (LRZ or hidden-surface removal on tile-based GPUs). It
  has not been measured on one.
- **The cause of the stretched sheet.** A fall is the steep part of the fluid's 3 m height-field mesh. Its pattern
  was laid on the world:
  - across the fall it read world x or z by the flow's direction, which flips where the lip crosses the grid
    slantwise: chevrons;
  - it repeated every 2.7 m and 1.35 m across;
  - it scrolled down at a constant 5 m/s;
  - a 44 m drop in one cell is one row of triangles, so the pattern was drawn out over the whole face.
- **Fall faces** (`src/js/world/fallData.js`, new, pure, unit-tested). At load each sample of a fall gets a place
  along the lip (`across`) and a time from the lip, fitted by least squares over the grid's edges. A fall speeds up
  as a falling body does, capped (`run` in the config). One drop keeps one time wherever it sits on the stair, so
  there are no chevrons.
- **The fall's look** (`FALL_GLSL`, shared by water and lava): threads and broader sheets at 8 m and 11 m across
  (lava), drawn out as the fall speeds up. White water (or a hotter tear in the crust) at the lip, and churn at the
  true foot line. It reads the noise **twice, where it read it four times**.
- **The crust** creeps about a plate's width in 10 s (it slid about 3 m/s, which drew plates into streaks). Its fine
  grain is read only within 120-170 m (times the ladder's `shader` level): 5 reads near, 3 far.
- **The fluid blocks tile edge to edge.** They used to overlap by two cells, so 3,522 triangles were drawn twice and
  z-fought on the lava. The lava now has 14 meshes instead of 15, and 22,754 triangles instead of 24,198.
- **Counts at the fixed cameras** (780x360):

  | Camera | Calls before | Calls after | Triangles before | Triangles after |
  |---|---|---|---|---|
  | Ta-Koro fall | 198 | 196 | 473,424 | 471,358 |
  | Lake of Fire | 198 | 198 | 441,864 | 438,812 |
  | Mount Mangai | 199 | 198 | 611,273 | 609,259 |

- **Cost**: +16 bytes a vertex for the faces (+463 kB with the water), 143 ms at load in the SwiftShader page.
- **Gameplay untouched**: `fluid.bin`, `fluidh.bin`, `ground.fluidAt`, lava damage. The Ta-Wahi lava location check
  passes.

### 4.5 Phase 5: coast and shore

Full notes: `production/perf-overhaul/phase5-coast.md`. Pictures: `production/qa/evidence/perf-overhaul/phase5/`.

- **The cause of the staircase.** The island keeps its coast as a land mask on the 3 m height grid. The sea faded
  in on that same grid, so its edge traced straight runs and 45-degree steps. The edge also never moved: the old
  "lap" only widened the foam line.
- **A smooth shoreline** (`src/js/world/shoreData.js`, new, pure, 9 tests). It is a signed distance from a coast
  that is smooth below the 3 m cell:
  - the land mask is blurred, then read back as the distance a straight coast would give;
  - where a step of the stair stands out past the smooth line, the line is pulled out to cover it (4,191 of 10,041
    coast cells).

  It is worked out at load from `height.bin`, over the coast only (149,530 of 1.6 million samples). Worked out
  there, it cannot disagree with the terrain and ships no extra file. With the depth, it is packed into one RG8
  texture with mips, which replaces the old R8 depth texture without mips.
- **Moving shore waves, foam and wet sand.** These are drawn in the sea's own draw call, with no extra pass:
  - a swash runs up the sand and draws back on a 7 s wave, baring up to 3 m of beach; its timing drifts along the
    shore, so the shore never moves in step;
  - foam rides its front;
  - the sand it leaves carries a glossy sheet of draining water that dries over 2.6 s;
  - on a bluff, where the water is deeper than about 1 m, the swash only laps and never bares a dry cliff.
- **Cheaper sea.** The sea now has its own fragment shader:

  | Sea pixel | Before | After |
  |---|---|---|
  | Within 110 m | 8 texture reads | 6 |
  | Beyond 150 m | 8 texture reads | 4 |

  Beyond 150 m it drops the glitter, surf, swash and foam, fading them out between 110 and 150 m. The ladder's
  `shader` rung pulls that distance in (77-105 m at 0.7).
  - With everything else hidden, the sea costs the same as before or less (SwiftShader, relative). On the far path
    it costs about 40% less.
  - Draw calls and triangles are unchanged at seven coast cameras.
- **Gameplay untouched**: `height.bin`, `fluid.bin`, `fluidh.bin`, `ground.fluidAt`. The swim, dive and lava
  location checks pass (Ga-Koro swim and dive, Ta-Wahi lava).
- **Cost**:
  - +2.7 MB of GPU memory for the shore texture's mips;
  - 33-52 ms at load (Node), 147-276 ms in the SwiftShader page.
- **Trade-off**: the waterline now stands 1.0-4.3 m seaward of the old stair (median 2.1 m), so some beaches, such
  as Onu-Wahi, show a little less water. `CONFIG.matanui.water.coast.edge` moves it.

### 4.6 Phase 6: waterfalls

Same notes as 4.4. Pictures: `production/qa/evidence/perf-overhaul/phase6/`.

- **Before**: the same stretched-sheet faults as the lava fall (repeats of 2.25 m and 1.6 m, a constant 7.5 m/s); a
  boil on the pool whose two layers repeated every 3.4 m and 1.3 m and stood in a grid; at the foot only a soft mist
  of up to 64 large puffs, and nothing thrown up where the water strikes.
- **The face**: the same fall faces and `FALL_GLSL` as the lava (5 m and 13 m across), white water at the lip and a
  foam band at the foot. 2 noise reads, was 4.
- **The pool's boil**: repeats of 10 m and 5.3 m, so no grid.
- **A splash** (`CONFIG.matanui.water.splash`, `spray.js`). Droplets and clots of foam are thrown up and out where
  the fall strikes, each on its own arc, and fall back.
  - 16 to 32 a foot, by the drop. Naho's 21.7 m gives 16.
  - One instanced draw call for all of them, from a pool of 96 made once.
  - Drawn within 110 m; faded in from 2.5-6 m off the camera.
  - The feet nearest the viewer are picked again only when the viewer has moved 12 m. This pick now reuses its arrays
    (`nearFeet`'s scratch); before it made a small array each time (it did in 0.29.1 too).
- **The mist** is capped at 32 puffs (was 64), at most 3 a foot (was 4).
- **Clear quads fill nothing.** A spray quad whose alpha is under 0.003 is put behind the far plane. Before, up to 48
  steam quads of 4-9.5 m filled pixels at the Lake of Fire while drawing nothing.
- **The ladder**: `water.setPerf` gains `falls` (the splash and mist counts) and `effects` (mist and steam). At the
  ladder's rung (0.5 each) Naho's foot draws 48 droplets and 6 mist puffs instead of 96 and 18; at 0 it draws none.
- **Counts** (780x360):

  | Camera | Calls before | Calls after | Triangles before | Triangles after |
  |---|---|---|---|---|
  | Naho Falls, face | 237 | 237 | 467,722 | 464,606 |
  | Naho Falls, foot | 222 | 222 | 423,951 | 422,237 |
  | Naho Falls pool | 233 | 234 | 504,961 | 501,873 |

  The splash adds one call while a foot is in reach; the smaller blocks drop out of view more often. One more shader
  program (91).
- **Not as the brief asked**: it asked for 16 to 32 droplets a fall. Here it is 16 to 32 a foot, and Naho's 30 m foot
  has 6 feet, so 96 in one call. Fewer would leave gaps along the foot. `splash.perFoot` changes it.

### 4.7 Phase 7: texture compression and shader warm-up

- **ASTC 6x6 in KTX 2.0** for the seven largest pictures: the 43-layer ground array, the foliage atlas, the grass
  cover, and bark and rock colour and relief. 15.1 MB on the GPU instead of 134.7 MB of RGBA8.
  - `tools/matanui/10_compress.mjs` makes the pack with `astcenc` 4.7: the ground sheet is sliced as the game slices
    it, mip levels are averaged in linear light, and `gpu.json` records PSNR and the sources' SHA-256 (a unit test
    fails on a stale pack).
  - `src/js/world/gpuTextures.js` reads and writes the files; the game loads only the texture script it uses
    (`world/matanui-gpu.js` where the GPU samples ASTC, `world/matanui-tex.js` with the WebP/JPEG originals elsewhere).
  - Same frames at six places: identical calls and triangles, pictures 34.7-44.5 dB PSNR against RGBA8 with nothing
    visible. The island loaded in 4.1 s instead of 6.2 s headless.
  - ETC2 is not shipped: every GPU that runs the game's WebGL 2 on a current Android phone and is ES 3.2 has ASTC LDR,
    and the rest get the originals as before.
  - **Cost: a larger download.** The APK carries both texture scripts, since which one a device needs is known only
    when it runs: 50.3 MB instead of 36.8 MB (+13.5 MB). `world/matanui-gpu.js` is 13.5 MB of it (17.8 MB
    unpacked). The memory a running game uses is not raised by it: a device loads one of the two (section 10.2).
- **Shader warm-up**: `renderer.compile` builds no shadow-depth shader, so four prop kinds' depth shaders compiled
  mid-play the first time one cast into the sun's map (125-191 ms frames headless). `main.js warmShadowPass` compiles
  them behind the loading screen. `tools/matanui/shadercheck.cjs --strict` walks the route and fails on any shader a
  frame compiles: 4 before, 0 after.

### 4.8 Phases 8 and 9: villages and NPCs (preparation, no new features)

`design/mata-nui/MATA_NUI_VILLAGE_NPC_BUDGET.md` sets the budgets and the import rules; `tools/matanui/villagecheck.mjs`
checks a `.glb` against them; `src/js/perf/simScheduler.js`, `animLod.js` and `pool.js` are the update scheduler,
animation level of detail and fixed pools a future NPC or mission system plugs into (section 7).

## 5. Before and after

All counts below are exact and hold on any device for the same frame; the timings are SwiftShader's and are relative
only (section 0). Raw logs and the table: `production/qa/evidence/perf-overhaul/phase10/checks/`.

### 5.1 The same 16 frames on 0.29.1 and 0.30.0

1170x540 (the S24's buffer), 3 pm, the camera behind Toaku where `travel()` puts it, full quality on both (the test
harness steps the game, so the final build's quality ladder never steps down: these are its heaviest frames). Main
pass and shadow pass apart. 0.29.1's own overlay summed the two, so the owner's figures in section 1 are of that sum,
and of the phone's own camera; they are not these frames.

| Place | Main calls | Main triangles | Change | Shadow pass (both builds) |
|---|---|---|---|---|
| Ta-Wahi Beach | 144 -> 144 | 288,145 -> 285,777 | -0.8% | 16 calls, 48,708 |
| Lake of Fire | 142 -> 142 | 295,566 -> 293,722 | -0.6% | 5, 27,548 |
| Ga-Wahi Beach | 226 -> 222 | 403,101 -> 386,495 | -4.1% | 13, 33,742 |
| Naho Falls pool | 238 -> 234 | 532,507 -> 501,873 | -5.8% | 19, 56,669 |
| Naho meadow | 211 -> 209 | 434,296 -> 413,894 | -4.7% | 23, 43,334 |
| Ta-Koro | 146 -> 146 | 319,079 -> 318,249 | -0.3% | 5, 27,548 |
| Charred Forest | 187 -> 187 | 535,249 -> 534,895 | -0.1% | 25, 125,202 |
| Ga-Koro | 133 -> 133 | 202,986 -> 202,758 | -0.1% | 5, 26,387 |
| Le-Koro | 246 -> 241 | 516,309 -> 512,063 | -0.8% | 23, 48,003 |
| Fau Swamp | 274 -> 270 | 1,000,634 -> 995,598 | -0.5% | 56, 240,722 |
| Kini-Nui | 174 -> 175 | 432,193 -> 431,817 | -0.1% | 7, 8,091 |
| Po-Koro | 61 -> 61 | 143,809 -> 143,809 | 0 | 7, 36,411 |
| Ko-Koro | 133 -> 133 | 369,784 -> 369,784 | 0 | 9, 24,653 |
| Onu-Koro | 107 -> 107 | 214,742 -> 214,742 | 0 | 3, 5,241 |
| Mount Ihu | 139 -> 139 | 452,556 -> 452,348 | 0 | 20, 85,429 |
| Le-Wahi forest | 79 -> 79 | 86,540 -> 86,324 | -0.2% | 25, 25,283 |
| **All 16** | **2,640 -> 2,622** | **6,227,496 -> 6,144,148** | **-1.3%** | identical |

What this says, plainly:

- **The heavy frames are not lighter in count.** Calls and triangles barely move (-1.3% triangles, 18 calls in all),
  and the shadow pass is identical: the overhaul did not cut geometry. At the five places the owner measured, the
  main pass drops 0 to 5.8% of its triangles.
- **Where the work went instead**: what each pixel costs (one shadow read per leaf vertex instead of 16 per pixel; the
  terrain's and the sea's fewer texture reads; grass and props drawn before the terrain so its hidden pixels are not
  shaded; lava drawn before its bed; clear spray quads that fill nothing), what the GPU holds (15.1 MB of ASTC instead
  of 134.7 MB of RGBA8 for the seven largest textures), when work happens (streaming spread over frames, shaders
  compiled behind the loading screen), and how often a frame is drawn at all (40 FPS paced by default instead of
  60 unpaced, with a quality ladder and a thermal cap). None of these shows in a count; all of them are what a
  phone's heat and frame time depend on, and only the phone can measure them (section 9).
- **Shader programs** (the renderer's running count): 0.29.1 starts the route with 86 and compiles up to 91 along it;
  the final build has 91 before its first frame (compiled behind the loading screen) and 92 by the end. On the route,
  0 are compiled by a frame of play (`shadercheck --strict`; 4 on the build before the warm-up).
- **Loading** (headless): the island's textures in 2.2 s instead of 2.5 s on these runs (ASTC; 4.1 s against 6.2 s on
  the quieter phase 7 runs).

### 5.2 Render time of the same frames, both builds in turn

Both builds open in one browser, at the same place, hour and camera; one frame of each drawn in turn, six rounds; the
median of each build's six frames (SwiftShader's wall time to a one-pixel read-back, full quality, 1170x540). Drawing
them in turn puts the machine's load on both alike. SwiftShader is a CPU rasterizer: it does not weigh a texture read
or a hidden pixel as a phone's GPU does, so this says which build does less work for the same frame, and roughly
where, not what a phone gains. **None of these is a phone's frame time.**

| Place | 0.29.1, ms (range of 6) | 0.30.0, ms (range of 6) | Change |
|---|---|---|---|
| Ta-Wahi Beach | 1504 (1411-1647) | 1292 (1249-1430) | -14.1% |
| Lake of Fire | 722 (687-839) | 394 (377-428) | -45.4% |
| Ga-Wahi Beach | 1576 (1558-1720) | 1284 (1266-1358) | -18.5% |
| Naho Falls pool | 1127 (1076-1132) | 1072 (1048-1116) | -4.9% |
| Naho meadow | 1695 (1673-1733) | 1228 (1226-1315) | -27.5% |
| Le-Koro | 1894 (1825-1907) | 1573 (1562-1581) | -16.9% |
| Fau Swamp | 3187 (3136-3309) | 2617 (2567-2666) | -17.9% |
| Charred Forest | 1215 (1181-1221) | 822 (813-857) | -32.3% |

- **The final build did less work at all 8 places**, by 4.9 to 45.4%; at 6 of them every one of its frames was faster
  than every 0.29.1 frame. At Ta-Wahi Beach and the Naho pool the ranges overlap.
- **Naho meadow**, the owner's slowest place (34 FPS on the S24): 27.5% less, with 2% fewer triangles. This is where
  the leaf-shadow, grass and draw-order changes of phase 2 were aimed.
- **The Lake of Fire**: 45% less. Lava drawn before its bed was 12% at another camera there on its own (4.4); the
  steam's clear quads, the sea's and the terrain's fewer reads are the rest.
- **The Naho pool gains least** (4.9%): its frame is mostly the fall face and the pool, which now carry the threads,
  the white water and the splash.
- The Charred Forest was timed alone, after the 7-place run hit the session's time limit, so its camera faced another
  way than in 5.1 (179 calls, 498k triangles in both builds' frame). Logs: `phase10/checks/pairab-*.txt`.

### 5.3 Checks on the final build

| Check | Result |
|---|---|
| Unit tests (`node --test tests/unit/**/*.test.mjs`) | 1045 pass, 0 fail |
| Location checks: Ga-Koro swim and dive, Ta-Wahi lava (`tests/integration/traversal/locations.spec.cjs`) | 4/4 pass: swam 6.2 m in 2.5 s; dived to 12.3 m, out at 1.9 s; lava cost 7.5% health in 1.5 s, out at 2.3 s |
| Shader compiles mid-frame on the route (`tools/matanui/shadercheck.cjs --strict`) | 0 at all 16 stops |
| Combat at the beach, every fighter's moves and ultimates (`tools/matanui/combatcheck.cjs`) | no problems |
| Whole game: horde, VS, the island's villages, the map, the PERF overlay (`tools/matanui/smokecheck.cjs`) | no problems after the overlay fix (5.4); again on the APK's own build (horde, island, overlay) |
| The same jumps and runs stepped at 60, 40 and 30 FPS, both builds (`tools/matanui/fpscheck.cjs`) | identical at 60 FPS; at 30 Toaku's jump apex 2.043 m (0.29.1: 1.957 m, -4.2%), the first second's run +0.9% for Toaku and Super Tahu (0.29.1: +1.7%, +1.8%), Dreadnought +1.2% in both (table below) |

The fpscheck in full (each set ran twice and repeated exactly; enemies cleared every tick, since the arena's wave
spawns Bohrok at random spots, and one in the way shortened a run by 0.26-0.74 m in the runs seen, on both builds):

| | 0.29.1 at 60 / 40 / 30 FPS | 0.30.0 at 60 / 40 / 30 FPS |
|---|---|---|
| Toaku, jump apex | 2.043 / 2.000 / 1.957 m | 2.043 / 2.043 / 2.043 m |
| Toaku, air time | 0.883 / 0.900 / 0.900 s | 0.883 / 0.900 / 0.900 s (the frame it lands in) |
| Toaku, first second's run | 5.74 / 5.79 / 5.84 m | 5.74 / 5.76 / 5.79 m |
| Super Tahu, first second's run | 6.85 / 6.91 / 6.97 m | 6.85 / 6.88 / 6.91 m |
| Dreadnought, first second's run | 3.41 / 3.43 / 3.45 m | 3.41 / 3.43 / 3.45 m |

What is left at 30 and 40 FPS is the start of a run: a step moves the body at the speed it has after that step's
acceleration, so a longer step gains a little ground while speeding up (top speed is the same, 7.4 m/s for Super
Tahu at 60 and 30). Dreadnought's steering was already written per second (a linear acceleration), so `timestep.js`
left it as it was; his 1.2% has the same cause. Combat timing at 30 and 40 FPS was not measured by this check.

### 5.4 Faults the validation found, fixed

- **Palm crowns' shadows thinned to streaks** (phase 2). The shadow pass cut a leaf card at a fixed alpha of 0.5,
  without the mip compensation the drawn card has, and the sun sees a crown at the atlas's small mips. The depth
  material now uses the drawn card's rule. Regression test in `tests/unit/world/props.test.mjs`, seen failing first.
  Picture: `phase10/17-gabeach-palm-shadows-3-builds.jpg` (0.29.1's darker stars were each crown's cards cast as
  solid quads).
- **The PERF overlay timed the gap before the loop resumed as one frame** ("0 FPS ... worst 320387" after the test
  harness held the loop; the same after the app came back from the background). The loop now forgets its last frame
  on both paths. The smoke check read the pre-phase-1 overlay format; it now reads the current one and fails on a
  worst frame longer than the time the overlay was on (seen failing: 9716 ms in a 6 s window).
- **The splash read as a flat grey disc** against dark rock at Naho Falls. It is now dense at its heart and thins to
  separate drops. Picture: `phase10/18-naho-splash-burst-before-after.jpg`; `19-` shows the frame with the splash and
  the mist hidden in turn (the disc was the splash; the mist changed no pixel there).

## 6. Visual improvements

Each was seen in pictures of the same frame before and after (`production/qa/evidence/perf-overhaul/phase3/` to
`phase6/` and `phase10/`). None costs a draw call except the splash's one, and none adds a texture read to the
terrain or the sea.

1. **Ta-Wahi's diamonds, chevrons and crosshatch are gone** from the ash, and so is the grid on every other ash
   camera. Le-Wahi's mud herringbone is much weaker. On the strongest lattice the spectrum's peak against its ring
   fell from 90.9 to 11.9. The ash's tile is 1.5 m (was 1.0), so its grain reads at a fighter's scale. (Phase 3.)
2. **The coast is a smooth curve**, not a staircase of 3 m steps and 45-degree corners. (Phase 5.)
3. **The shore moves**: a swash runs up the sand and draws back on a 7 s wave, its timing drifting along the shore,
   with foam on its front and a glossy draining sheet on the sand it leaves. On a bluff it only laps. (Phase 5.)
4. **The lavafall is a fall, not a stretched sheet**: broad threads that speed up as they drop, no chevrons where the
   lip crosses the grid, a hotter tear at the lip and churn at the foot. Mount Mangai's lava river now runs down its
   slope instead of in sideways stripes. (Phase 4.)
5. **The lava's crust creeps** a plate's width in 10 s instead of streaking. (Phase 4.)
6. **The waterfall** has the same faces, white water at the lip and a foam band at the foot. (Phase 6.)
7. **A splash at its foot**: droplets and clots of foam thrown up and out of the pool, each on its own arc, each burst
   dense at its heart and broken into drops at its edge. (Phases 6 and 10.)
8. **The pool's boil no longer stands in a grid** (repeats of 10 m and 5.3 m, were 3.4 m and 1.3 m). (Phase 6.)
9. **No overlap seams on fresh water and lava**: the fluid blocks no longer overlap, which drew a darker strip every
   192 m on the water and made the two lava copies z-fight. (Phases 4 and 6.)
10. **Leaf cards cast leaf-shaped shadows**, not solid quads (three.js had dropped their map in the shadow pass):
    a palm crown's shadow is its fronds, not a dark star of quads. Seen at Ga-Wahi's palms. (Phases 2 and 10.)

Unchanged on purpose: the compressed textures (phase 7) look the same as RGBA8 (PSNR 34.7-44.5 dB, nothing visible
in side-by-side crops); the grass trim and draw order change no pixel that matters (phase 2).

## 7. Village and NPC budget

From `design/mata-nui/MATA_NUI_VILLAGE_NPC_BUDGET.md` (counts, valid on any device):

- **Frame split**: main pass at most 200 calls and 300k triangles in a complex view; shadow pass 40 calls and 80k.
- **A village file**: 45,000 / 22,500 / 9,000 triangles for its three levels; at most 8 merged draw calls, 40 over all
  its 64 m cells, 6,000 triangles in its fullest cell; at most 8 materials and 4 textures (2048 px, 6 MB on the GPU).
- **A building**: 1,100 / 660 / 330 triangles. **A villager**: 5,000 / 1,500 / 300 triangles, at most 48 joints.
- **NPCs per village**: 6 near (full skinned, casting), 10 mid (no shadow), 24 far (instanced stand-ins); at most 528
  bone matrices a frame.
- **Scheduler** (`CONFIG.perf.sim`): tiers at 8 / 25 / 60 / 120 m updated every 1st / 2nd / 4th / 30th frame, with
  hysteresis and an off-screen demotion; 6% of the paced frame (1.0 ms at 60 FPS, 2.0 at 30) for NPCs and missions.
- Today's villages measured against it: Ta-Koro's coarsest level is 5.5% over; Le-Koro's fullest cell is 6,588
  triangles; Onu-Koro is one 48,536-triangle level with a 265 m mesh. None changed here.

## 8. Modified files

Against 0.29.1 (`git diff --stat 6eab296`). Code, tests, tools, Android and assets: 91 files, +8,512 / -453 lines.
New files are marked (new).

**Performance manager and measurement (phase 1)**
- `src/js/perf/` (new): `pacer.js` (vsync-aligned pacing, refresh estimate), `perfManager.js` (modes, thermal caps,
  pause), `qualityLadder.js`, `frameStats.js`, `gpuTimer.js`, `device.js` (the Android bridge), `benchmark.js`.
- `src/js/timestep.js` (new) and the per-frame rules restated per 1/60 s in `toaku.js`, `tahu.js`, `dreadnought.js`,
  `clipFighter.js`, `fighters.js`, `ragdoll.js`, `vsMode.js`, `input.js`, `weapons.js`, `weaponEvent.js`, `bohrok.js`,
  `bohrokElements.js`, `ultimate/ultimateSystem.js`, `audio.js` (suspend in the background).
- `src/js/main.js` (frame loop, pacing, ladder levels, still frames, benchmark, shadow warm-up), `src/js/perfOverlay.js`,
  `src/index.html`, `src/style.css` (MODE, BENCHMARK, the report screen).
- `android/src/com/obamium/toaku/`: `BibHost.java` (new), `HostUtil.java` (new), `ThermalWatch.java` (new),
  `MainActivity.java` (the bridge, timers paused in the background, resume signal).
- `src/js/config.js`: `CONFIG.perf` (modes, ladder, levels, benchmark, sim) and every new value below, with comments.

**Rendering across the island (phase 2)**
- `src/js/world/props.js`, `propsData.js` (leaf shadows, card cut, empty meshes out of the shadow pass, LOD rung,
  build budgets), `groundCover.js`, `groundCoverData.js` (grass trim, patch budgets), `matanui.js` (draw order,
  `setPerf`).

**Terrain (phase 3)**
- `src/js/world/terrainMaterial.js` (patch lattice, seam, one medium read), `tools/matanui/05_textures.py`,
  `assets/world/matanui/ground.webp`, `island.json`, `traverse.json` (re-surveyed, unchanged results).

**Coast, lava, falls (phases 4-6)**
- `src/js/world/shoreData.js` (new), `fallData.js` (new), `water.js` (sea shader, shore texture, lava order, fall faces,
  blocks edge to edge, `setPerf`), `spray.js` (splash, mist cap, clear quads, no allocation on refresh).

**Textures and warm-up (phase 7)**
- `src/js/world/gpuTextures.js` (new), `loader.js`, `data/matanuiGpuData.js` (new), `data/matanuiTexData.js` (new),
  `data/matanuiData.js`; `assets/world/matanui/gpu/` (new: seven `.ktx2` and `gpu.json`); `tools/matanui/10_compress.mjs`
  (new); `tools/build-web.mjs` (two texture scripts); `package.json` (`ktx-parse`).

**Villages and NPCs (phases 8-9)**
- `src/js/perf/simScheduler.js`, `animLod.js`, `pool.js` (new); `tools/matanui/villagecheck.mjs`,
  `villagecheck-lib.mjs`, `villagecost.mjs` (new); `tools/matanui/budget.cjs` (shadow pass counted);
  `tools/matanui/shadercheck.cjs` (new).

**Validation and release (phase 10)**
- Fixes: `src/js/world/props.js` (leaf cards' shadow cut with the drawn card's mip rule), `src/js/main.js` (the
  overlay does not time the gap before a resume), `src/js/world/spray.js` (the splash bursts into drops).
- Checks: `tools/matanui/smokecheck.cjs` (the overlay's current format; fails on a frame over 6 s),
  `tools/matanui/fpscheck.cjs` (new).
- Version 0.30.0 / versionCode 40: `package.json`, `package-lock.json`, `android/AndroidManifest.xml`.

**Tests** (`tests/unit/`, 1045 pass): new `perf/` (9 files), `world/falls`, `shore`, `terrain-patches`,
`gpu-textures`, the frame-rate tests in `combat/`, `fighters/`, `ui/`, `vs/`; updated `world/ground-cover`,
`props` (the leaf cards' shadow, phase 10), `terrain-lattice`.

**Documents**: this report; `design/mata-nui/MATA_NUI_VILLAGE_NPC_BUDGET.md` (new);
`production/perf-overhaul/` (checkpoint, five audits, phase notes); `AGENTS.md`, `README.md`, `GAME.md`.

**Evidence**: `production/qa/evidence/perf-overhaul/` (`phone-before/` the owner's five screenshots; `phase3/` 23,
`phase4/` 5, `phase5/` 9, `phase6/` 4, `phase7/` 5, `phase10/` 21 pictures, the last two the APK's own build running,
and the checks' outputs).

## 9. How to test on the S24

Nothing in sections 4-6 is a phone measurement. These runs turn them into one.

1. **Install** the APK over 0.29.1. It is signed with the same key, so it installs as an update and keeps the
   settings.
2. **Watch it** (optional): pause > `PERF: ON` shows the overlay. Its first line is the mode, the rung of the
   quality ladder, the frame rate against the display's refresh, and the temperature.
3. **The benchmark.** On the island, pause > `BENCHMARK`. The route has 15 stops and takes 205 s. Each stop
   settles, turns the camera once round the fighter, and at seven stops runs forward. At the end it draws the A/B
   view (the same frame with grass, props, structures, water, the shadow pass, the full pixel ratio, ground detail,
   draw order or the hardware layer left out, one at a time). Do not touch the screen while it runs; tapping the
   banner stops it. At the end the report is shown: `SHARE` sends it as text, `COPY` copies it.
4. **Runs to make**, unplugged, from a phone at room temperature:
   1. `BALANCED` (the default, 40 FPS), cold;
   2. the same twice more straight after, as the phone warms;
   3. one in `PERFORMANCE` (60), one in `BATTERY SAVER` (30).
5. **What to read** in each report:
   - per stop: p95, p99, worst and `st` (frames over 50 ms; the brief asks for none);
   - the share of late frames;
   - main-pass calls and triangles, and the shadow pass apart;
   - the heat lines at the start and the end (Android's thermal status, the forecast headroom, the battery's
     temperature).

   Between runs 1 and 3, a falling frame rate with rising heat is the thermal problem. The ladder's rung in the
   overlay shows what the game gave up to hold the rate.
6. **Against 0.29.1**: the old build has no benchmark. Its numbers are the owner's five screenshots (section 1). The
   same five places are stops on the route: Ta-Wahi Beach, Lake of Fire, Ga-Wahi Beach, Naho Falls Pool, Naho Meadow.

## 10. Unresolved issues and the hardware tests still needed

### 10.1 Not measured

- **No phone frame rate, frame time, temperature or battery figure** in this report is new. Whether the S24 now holds
  40 FPS at Naho meadow, and for how long before it heats, is unknown until the benchmark in section 9 is run there.
- **The pixel savings** (lava drawn first, grass and props before the terrain, cheaper leaf shadows, the sea's and
  the terrain's fewer reads) are SwiftShader's. On a phone they depend on its early depth test and its memory
  bandwidth.
- **The stall maxima** (the 33-100 ms worst frames) were cut at their causes (streaming budgets, shader warm-up), but
  the worst frame was not re-measured on a quiet machine, let alone the phone.
- **Load time on a phone**: the shore field and the fall faces add about 0.3 s headless.

### 10.2 Budgets not met

The brief's targets were 100-150 draw calls in a typical view and under 200 in a complex one, and 150k-300k
triangles. Against the main pass of the 16 frames in 5.1 (the shadow pass comes on top):

- **Calls over 200 at 5 of 16 places**: Fau Swamp 270, Le-Koro 241, Naho Falls pool 234, Ga-Wahi Beach 222, Naho
  meadow 209. Under 150 at 9.
- **Triangles over 300k at 10 of 16 places**: Fau Swamp 996k, Charred Forest 535k, Le-Koro 512k, Naho Falls pool 502k,
  Mount Ihu 452k, Kini-Nui 432k, Naho meadow 414k, Ga-Wahi Beach 386k, Ko-Koro 370k, Ta-Koro 318k. Within 150k-300k
  or under at 6.
- **The shadow pass** passes its own budget (40 calls, 80k) except at Fau Swamp (56, 241k), Charred Forest (125k) and
  Mount Ihu (85k).
- **Why they stand**: the overhaul cut cost per pixel, per byte and per frame drawn, not geometry. The geometry is the
  island's vegetation and structures at their present density; the counts fall only when the quality ladder steps
  down under load (the finest prop level hands over sooner, the grass thins, the shadows redraw less often, the
  buffer shrinks), which these full-quality frames do not show. Cutting them for good means fewer or coarser
  instances at Fau Swamp, Le-Koro, the Charred Forest and Naho, which changes how those places look; that is a
  decision for the owner after the S24 benchmark says which places miss their frame rate.
- **These are not the owner's figures**: 0.29.1's overlay summed both passes on the phone's own camera (section 1).
- **Download size** (the brief set no budget for it): the APK grew from 36.8 MB to 50.3 MB, because it ships the ASTC
  textures beside the WebP/JPEG originals (4.7). Shipping one set means either dropping the originals and decoding
  ASTC in software where the GPU cannot sample it (a slower load on those devices), or one APK per texture format.
  Neither is done; it is the owner's choice.

### 10.3 Visual issues left

- **Terrain**: the patch seam narrows where three patches meet (no line seen); one photograph can still repeat
  inside a 5 m patch; steep faces (side projections) are not anti-tiled, so Mount Ihu's steep rock shows vertical
  streaks as before; Po-Koro's sand ripples alias at 10-30 m on the software renderer; material borders still follow
  the 3 m mesh's diagonals in places.
- **Coast**: the waterline stands 1.0-4.3 m seaward of the old stair (median 2.1 m), so some beaches show a little
  less water; no foam or surf beyond 150 m; the terrain's own wet band does not follow the swash; fresh water's edges
  are unchanged.
- **Falls**: no curved lip (the outline is still the height field's stair, now without chevrons); the hanging lava
  shelf at the Ta-Koro fall is in `fluid.bin`, which gameplay reads, and needs a fix in the export tool and a check
  of the lava hazard; fluid meshes are 3 m out to the horizon (task #160); the foam at the Naho foot repeats in a
  row; Naho throws 96 droplets (16 a foot, 6 feet), not 16-32 for the whole fall; the droplets rise 2-3 m out in
  front of the face, and seen against the dark bank from close by a burst still shows as a patch of white drops.
- **Shadows**: a palm crown's shadow is now its fronds and lighter than 0.29.1's dark stars (which were the cards'
  quads); whether it reads well on the phone's screen is for the owner to judge.

### 10.4 Hardware tests still needed (S24)

1. The benchmark (section 9), three times in BALANCED from cold, then PERFORMANCE and BATTERY SAVER.
2. 15 minutes of play in BALANCED at Naho meadow and Le-Koro with the overlay on: the thermal status, the ladder's
   rung and the share of late frames over time.
3. The A/B views in the benchmark report at Naho meadow, Lake of Fire and Ta-Wahi Beach: what the draw order, the
   shadow pass and the pixel ratio cost on the phone.
4. A cold start: time to the island, and the overlay's stall count over the first minute.
5. A look at Po-Koro's sand at 10-30 m, Mount Ihu's steep rock, and the waterline at Onu-Wahi and Ga-Wahi.
