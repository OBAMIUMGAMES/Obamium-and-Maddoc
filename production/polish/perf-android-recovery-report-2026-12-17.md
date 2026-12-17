# MATA NUI REBORN: Android performance recovery report (2026-12-17)

Verdict: **COMPLETE**: performance profile generated and saved here. This is a profile and a set of desktop-verified changes. It is **not**
evidence that any frame-rate target is met. No Android device was available, so **no FPS claim is made** (see section 1).

| | |
|---|---|
| Branch | `godot/mata-nui-reborn` (starting reference `6622878`) |
| Repository named in the brief | `OBAMIUMGAMES/TOAKU-THE-GAME`. This session's repository scope is `obamiumgames/obamium-and-maddoc`. Branch name and commit `6622878` match, so I treated it as the same (renamed) repository and touched no other repository. Please confirm. |
| Reference device | Samsung Galaxy Tab S9 FE (Mali-G68), Forward Mobile. Never measured by me. |
| Evidence class | Desktop software GL (llvmpipe) under xvfb: draw/primitive/material counts are exact, **times are not mobile numbers**, pixel diffs are exact. |
| Companion reports | `perf-android-architecture-audit-2026-12-17.md`, `perf-android-shader-audit-2026-12-17.md`, `perf-android-asset-integrity-2026-12-17.md`, `perf-android-tooling-2026-12-17.md` |

---------------------------------------------------------------------------------------------------------------------------------
## 0. Summary

1. **The "4148 x 2592" figure is a telemetry bug, not supersampling** (verified by reproduction, section 2). The tablet really rendered
   2304 x 1440 (3.32 MP). The old overlay read `Viewport.get_texture().get_size()`, which for the root viewport is the window size times
   the `canvas_items` stretch factor (x1.8). The same number fed the old "0.66 MP test", which therefore rendered about **0.20 MP**, not 0.66.
2. The device data, re-read with the true sizes: Le-Wahi 1 FPS at 3.32 MP versus 11 FPS at about 0.20 MP. A two-point fit gives roughly
   37 ms that does not depend on resolution plus roughly 260 ms per megapixel. **The scene is fragment-bound with a notable fixed part.**
   Draw and primitive counts are not the cost. The fit uses two points and mixes P95 with mean figures, so it is indicative only.
3. The overlay's "terrain 88-108 sectors" and "water 82k tris" are **resident (loaded) counts**, not rendered ones (section 5). Rendered terrain
   is about a quarter of the loaded sectors; the 82k is arithmetic over seven always-visible sea rings (the 220 km ring alone is 52k of them).
4. **Implemented** (section 4): correct resolution handling and fixed MP presets; release-safe telemetry (GPU/CPU/memory/loaded-vs-visible);
   18 independent diagnostic switches; six benchmark suites with CSV/JSON/clipboard/logcat export; an optional, off-by-default adaptive
   resolution; terrain-shader work pruning (pixel-identical); a foliage material bug fix; VRAM compression plus mipmaps for 31 textures
   (computed GPU footprint 132.5 MB to 37.3 MB, look verified); far-sea shader early-outs (pixel-identical); a physics catch-up cap.
5. **What this does not establish**: that the Tab S9 FE reaches 30 FPS. The measured gap at the old test point was about 10x at equal pixel
   count (section 6.1), and none of the optimizations has a device time yet. Closing the gap needs the owner's diagnostic APK results first.
6. Two APKs are delivered for owner A/B (Compatibility and Forward Mobile, **different package ids so both can be installed**): section 3.

---------------------------------------------------------------------------------------------------------------------------------
## 1. Inputs and budgets (perf-profile phases 0-2)

Resolved config: `automation: collaborative`, `workflow: minimal`, `performance.enforce: warn`.

| Input | Status |
|---|---|
| Owner device results (5 biomes, 5 screenshots) | FOUND (in the brief) |
| Source: `reborn/` scripts and shaders, `project.godot`, export script | FOUND |
| `performance.target_framerate`, `frame_budget_ms`, `draw_call_limit`, `memory_ceiling_mb` in `project.yaml` | **ABSENT** |
| Device profiler traces (Perfetto, Streamline, `malioc`, `dumpsys SurfaceFlinger`) | **ABSENT** (no device in this environment) |
| Prior foliage benchmark (`6622878`) | FOUND |

