# Open-world optimisation — 0.39.0

Status: implemented on `overhaul/mata-nui-stylized`, 2026-12-20. Owner brief: "optimize the game before doing the
villages … reduce the file size without compromising graphical quality or performance … design for a broad range of
hardware, stable 30 FPS on lower-end devices where feasible."

> **No mobile frame rates are claimed in this document.** Every number below comes from headless Chromium with
> SwiftShader (a CPU rasteriser) on a Linux container, or from file sizes. SwiftShader timings say nothing about a
> Mali or Adreno GPU. The device-class and low-tier changes need a physical-device run (the in-game benchmark now
> exports JSON for that: see §6).

## 1. What already existed (kept, extended — not replaced)

The 10-phase perf overhaul (`production/perf-overhaul/PERF-CHECKPOINT.md`) had already built most of the classic
open-world architecture. The audit found it sound, so this pass extends it instead of adding parallel systems.

| Brief section | Existing system | Where |
|---|---|---|
| Visibility | per-tile bounding spheres + three.js frustum culling; props in a 64 m grid; ring blocks culled per block | terrainTiles.js, props.js |
| LOD | terrain quadtree (4 levels, 1140/510/195 m splits, 1.12x hysteresis); props LOD0/LOD1 instanced, merged LOD2 mid ring, merged LOD3 far ring, horizon ring; fade bands | terrainTiles.js, props.js |
| Streaming | terrain tile build budget 3 ms/frame nearest-first, pool of 48, freed after 180 frames; props ring blocks with build budgets; worlds loaded on demand as separate scripts | terrainTiles.js, props.js, loader.js |
| HLOD / distant scenery | horizon ring of merged far blocks; landmarks keep a far LOD; terrain far colour from a baked surface map + canopy map | props.js, horizon.js, terrainMaterial.js |
| Draw calls | InstancedMesh per model × LOD, merged per-block LOD2/LOD3, shared materials, draw order | props.js |
| Textures | ASTC 6x6 pack for ASTC GPUs, JPEG fallback; array texture for terrain layers | gpuTextures.js |
| Quality tiers | quality ladder (shadows → vegetation → effects → lod → falls → shader → resolution ×2 → framerate), battery/balanced/performance modes, thermal caps | perf/qualityLadder.js, perfManager.js |
| Validation | perf overlay, in-game benchmark with A/B toggles | perf/perfOverlay.js, perf/benchmark.js |

Collision, enemies and gameplay never depended on rendering visibility (ground.js reads the height field and
solids directly), and this pass keeps it that way.

## 2. Audit — the largest verified inefficiencies

Ranked by likely impact on a low-end tile GPU. Full reports were written to the session scratchpad (render, loading,
simulation); the findings that drove the changes:

1. **Package size.** The APK was 146.8 MB; the world scripts were 138.1 MB of it. Geometry in the kit and landmark
   GLBs was plain float32. Both texture packs shipped, though each device reads only one (27 MB never read on an ASTC
   phone).
2. **No boot-time device tier.** Every device started at rung 0 (full quality, 4x MSAA, PCF-soft shadows) and needed
   ≥14 s of bad frames to step down.
3. **Terrain fragment shader** had no cheap variant (up to ~20 array reads plus noise on the largest surface).
4. **A `discard` in every prop shader** (the dither fade), which disables early-Z / hidden-surface removal on Mali and
   Adreno for all opaque vegetation and rocks.
5. **Per-frame CPU work that does nothing**: the terrain quadtree re-walked every frame even standing still, with
   fresh arrays per split; body separation allocated an array and a closure every frame.
6. **Hidden world kept resident**: going back to the island from Onu-Koro only hid the underworld.
7. **Underworld ignored the quality ladder** (`setPerf(){}`); a newly entered world did not receive the levels
   already in force until the ladder stepped again.
8. **Instrumentation gaps**: the overlay and benchmark recorded no memory and had no machine-readable export.

## 3. Systems implemented

Each is small, reversible (one module flag, one build step or one guard), and unit-tested where it has logic.