| Metric | Budget | Current | Status |
|---|---|---|---|
| Frame time | none committed (brief target: 30+ FPS on Tab S9 FE, 60 on S24, "where achievable") | no device time | **NOT ASSESSED** |
| Memory | none committed | resident/texture numbers are desktop or computed only | **NOT ASSESSED** |
| Draw calls | none committed | desktop exact counts only (section 4.8) | **NOT ASSESSED** |
| Load time | none committed | not measured | **NOT ASSESSED** |

The brief's targets are targets, not committed config; I did not write budgets into `project.yaml`. `/project-settings performance.target_framerate=30`
and the other three keys would make the next profile assessable.

---------------------------------------------------------------------------------------------------------------------------------
## 2. The resolution bug (brief section 3)

Audit result:

| Item | Finding |
|---|---|
| Project stretch | `canvas_items`, aspect `expand`, base 1280 x 720 (`project.godot`). |
| Root `Viewport.get_texture().get_size()` | window size x stretch factor. Reproduced on desktop: window 2304 x 1440 reads back as **4148 x 2592**. |
| What the GPU renders | the window size (physical pixels) times `scaling_3d_scale`. 2304 x 1440 = 3.32 MP at scale 1.0. No supersampling, no duplicate viewport scaling. MSAA 0. |
| Old "0.66 MP test" | derived its scale from the inflated size, so it rendered about 0.20 MP at 2304 x 1440 (the true 0.66 MP scale there is about 0.446). The overlay printed 1027 x 642. |
| HUD and menus | canvas items: drawn at window resolution, so they stay sharp at any 3D scale. |
| Memory counter 0.0 MiB | `Performance.MEMORY_STATIC` is 0 in release exports. Replaced by `RenderingServer.get_rendering_info(TEXTURE/BUFFER/VIDEO_MEM_USED)`, `OS.get_memory_info()` and `/proc/self/status` (`VmRSS`). |

Fix (`perf/render_scale.gd`, `RebornRenderScale`): fixed internal-resolution presets **0.66 / 1.0 / 1.6 / 2.3 / 3.3 MP** that keep the device aspect
ratio, scale clamped to 0.25-1.0 (never supersamples, never exceeds the display), HUD untouched, choice saved in `user://reborn_render.cfg`. The
MENU "Scale" button cycles the presets. The default is **1.0 MP and is provisional**: it is a guess until the device sweep exists.

Adaptive 3D resolution (`perf/adaptive_scale.gd`) exists but is **off by default**, per the brief ("only after fixed-resolution benchmarks"). Rules: step down
when P95 stays above 36 ms for 2 s, step up when P95 stays under 27 ms for 6 s (hysteresis), floor 0.66 MP, ceiling the chosen preset, never supersamples.
Its thresholds are reasoned, not tuned on a device.

Notes from the tooling research (UNVERIFIED on a device): FSR 1/2 are Forward+ only, so on Forward Mobile the only resolution lever is bilinear
`scaling_3d_scale`; scaling below 1.0 also removes Mobile's blit-subpass merge.

---------------------------------------------------------------------------------------------------------------------------------
## 3. Owner runbook: the two diagnostic APKs

Files: `Mata-Nui-Reborn-compat.apk` (Compatibility / GLES3, package `com.obamium.mnr.reborn.compat`) and `Mata-Nui-Reborn-mobile.apk`
(Forward Mobile / Vulkan, package `com.obamium.mnr.reborn.mobile`). Same scenes, same code, same defaults; only the renderer differs.
Version `0.1.1-reborn-diag` (versionCode 2); the overlay header line and every exported row carry the build id (`<git sha>-<variant>`).
They are signed with the existing local test key, so they update the earlier 0.1.0 test APKs if those are installed.