### 3.1 Mesh packing (build) — `tools/meshpack.mjs`, `src/js/world/data/meshpack.js`
- (0.62.4: the kits only; the landmarks are packed exactly, 3.1b.) Every kit and landmark GLB is packed at build time with meshoptimizer's codecs (already a dependency; three.js
  already ships its decoder): index buffers with the triangle codec, float attributes with the exponential filter
  (positions 18 bits with a shared exponent per vertex, normals/tangents 14, UVs 18, colours 12), everything else
  lossless.
- The loader rebuilds the **original** GLB byte layout before parsing, so nothing downstream changes (same vertex
  count, same JSON, same accessors).
- Measured: `matanui.js` 36.46 → 26.84 MB (web dist). Max position error 0.96 mm, UV error 6e-5.
- Visual check: landmark shots before/after differ by 0.5–1.2 of 255 mean per pixel (JPEG noise level).
- **Limitations**: the decoded copy is the same size as before in RAM/VRAM (no quantised GPU attributes yet). The
  index codec may rotate a triangle's vertex order (same winding). Onu-Koro's geometry (already quantised) was
  measured at only −1.3 MB and was left as is.

### 3.1b Exact packing of the landmarks and Onu-Koro (0.62.4) — `tools/dracopack.mjs`, `src/js/world/meshDecoder.js`
- The landmarks' files hold whole steps of a grid already (positions 1/2048 m, normals 1/512, UVs 1/4096) and Onu-Koro's
  geometry is whole numbers. Both are now coded as those numbers with Draco: **nothing is rounded** (3.1 rounded positions
  by up to 4 mm, 8 mm far from a piece's middle). The build unpacks every file again and compares it corner by corner with
  its source (`sameTriangles`); a number off its grid stops it. Only triangles without any area are left out.
- Not shipped any more: UVs of materials that are painted over the world or plain (nothing read them), the normals and
  colours of `_solid` shapes (stood against, never drawn).
- Unpacked on up to four workers (`meshDecoder.js`; the decoder is a script of its own, `world/meshdec.js`) while the page
  makes the textures ready; on the page itself where it may have no worker. The kits stay with 3.1 (not on a grid).
- **Memory**: the packed and unpacked files are no longer kept once read (they were held as long as the island was); a
  landmark's normals are 16-bit directions (the lit shaders make them one long); and once a landmark's or a cave cell's
  numbers are on the GPU the page lets go of its own copy (`gpuOnly.js`). Both worlds are only ever let go whole and read
  again, never sent to the GPU a second time. What moves by its own numbers (the lift's rope) keeps them.
- Compare two builds with `tools/matanui/perfscenes.cjs`. Before and after: `production/perf-overhaul/0.62.4-size-and-memory.md`.

### 3.2 Half-resolution JPEG fallback in the APK — `tools/build-web.mjs` (`APK=1`)
- The Android build halves the landmark and Onu-Koro fallback JPEGs (mozjpeg q90, ≥256 px). ASTC GPUs (nearly all
  WebGL2 Android GPUs) never read them and keep full-quality textures; only a non-ASTC GPU sees the halved set.
- Measured: matanui-tex 28.69 → 15.18 MB, onu-tex 5.66 → 1.41 MB (dist, base64).
- **Limitation**: on a non-ASTC Android GPU, landmark textures are half resolution. The web build is unchanged.

### 3.3 Device class at boot — `src/js/perf/deviceClass.js`
- Reads the GPU name (a throwaway canvas, released at once), `navigator.deviceMemory` and `hardwareConcurrency`:
  - **low**: Mali-G31/G51/G52, T-series, Adreno < 613, PowerVR, ≤3 GB RAM, ≤4 cores (unless a high-end GPU);
  - **mid**: Mali-G57…G78/G610 (Tab S9 FE's Mali-G68 is mid), Adreno 613–639, unknown;
  - **high**: Adreno 640+/7xx, Mali-G710+/Immortalis, Xclipse, Apple, desktop GPUs.
- The class sets what cannot change after the renderer is made (MSAA, PCF vs PCF-soft) and the ladder's **starting
  rung** (high 0, mid 1, low 4). The ladder still steps both ways from there.
- The rung the ladder settles on is saved once it has held 60 s, and used as the next start.
- `?class=low|mid|high` forces a class (desktop testing). A software renderer (SwiftShader, llvmpipe: the headless
  tools) is always mid, so tool output does not depend on the core count of the machine that runs it.
- **Limitation**: GPU name tables age; an unknown GPU is treated as mid. Not validated on devices.

### 3.4 Low-tier shader variants (compile-time, `low` class only)
- **Props hard LOD** (`props.js setHardLod`): no dither `discard` in any prop shader; an instance switches LOD at the
  middle of its fade band instead of cross-dithering. Restores early-Z / HSR for every rock and tree. Cost: a visible
  LOD pop instead of a dither.
- **Terrain lite** (`terrainMaterial.js setTerrainLite`): the fine octave of the slow noise and of the strata dropped,
  one rock where two rocks meet (no fifth reading), surface relief to 40 m instead of 80 m. The materials, textures,
  anti-tiling, far colours and lighting stay. Separate program key.
- Mid and high classes compile exactly the shaders they did before.

### 3.5 Per-frame CPU
- Terrain quadtree: the walk is skipped while the viewer moved < 5 cm and the build queue is empty; the tiles the
  last walk went through are still stamped as used each frame (so tiles left behind age and are freed), and a frame
  that built or freed a tile always walks again (so new detail is shown at once). Per-level child arrays and the
  shown list are reused; no `[...tiles]` copy in the free pass. Regression tests:
  `tests/unit/world/terrain-tiles-still.test.mjs` (both bugs found while measuring this pass — detail not shown after
  standing still, and tiles left behind never freed — fail there without the fixes).
- Body separation: a reused array and a top-level helper (no array or closure per frame).

### 3.6 Memory: release the hidden world — `main.js crossWorld`
- On low-class or ≤4 GB devices, leaving Onu-Koro disposes the underworld's geometry and textures (and the loader's
  entry), so only one world is resident. Re-entering reloads it (a loading screen). Other devices keep the instant
  return. `underworld.dispose()` now also disposes its textures.
- Measured (headless, JS heap + array buffers after GC, island → Onu-Koro → island, twice): low class back on the
  island 510.8 then 511.1 MB (stable: no leak over repeated load/unload); mid class, both worlds kept, 609.2 then
  609.6 MB. About 47 MB above the first island visit stays resident on the low class (not yet traced: likely the
  browser's copy of the world script).

### 3.7 Quality ladder reach
- The underworld's `setPerf` scales the fine-cell reach by the lod rung (0.5–1). Lamp count is not changed: a change
  in the number of lights recompiles every lit program (a stall).
- A world entered later starts at the levels already in force.

### 3.8 Instrumentation
- Overlay: GPU name, device class, geometries/textures resident, JS heap.
- Benchmark: device class, why, MSAA, the ladder's start rung and memory in the header; **JSON export**
  (`format: bib-bench/1`) stored next to the text report and included in copy/share, so device results can be
  returned and compared.
- `perfscenes.cjs` and `landmarkshots.cjs` take `--query=class=low` to measure and picture the low tier headlessly.

## 4. Results (headless SwiftShader, 1170×540 — not device numbers)

### Package
| | 0.38.0 | 0.39.0 |
|---|---|---|
| APK | 146.8 MB | **126.5 MB** (−20.3 MB, −14%) |
| `matanui.js` in the APK (kits + landmarks, deflated) | 26.8 MB | 20.6 MB |
| `matanui-tex.js` (fallback JPEGs) in the APK | 22.6 MB | 12.0 MB |
| `onu-tex.js` in the APK | 4.5 MB | 1.1 MB |
| `matanui-gpu.js` (ASTC, read by ASTC GPUs) | 49.2 MB | 49.2 MB (unchanged: already GPU-compressed; not reduced, to keep quality) |

The APK is still over GitHub's 100 MB file limit, so the repository keeps the 0.37.0 APK and 0.39.0 is delivered
directly.

### Default tier (what a mid/high device and every headless tool draws): picture unchanged
`perfscenes.cjs`, 11 scenes, 0.38.0 vs 0.39.0: **identical** triangles, draw calls, programs (93), terrain tiles shown
and live, and resident island geometry in every scene (e.g. Ta-Wahi beach 536,502 tris / 264 calls; Kini-Nui platform
646,722 / 206). Landmark shots before/after differ by 0.1–1.2 of 255 per pixel (idle pose, leaves in the wind).

| | 0.38.0 | 0.39.0 |
|---|---|---|
| world load (headless, SwiftShader) | 5.1 s | 2.8–3.4 s |
| JS heap at the beach after GC | 137.6 MB | 129.7 MB |
| array buffers at the beach after GC | 341.4 MB | 327.5 MB |

(Load times are from a CPU rasteriser in a container and only show the direction: smaller scripts to parse and
inflate.)

### Low tier (`?class=low`)
Same scenery, same geometry counts within 1% (Ta-Wahi beach 536,396 tris / 263 calls; Le-Koro 618,007 / 181). The
low tier's savings are per-pixel GPU work that headless counts do not show: no 4x MSAA, PCF instead of PCF-soft
shadows, no `discard` in prop shaders (early-Z restored), the lite terrain shader, and a ladder that starts at the
lod rung instead of needing ~14 s of bad frames to get there. Picture: `production/qa/evidence/0.39.0-device-tier-mid-vs-low.jpg`
(left mid, right low; 0.7–1.7 of 255 mean difference). **Their effect on frame time is unmeasured until a device
run.**

## 5. Deliberately not done (and why)

| Item | Reason |
|---|---|
| Throttling combat enemies' AI by distance | they are near the player by design; combat timing must not change. `SimScheduler` stays ready for village NPCs (task #14). |
| Splitting shadow-only instances out of the colour pass | vertex-only cost; it would add shadow-pass draw calls. Measure on a device first. |
| Basis/KTX2 (UASTC/ETC1S) | basisu/toktx not installed; UASTC is 8 bpp vs ASTC 6x6's 3.56 bpp, ETC1S lowers quality. ASTC stays. |
| Halving landmark normal/colour maps | visible up close on giant landmarks. |
| Quantised GPU vertex attributes | needs every consumer (collision, kit parser, merged blocks) to read normalised ints; next step after 3.1. |
| BatchedMesh | three's BatchedMesh per-instance LOD needs r16x features and changes the props architecture; the merged rings already give per-block batching. |
| Loading without base64 (Android `shouldInterceptRequest`) | an Android host change; base64 costs RAM at load, not APK size. Next candidate for load-time memory. |

## 6. How to validate on a device

1. Install the APK, open the perf overlay: check the GPU name and the class it picked.
2. Run the benchmark from the overlay; use *Share* or *Copy*: the text report ends with a `--- JSON ---` block
   (device class, start rung, per-stop FPS/frame times, memory at end).
3. For an A/B of the tiers on one device: the class can be forced only in the web build (`?class=low`).

## 7. Research notes

No primary technical source describes Genshin Impact's mobile streaming or HLOD in detail. What is public: miHoYo's
Unity Dojo 2021 talk (separate mobile and PC rendering pipelines in a customised Unity; shadows and lighting tuned per
platform). The techniques used here — distance and screen-size LOD with hysteresis, merged far blocks (HLOD), a
quadtree terrain, a boot-time device tier feeding an adaptive ladder, compile-time shader variants per tier, mesh
quantisation/compression and per-GPU texture compression — are the standard ones of mobile open-world engines.

- https://www2.slideshare.net/UnityTechnologiesJapan/210617-unity-dojo20211mihoyozhenzhongyi
- https://nugglet.github.io/posts/2022/12/console_graphics_rendering_pipeline_genshin_impact
- https://threejs.org/examples/webgl_batch_lod_bvh.html
- https://discourse.threejs.org/t/lod-instancing/20524
- https://meshoptimizer.org/ (EXT_meshopt_compression codecs)

## Device follow-up: Galaxy Tab S9 FE (Mali-G68), 0.39.1-0.39.3

**Measured on the device (the owner's runs; no other Android numbers exist):**

- 0.39.0: 8-13 FPS everywhere. 0.39.1 (no hardware layer on the WebView; G57/G68 in the low class): 10-26 FPS.
- 0.39.2's benchmark, A/B at Naho Meadow (one fixed view, 1974x1234): base 123.3 ms a frame; **with the terrain
  hidden 16.6 ms (60 FPS)**; at pixel ratio 1.0 63.6 ms. The horizon ring, far ring, props, structures, landmarks, water
  and the shadow pass were each within 3 ms. The cost was the ground's pixels, not triangles or draw calls.

**Why (Arm Mali Offline Compiler 2025.1, Mali-G68 target, the shader as three.js compiles it for the low class):** the
ground's fragment shader needed more registers than a thread has. It spilled 342 bytes to memory plus a 106-byte local
array (the materials' readings in a loop), at 64-230 load/store cycles a pixel
(`production/qa/evidence/0.39.3-terrain-shader-malioc-g68.txt`). No other fragment shader of the island spills.

**0.39.3 (low class only; mid and high unchanged):** the ground shader defaults to half precision. World position, texture
coordinates, the noise hashes, the grids' origins, three's depth unpacking and the shadow lookups stay full precision
(`MN_HP`, `LITE_HIGHP`). Each material is read once from above and once from the side at explicit mip levels, without the
anti-tiling readings (`mnLiteOf`). malioc: no spilling, 10-11 load/store and 17-35 arithmetic cycles a pixel. The
picture differs from 0.39.2's low class by 1.4-4.3 of 255 (`0.39.3-terrain-lite-before-after.jpg`; the software
renderer computes in full precision, so half-precision artefacts can only be judged on the device). The benchmark's
`oldground` A/B puts the 0.39.2 shader back for one stop, so the device run measures the change itself.

**0.39.3 measured on the Tab S9 FE (the owner's benchmark):** Naho Meadow's fixed view 24.4 ms (41 FPS); with the
0.39.2 ground shader put back (`oldground`) 128.2 ms. The route: 42-60 FPS at most stops (0.39.2: 6-14), Naho Falls pool
32, Le-Koro 32, Fau Swamp 19-23 (1.4 M triangles, 335 k in the shadow pass: the densest stop by far). Arrival stalls of
0.3-1.6 s remain where the benchmark teleports. 0.39.4 moves the benchmark's A/B stop to Fau Swamp.

### 0.39.4 device results and 0.39.5

The 0.39.4 A/B at Fau Swamp (Tab S9 FE): base 52.7 ms; the props off -28.4 ms (1467k -> 323k triangles, the shadow
pass 443k -> 5k), the shadow pass off -19.0, one pixel per CSS pixel -17.6, the terrain -10.1. Horde on the same
tablet: about 100k triangles and 23-32 calls, CPU 4-5 ms, yet 37 ms a frame, bound by the GPU.

0.39.5, the low class only unless said:
- the sun's shadow filter: three r170's PCF reads the shadow map 17 times on every pixel that receives a shadow; now
  4 reads blended bilinearly (perf/lowShaders.js). The arena, headless: 166 -> 108 ms a frame; Mali-G68 floor shader
  texture cycles 6.0 -> 2.75.
- point sprites capped on screen on every class (the arena dust 48 px, hit sparks 160 px): a mote passing the camera
  was blended over much of the screen.
- props: each tree's and rock's middle level handed to the merged rings sooner, and shadow casters within 50 m
  (CONFIG.matanui.props.low).
- every class: the far forest sheet less spiky and less faceted, no crown pattern down steep forest edges (the
  owner: "the far trees appear like blobs with lines on them").

Evidence: production/qa/evidence/0.39.5-*. No device frame rate is claimed for 0.39.5 until the owner's run.


## 0.39.6: the 60 FPS cap, the arena benchmark

**The owner's request:** "60 fps should be the cap and 30 should be the bare minimum".

### Frame rate

Every mode is now capped at 60 FPS. Before, BATTERY SAVER paced at 30, BALANCED at 40 (30 on a 60 Hz display) and PERFORMANCE at 60.

- **The floor is 30.** The ladder's last rung and the heat caps (30, or 40 where it paces evenly) still lower it.
- **The drop** (`perf/perfManager.js`, `CONFIG.perf.drop`; BALANCED and BATTERY SAVER):
  - It acts on a ladder window whose late frames average over 22 ms (under about 45 FPS, so 60 is out of reach).
  - It locks the pacer to a steady 30 (every 2nd refresh) and keeps the quality. It does not strip rungs chasing a 60 the phone cannot hold.
  - After 15 s steady it tries 60 again. A try that fails within 10 s doubles the wait, up to 120 s.
  - A near miss (mean under 22 ms) is still left to the quality ladder.
- **PERFORMANCE** never locks: every frame is shown as soon as it is ready (30–60). It steps quality instead.
- **Why not a bare 60 cap everywhere:** on the Tab S9 FE, Horde and the heavier island stops cost 25–40 ms a frame. Unlocked, frames alternate 16.7 and 33.3 ms (visible judder), the phone heats sooner, and the ladder would give up shadows and resolution for a rate it cannot reach.

### The arena benchmark

The pause menu's BENCHMARK now also runs in Horde (`CONFIG.perf.benchArena`, about 62 s):

- one camera turn round the fight;
- then the same view with one thing off at a time: `hud`, `hudfx` (the HUD's filters and endless animations), `fighters`, `enemies`, `arena` (colosseum, desert, mesas), `sky`, `dust`, `shadowpass`, `pixel1`, `hwlayer`.

The player takes no damage while it runs.

**Headless SwiftShader, relative only, two runs:**

| Hidden | ms saved | Note |
|---|---|---|
| `arena` | 47–53 | 90k of the frame's 103k triangles |
| `enemies` | 11–20 | |
| everything else | within the ±15 ms run-to-run noise | |

The device run decides.

**HUD:** the special, OVERFLOW and GALAXY button rings now repaint in 5-degree steps (`--fill` quantised to 1/72), not 1/200.

## 0.40.0: the compact Onu-Koro

The underworld is drawn compact (`design/mata-nui/ONU_KORO_UNDERWORLD.md`, "The compact cavern").

| | 0.39.6 | 0.40.0 |
|---|---|---|
| `dist/world/onu.js` | 32.2 MB | 26.8 MB |
| Onu geometry (`geo.bin`, raw) | 34 MB | 28.7 MB |
| Tunnel triangles | 331k | 182k |
| APK | 126.5 MB | 122.5 MB |

Headless frame counts in the cavern (evidence 350): 57–118 draw calls, 240k–478k triangles, no shadow pass. Not an FPS claim: the device run decides.

## 0.48.0: culling, streaming, one mode at a time

What the owner asked for by name, what was there, what is new. All numbers: headless SwiftShader. They count work and memory;
they are not frame rates, and no phone has been measured.

| | Before 0.48.0 | 0.48.0 |
|---|---|---|
| Frustum culling | terrain, props, water by squares; a landmark's copies all or none | each copy of a hut, wall or cliff on its own; sea and falls too |
| Occlusion culling | none | what the hills hide is not drawn (`occlusion.js`) |
| Distance culling | props, grass, some landmarks | unchanged, plus small landmarks' own `far` |
| Asset streaming | terrain tiles, props' blocks; whole worlds as files | landmarks' and villages' pictures too (`textureStream.js`) |
| LOD / HLOD | three levels, merged rings, far-forest sheet | levels chosen per copy |

### Occlusion (`occlusion.js`)
A ray fan of 192 directions reads the lowest ground in each 12 m cell (24 m past 500 m) and keeps the skyline at each distance.
A thing whose top lies under the skyline across its whole width is left out. It errs to drawing: lowest heights, a margin, a ray
more each side. It is read again when the camera has moved half a metre. The sun's shadow pass draws only what can reach its 30 m box.

| View | Triangles before | after | Draw calls before | after |
|---|---|---|---|---|
| Kini Nui, river mouth | 1,437,133 | 613,891 | 439 | 199 |
| Naho Falls, near | 713,537 | 313,340 | 351 | 149 |
| Le-Koro | 792,907 | 243,922 | 293 | 110 |
| Ga-Koro | 786,282 | 325,984 | 285 | 154 |
| Po shore | 784,733 | 380,434 | 365 | 184 |
| Mount Ihu | 740,129 | 371,174 | 353 | 177 |
| Ta-Koro | 498,393 | 342,611 | 193 | 157 |
| River below Kini Nui | 1,390,863 | 1,098,934 | 300 | 233 |

The pictures are the same as without it (`tools/matanui/drawshare.cjs`: no pixel differs).

### Streaming
A landmark's pictures are kept in two pieces: levels of 128 texels and under are always in memory; the rest is a file each
(`world/lm/<hash>.js`, 239 of them) read as he comes near and let go behind him. The line is drawn where a texel of the small one
is a pixel or less, so nothing changes on the screen when the other arrives. One file at a time, decoded off the main thread; one
made into a texture a frame. Same pictures share a file. Held at once: 10-23 MB, of about 70 MB. Entering waits for them.
`tools/matanui/movecheck.cjs` flies between villages at 14 m a step and compares each step with everything drawn: no step
differed but the first of two flights, where the camera is put down in a village without the loading screen.

### One mode at a time (`modeAssets.js`)
GPU memory in MB (`tools/matanui/modecheck.cjs`):

| | Textures before | after | Geometry before | after |
|---|---|---|---|---|
| Island | 249.4 | 85.1 | 73.1 | 64.8 |
| Horde, after the island | 249.4 | 37.6 | 73.1 | 2.8 |
| VS, after the island | 249.4 | 63.2 | 73.1 | 5.4 |

On the island the arenas, the Bohrok, Sidorak and the fighters not chosen leave the GPU (their files stay in the page's memory, some
tens of MB, so a fight starts at once); the fighters' three reflection maps stay. In a fight the island and Onu-Koro are let go whole. The price: going
back to the island is a full load again, not the quick return it was.

### Out of the package
Models nothing places (30 of them: `tools/kitprune.mjs`, at build time; a test holds that every placed one is in) and two pictures no
material used. Small: culling and streaming make the game lighter to run, not smaller to download.

## 0.49.0: the shadow map kept, arrivals spread out

The owner's 0.48.0 benchmark (Tab S9 FE) named the shadow pass as the second cost at Fau Swamp (11.9 ms of 32) and counted 300 stalls
over 50 ms on its route, the longest 1.4 s. Numbers below are from the headless browser: triangles and pictures, not device frame times.

### The shadow map kept (`perf/shadowCache.js`)
What stands still is drawn into a map of its own and kept; each time, that map is copied and only the fighters are drawn over it. The next
one is drawn a slice at a time for where he is heading. Triangles in a shadow pass: 457-486 thousand before; now a median of 30 thousand
standing, 38-43 thousand running, about 90 thousand at worst. `tools/matanui/shadowcheck.cjs` compares with nothing kept: at most 1,020
of 256,000 pixels differ. A fighter's own shadow is now drawn every frame on the island: at the tablet's step it was drawn every other
frame, and trailed him by up to 23 cm on the frames between - part of the shaking the owner saw.

### Arrivals
The streamed rings of props are merged into arrays that grow, not into many small ones thrown away, and a picture's head is decoded off the
main thread. Arriving at Le-Koro, headless: 1,066 ms before, 364 ms after.

### Tried and dropped
Evening out the time step between frames, against the shaking: measured, it made the motion less even.

## 0.50.0: full quality further out

The owner's request: what the camera sees should be drawn at its best much further away.

| What | Until 0.49 | 0.50 |
|---|---|---|
| Ground and cliff pictures (steep ground) | fade 80-145 m | fade 220-420 m, drawn 2.8x larger past 110-230 m (`MN_FAR_TILE`) |
| The same on flat ground (`MN_FLAT`) | fade 80-145 m | fade 99-189 m |
| Finest ground mesh | 195 m | 270 m |
| Cliff pieces, whole / middle level | 50 / 140 m | 110 / 300 m |
| Landmarks | 90 / 330 m | 160 / 560 m |
| Villages, whole / masses | 220 / 560 m | 330 / 800 m |
| Rocks (low class), middle level at most | 160 m | 240 m |
| Rock and landmark pictures at half size | phones reporting 4 GB or less (a 6 GB tablet reports 4) | 2 GB or less |

Trees: the detailed levels at 1.5x the distance cost half a million triangles in Le-Wahi, so on the low class their
distances are as they were. Their simplest level was mended instead, at the same triangle count: the leaf clusters it keeps are
spread evenly, grown to cover what the whole crown did and drawn into their own lobes (`stylized_flora.py`, `mass`), and
the merged rings take the near crowns' grading, ground hue and sun tint (`props.js` ringMaterial). Middle and high classes
have both.

Triangles a frame, low class, headless (0.49 -> 0.50): Le-Wahi cliff 168k -> 174k, Ga-Koro meadow 365k -> 510k, Ta-Wahi
179k -> 190k, Le-Wahi beach 575k -> 590k, Po-Wahi 235k -> 279k. Not measured on a device.

## 0.51.0: the Horde's jitter, the free camera, Le-Koro's spiral, small plants popping up

The owner's five points on 0.50.0, with the arena benchmark of the Galaxy Tab S9 FE.

- **Horde jitter.** The device's own A/B: 29.8 ms a frame, 16.6 with the HUD's endless animations off. They changed
  `background-position`, `box-shadow` and `filter`, so a ready button or a full bar was painted again on every frame. They
  now only change `transform` and `opacity` (style.css; a unit test holds every endless animation to that). In headless
  Chromium, with everything ready, 3 s: 930 raster tasks and 1067 ms before, 47 and 25 ms after. The tablet's own number
  is to be measured by the owner's next benchmark.
- **The camera** (`src/js/cameraOrbit.js`). The drag now also turns it up and down (from over his head to 35 degrees above
  the horizon); after a drag it stays where it was put for 2.5 s. In the open worlds the arm itself is what must be clear
  (`cameraClear`): a deck over his head is a ceiling now, no longer a floor to be lifted onto. Under a low ceiling the arm
  goes down before it gets shorter, and it swings clear of a trunk or a wall on its side.
- **Le-Koro's spiral.** The great tree's solid kept the outline of its roots up to its crown, across the stair's foot. Its
  solids now follow the trunk to 40 m (06_scatter.py `carrier`). `walkcheck.mjs` knows the trees at a site: on the 0.50.0
  island it now reports the stair blocked. In the game Toaku, Super Tahu and the Dreadnought walk it up and down.
- **Popping up in front of him.** With the processor slowed six times nothing that should have been drawn was late: what
  popped was meant to. (1) The see-through hid a bush at his heels and gave it back before the camera: only what stands
  over his head's height goes now. (2) Ferns all began at one line, 35 m on the tablet: they now thin out from 54 to
  104 m. (3) Small plants begin at 90 m per metre of their size, not 50. (4) Grass and far ferns grow from nothing instead
  of from a quarter of their height. (5) The ladder's lowest quality is 0.8, not 0.55. Drawn at four places: +0.2 to
  +3.5% triangles, +1 to +6% draw calls.

## 0.52.0: the package
Ta-Koro's city went in and the package went down: APK 132 MB (0.51.0), 125 MB (0.52.0). An audit of what is bundled found every picture
named by a piece and every piece placed; what was left to take out:
- the city's masonry shares four pictures over all its pieces (`tools/landmarks/ta_masonry.py`), in place of a baked pair for each;
- `tools/repack.mjs`, undone by `src/js/world/data/repack.js`, both lossless: long repeats in the models (a coarser level uses the finest's own
  vertices, further back than deflate sees), and the horizon (`sky.bin`) as differences from its neighbours, 1.3 MB to 0.7 MB;
- six kits nothing drew, out of the repository (`ta`, `ga`, `ko`, `le`, `koro_ta`, `koro_le`; `tools/matanui/kits/` makes them again). They were
  never in the package.
Tried and left: LZMA in place of deflate (15-20% smaller models, but its decoder would lengthen the loading), a stronger deflate (1-2%), the
ASTC blocks' bytes regrouped (2%).

## 0.53.0: the package
APK 139 MB (0.52.0: 125 MB). The 14 MB are the models of Ko-Koro and Po-Koro (87 new pieces; the landmarks' and kits' models 112 to 158 MB
before packing). Onu-Koro and its caves, drawn new, stayed at 24 MB. Every model in the package is placed on the island. The heaviest place to
stand is Le-Koro (1.09 million triangles, 242 draw calls in the smoke test), as before; the caves stay under 400 thousand and 130.
No frame rate is given here: none has been measured on a tablet or a phone for this version.