| APK | Build id | Size | sha256 |
|---|---|---|---|
| `Mata-Nui-Reborn-compat.apk` | `8eb399b-compat` | 160,325,405 B | `accae7150f3c8193bf7a38e5ae66d5c184ad96e8a0328da13d31466dec50177b` |
| `Mata-Nui-Reborn-mobile.apk` | `8eb399b-mobile` | 160,325,405 B | `d579a3c1aea836794094903e8744f3c1e94e7116a2b0e8175d5276583167fce2` |

Export logs had no `SCRIPT ERROR` or `ERROR:` lines; `apksigner verify` passed (v2, v3 schemes), 16 KB-aligned, `arm64-v8a` only; the compiled project settings in each APK
name the expected renderer. The keystore and other secrets are not in the APK (checked). **The APK grew by about 12.6 MB (147.8 to 160.3 MB) compared with the earlier
0.1.0 test APKs**: VRAM-compressed textures with a full mip chain are larger on disk than the lossless-compressed originals even though they take 3.55x less GPU memory
(section 4.6). If install size matters, that is the trade.

1. Install one APK, open it, travel to a site from the map (or use the DIAG suites below, which travel by themselves).
2. Top bar **PERF**: overlay with display size, 3D size and MP, FPS, mean/P95/P99/max, CPU main/physics/render ms, **GPU ms (Forward Mobile only;
   n/a on Compatibility)**, draws, primitives, texture/buffer/video memory, RSS and free memory, thermal status, and terrain/water **loaded vs in view**.
3. MENU **Scale** cycles 0.66 / 1.0 / 1.6 / 2.3 / 3.3 MP. Run the same site at each preset (this is the resolution-independent versus
   resolution-dependent split).
4. Top bar **DIAG** opens the panel:
   - 18 independent switches (ON is the production state): terrain geometry, far terrain layer, terrain material (flat shader, same vertices and lights),
     sea water, rivers/falls/foam, lava, lights, mists, shadows, vegetation, vegetation material, vegetation wind, hero, enemies, enemy AI, physics,
     atmosphere, post (tonemap). Buttons ALL ON / ALL OFF, MSAA 3D, ADAPTIVE RES.
   - Suites: **Sites** (10 biome fixed cameras), **Resolution sweep** (4 key sites x 5 presets), **Isolate** (this site, one subsystem removed at a time),
     **Build-up** (empty world, subsystems added in order), **Walk route** (4 sites, 30 s fixed-yaw walk), **Full set** (long).
   - TABLE shows the rows; **COPY RESULTS** puts CSV on the clipboard. After every suite the results are copied automatically and also written to
     `user://bench/<run>.csv` and `.json` (and Downloads where the OS allows). **Paste the clipboard into the chat.**
5. Optional, with a USB cable: `adb logcat -s godot | grep BENCH_ROW` (one JSON row per step), and
   `adb shell dumpsys SurfaceFlinger --timestats` (see the tooling report, part B, for the ranked list and the Mali offline compiler / Streamline notes).
6. Do the A/B: run **Sites** and **Resolution sweep** on the Compatibility APK, then on the Mobile APK, at the same temperature (let the tablet cool first;
   the rows carry a thermal status where the OS reports one). Run **Isolate** at Ta-Wahi (Lake of Fire rim) and Le-Wahi (Lake Kanae shore).

Each row records: site, switches state, internal and display size, preset, fps and frame percentiles, main/physics/render/GPU ms, draws, primitives,
objects, memory, terrain loaded/visible and water loaded/visible triangles, thermal, settle time (the time the world needed to finish streaming
before measuring), build id, renderer, device info.

---------------------------------------------------------------------------------------------------------------------------------
## 4. What was changed, and the evidence

All commits are on `godot/mata-nui-reborn`, logically separate and individually revertable.

| # | Commit | Change | Evidence | Measured on a device? |
|---|---|---|---|---|
| 4.1 | `77aed5f` | Real internal resolution, MP presets, release-safe telemetry (`perf/render_scale.gd`, `perf/perf_probe.gd`, overlay, view stats) | `tests/reborn/perf_probe_test.gd` | n/a (instrumentation) |
| 4.2 | `7513693` | 18 diagnostic switches, benchmark runner, export, DIAG panel, adaptive scale (off), flat-terrain diagnostic shader; `Engine.max_physics_steps_per_frame = 3` | `tests/reborn/diag_bench_test.gd`, `and_diag_ui/` (5 screenshots) | no |
| 4.3 | `6f1eeed` | The four audit reports | this folder | n/a |
| 4.4 | `ecdac30` | Terrain fragment: colour assembly gated by region weight (T1) and canopy early-out (T2) | `and_t1_pixel_diff.txt`: bit-identical in 10/11 views | no (saving is an estimate) |
| 4.5 | `c47f48f` | Foliage meshes keep their own surface materials (Ko twig shrubs, Ga pachira were drawn with the bark material) | `surface_audit.gd` 2/76 offending kinds before, 0 after; `and_mat_*` renders | no |
| 4.6 | `73d8829` | VRAM compression (ETC2 on Android) plus mipmaps for 31 foliage/bark/leaf-card/impostor textures, with the colour under transparent texels bled | `and_tex_compress.txt`, `and_tex_compare/*_before_after.png` | no |
| 4.7 | `8936580` | Water surface: far-sea wave normals and foam noise skipped where they cannot show | `and_w1_pixel_diff.txt` | no |
| 4.10 | `8eb399b` | Build id in the overlay and exported rows; the export script stamps it and sets the diagnostic version (0.1.1-reborn-diag, versionCode 2) | APK badging and compiled settings checked (section 3) | n/a |
| 4.11 | `9c42ae6` | Two brittle test checks fixed (no product change) | section 9 | n/a |

### 4.1 Instrumentation notes

* CPU main / physics / render-thread times come from `Performance` monitors and the process timers; **GPU ms uses `viewport_get_measured_render_time_gpu`**, which
  works through Vulkan timestamp queries on Forward Mobile and is expected to read 0 on Compatibility on Android (shown as "n/a", not zero). UNVERIFIED on the device.
* Thermal status uses the OS API where Godot exposes it; **unverified on this device**, shown "n/a" when it is not available.
* "Loaded / in view / rendered" are separate numbers: loaded = resident meshes; in view = inside the camera frustum (the same test the renderer uses);
  rendered = draws and primitives from the renderer's own counters.

### 4.4 Terrain shader T1 + T2

The terrain fragment computed all six biome colour terms and then weight-averaged them. T1 skips a term when its weight is zero; T2 returns early in the canopy
function where the result is multiplied by zero. Result: pixel-identical in 10 of 11 fixed views (`--fixed-fps 30` makes `TIME` deterministic; the noise floor was
measured first: only `ga_naho` has a small animated region, x 652-686, y 353-375, which also differs between two unmodified runs). The ALU saving (the audit estimated the
fragment at about 6.4k scalar operations per pixel, plus or minus 35 %) is **an estimate**; confirm with the Mali offline compiler or the DIAG "terrain material" switch.

### 4.5 Foliage material bug

`scatter.gd` applied the first surface's material to the whole MultiMesh, so multi-surface meshes lost their second surface. Fixed in `_load_kind`. This **changes the
look**, deliberately and for the better (Ko twig shrubs regain needles; Ga pachira regains leaves) and may add some foliage fragments in Ko and Ga.

### 4.6 Texture compression and mipmaps

* `compress/mode` 0 (lossless, uncompressed on the GPU) to 2 (VRAM) and `mipmaps/generate` false to true on 31 imports. Normal maps use `compress/normal_map=2` (disabled) because the shaders read `.rgb`.
* **A mip chain alone caused thin dark lines along every leaf-card border.** Bisected: the exporter left near-black RGB under alpha 0 (ceiba about 6/255, gelmi about 9/255) and Godot averages RGBA without
  premultiplying, so edge texels at coarse mips kept their alpha but half their colour black. It is not an ETC2 artefact (lossless plus mips shows the same lines). Fixed by bleeding the nearest visible texel's
  colour into the transparent texels of the 10 leaf PNGs with `tools/reborn/props/bleed_alpha_rgb.py`, which refuses to write if any visible texel or alpha value would change. The impostor atlases also have near-black
  colour under alpha 0 but already shipped with mips; I did not change them.
* Computed GPU footprint if all 31 are resident: **132.5 MB to 37.3 MB (x3.55)**. Le-Wahi holds a subset at a time.
* Look: draws, triangles, props and sectors identical in 7 Le-Wahi views; mean absolute difference per channel 2.2 to 8.1 out of 255, which is the removal of the old minification speckle (the foliage is smoother, bark and
  buttresses are preserved). Alpha-scissor coverage is preserved by the mips (ceiba 0.450 to 0.480, gelmi 0.190 to 0.204, palmate 0.390 to 0.412).
* The texture bandwidth gain is **unmeasured**.

### 4.7 Water early-outs

`water_surface.gdshader` skipped four wave terms and two normal taps where the normal fade is already zero (beyond 700 m), and the foam noise where no foam term can be non-zero. Bit-identical in 4 of 6 views; `ga_naho` differs only in the
known animated noise box; `po_basin` differs in 2 pixels by 1/255. Saving is an estimate.

### 4.8 Desktop counts (exact), before versus after

Draws, primitives, props and sector counts were identical to the `6622878` baseline in every view that was re-rendered for items 4.4, 4.6 and 4.7. Item 4.5 deliberately changes the foliage surfaces of two kinds. These counts are the
quantities that did **not** explain the device result (the device's Le-Wahi native and 0.20 MP runs had identical draws and primitives and a 10x different frame time), so unchanged counts are expected and are not a performance claim.

### 4.9 Physics catch-up cap

`Engine.max_physics_steps_per_frame = 3` (default 8). At 1-3 FPS the engine ran up to eight physics ticks per rendered frame, and each tick re-seeks three skinned animation players, which inflates the resolution-independent
cost exactly when the frame rate is lowest. **The cap is reasoned from the code, not measured.** At sustained 30+ FPS it has no effect. At very low frame rates game time runs slower instead of catching up.

---------------------------------------------------------------------------------------------------------------------------------
## 5. Audits (briefs 6-11): findings and status

| Brief | Question | Finding | Status |
|---|---|---|---|
| 6 | Why 88-108 sectors | It is the LOADED count: a 1500 m disc around the camera with no camera awareness (`load_radius 1500`, sector 256 m). About 25-30 sectors are rendered, one draw each, plus an island-wide far layer (30k triangles) that the overlay did not count. LODs: 34.8k / 9.2k / 2.6k / 768 / 256 triangles. | Counted separately now. Camera-aware chunking, prioritized streaming and unload are **not implemented**; ranked proposal P6/P10 below. |
| 7 | Why 82k water triangles everywhere | Seven sea rings always contain the camera, so all pass culling; the 220 km ring alone is 52,338 of 78,634 ring triangles. Vertex and binning cost only. | Explained; far-fragment work trimmed (4.7); the ring replacement (P9) is **not implemented** (it is not pixel-identical because vertex wave displacement moves with tessellation). |
| 8 | Vegetation | Shadows: nothing in the world casts shadows (no foliage shadow casters). Foliage textures were lossless with no mips (fixed, 4.6). Surface material bug fixed (4.5). Conservative AABB kept. Rejected 32/64 m cells not repeated. | Partly done. Overdraw per card and LOD-transition cost are **not measured** (need the device). |
| 9 | Materials/shaders | Terrain fragment did all biome terms everywhere (fixed for the identical-output part, 4.4). Other biomes' ground **layers** are not sampled where a region does not use them (verified: one ground and one rock layer by dominant region); only the procedural terms were paid for. | T3/T4/L1/L2 patch texts exist in the shader audit and are **not applied** (see section 7). |
| 10 | Shadows | 0 casters; sun shadow map 1024 px / 90 m is probably empty, every lit fragment within 90 m still pays shadow receive. | A DIAG "shadows" switch measures the receive cost on the device. Not changed (changing it alters the look near the hero). |
| 11 | Asset integrity | See `perf-android-asset-integrity-2026-12-17.md` (full inventory). | F1 (surface material) fixed. F2-F8 are recommendations, section 7. |

Streaming note (UNVERIFIED on a device): scatter builds one (sector, kind) job per rendered frame on the main thread. At 1-3 FPS the roughly 3,200-job queue in Le-Wahi barely drains, so the device probably measured a partly populated forest and
the 665 draws may understate steady state. The benchmark rows therefore carry a "settle time" and the suites wait for streaming to finish before measuring.

---------------------------------------------------------------------------------------------------------------------------------
## 6. Remaining bottlenecks (documented, not solved)

### 6.1 The gap to 30 FPS

If the indicative fit holds, one Le-Wahi frame at 0.66 MP true resolution is about 37 + 0.66 x 260, roughly 210 ms against a 33 ms target, which is about 6x. The work in section 4 trims work that is multiplied by zero or has no visible effect, and so should help, but
**I cannot state by how much, and I would not expect it alone to close a gap of that size.** The order-of-magnitude reading is that the per-pixel cost, not geometry, is the main problem and that it is far above what the arithmetic alone would give on this GPU, so texture bandwidth,
overdraw and the light loop need the device data to separate. This is an estimate, labelled as such.

### 6.2 Ranked remaining candidates (each has a DIAG switch to A/B on the device first)

| Rank | Item | Why | Risk | A/B with |
|---|---|---|---|---|
| 1 | Terrain beyond about 260 m: baked colour/tone texture instead of the procedural palette (P1b) | the procedural colour still runs at 750-1400 m and on the far layer | medium: look at 150-400 m needs side-by-side | `terrain_mat` |
| 2 | T3 (hoist derivatives, skip zero-weight scan taps, drop normal taps beyond 140 m) and T4 (far-variant shader without `discard`) | up to 35 taps per pixel; `discard` defeats early-Z update | T3 low (identical or near); T4 very low | `terrain_mat`, `terrain_far` |
| 3 | Lava: far early-out (L1), `vdist` fix (L2), light pruning (13 unshadowed omni lights; up to 8 per lit pixel in Ta-Wahi) | Ta-Wahi was the slowest scene at the lowest draw count | L1 not bit-exact; L2 changes the look (more correct); lights: look change | `lava`, `lights` |
| 4 | Streaming: view-aware priority, a time budget per frame, a smaller load radius (the far layer already covers distance) | steady-state cost unchanged; fixes starvation at low FPS and hitches (max scatter job 138-224 ms on desktop) | medium: pop-in when the camera whips round | settle time in the rows |
| 5 | Water ring 6 (220 km) replacement and ring tiling | -52k triangles of vertex work | very low look risk, not pixel-identical | `water_sea` |
| 6 | Shadow receive pruning on foliage shaders | removes the PCF lookup on foliage pixels | low | `shadows` |
| 7 | Rainforest kinds placed outside Le-Wahi (zero-weight share Ko 61 %, Kini-Nui 65 %, Ta lake 73 %), Ko brown rock chips on snow, Ta per-kind tint ignored for imported materials, buried ferns (`base_y` ignored) | real placement and material defects | art decisions (green fringe, rock list) | n/a |
| 8 | Remove or archive 21 unreferenced LOD GLBs and the never-placed `root_cluster` | APK size only | none; needs confirmation, I deleted nothing | n/a |

Not proposed: blanket texture cuts, density cuts, shorter draw distance, uniform foliage cells.

### 6.3 Other limits

* Compatibility versus Mobile: **no comparison exists yet**; it is what the two APKs are for. Do not assume Mobile is faster. FSR is unavailable on Mobile; GPU ms is unavailable on Compatibility.
* The overlay GPU time, thermal status and the physics-cap behaviour on the device are unverified.
* Collision findings in the asset audit are static only.
* Several claims in the four audit reports come from specialist agents and engine knowledge, not from a device or a fetched page; they are labelled `[ESTIMATE]`, `[HYPOTHESIS]` or "UNVERIFIED" there, and
  I re-ran the claims I acted on (the resolution reproduction, the pixel diffs, the surface audit, the texture bisect).

---------------------------------------------------------------------------------------------------------------------------------
## 7. Recommendations for Codex's biome asset library

1. **Bleed the colour under transparent texels** before generating mips (`tools/reborn/props/bleed_alpha_rgb.py`), or premultiply, for every leaf, card or impostor atlas. This is the one pitfall that costs a visible artefact.
2. Import leaf, bark and impostor textures as **VRAM compressed with mipmaps** (ETC2 on Android in this project). Lossless/no-mip imports quadruple memory and make minified foliage cache-hostile.
3. Give every surface of a multi-surface mesh its own material, and check it with `tests/reborn/surface_audit.gd` (it fails the build if a kind would draw one surface with another surface's material).
4. Keep pivots at the base (`base_y` is stored per kind but `_place` ignores it), or fix the pivot at export.
5. Gate a kind's placement by its own biome weight, not only by soft region blends; the audit found rainforest floor kinds spilling into Ko, Ta and Kini-Nui.
6. For imported StandardMaterial3D kinds the per-kind tint and per-instance brightness are ignored; route them through `reborn_prop.gdshader` or enable `vertex_color_use_as_albedo`.
7. Pack roughness/AO/height into one texture's channels and share materials across kinds; avoid per-kind unique materials and `discard` in opaque terrain shaders.
8. Budget the new biome by **per-pixel cost at a fixed internal resolution** (the DIAG resolution sweep), not by triangle count: the device runs showed identical draws and primitives at 1 FPS and 11 FPS.
9. Do not add a village or biome to the streamer before the on-device sweep; terrain, water and lava fragment cost is the shared constraint.

---------------------------------------------------------------------------------------------------------------------------------
## 8. Tests and how they were run

| Test | Result | Notes |
|---|---|---|
| `tests/reborn/perf_probe_test.gd` (`--headless`) | failures=0 | One check was brittle: it searched the overlay for a bare digit string, which also matches "LOD0..4" in a headless 4.0-wide texture; it now matches the whole `WxH` token. |
| `tests/reborn/surface_audit.gd` | 0 offending kinds | 2 of 76 before the fix. |
| `tests/reborn/diag_bench_test.gd` (needs a renderer: `xvfb-run ... --rendering-method gl_compatibility`) | see section 9 | `--headless` fails 12 checks only because nothing draws. |
| Pixel diffs (`terrain_t1_diff.py`) | section 4 | `--fixed-fps 30` for determinism, noise floor measured first. |

---------------------------------------------------------------------------------------------------------------------------------
## 9. Test-suite status at sign-off

Final run on the tree the APKs were built from (build `8eb399b`), desktop software GL:

| Test | Result |
|---|---|
| `perf_probe_test.gd` (`--headless`) | failures=0 |
| `surface_audit.gd` | exit 0, 0 offending kinds |
| `diag_bench_test.gd` (xvfb, gl_compatibility) | **46 ok, failures=0** |

History worth knowing: the first run of `diag_bench_test.gd` after the texture and water commits failed one check, "flat terrain keeps the geometry (496475 vs 387741 prims)".
A scratch probe (material toggled back and forth with nothing else changed) showed the primitive count rising 441k, 503k, 555k between rounds while the flat and real materials
differed by only 1 % to 6 % at each round, so the failure was the world still streaming props while the test compared a stale baseline, not a material side effect. The test now waits
for two readings to agree. No product code was changed to make it pass.

Not run: a Compatibility-versus-Mobile frame-time comparison, any on-device run, any thermal soak (all need the owner's device).

---------------------------------------------------------------------------------------------------------------------------------
## 10. Disclosures

* Commit trailers: the earliest commits of this series carry a model-version trailer; from `77aed5f` on they use the generic `Co-Authored-By: Claude <noreply@anthropic.com>`.
* I avoided `git merge` and committed directly on the branch. Nothing was force-pushed, no tags were pushed, no PR was opened.
* Signing keys, caches and temporary files are not committed (`*.keystore` is git-ignored; the APKs live in the git-ignored `build/` folder).
* Raw `assets_src` stays out of git; no assets were deleted; no purchases; no network host was used beyond those already approved.
* The Three.js branch (`claude/toaku-tonua-fighting-game-s7pf2z`) and `main` were not modified.
