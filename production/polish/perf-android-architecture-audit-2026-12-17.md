# Android performance: runtime world architecture audit (2026-12-17)

Scope: static audit of the whole runtime world at commit 6622878 (tree `/home/user/mnr_p0`, `native-godot/game`), plus one
desktop census run (draw calls and primitives are exact renderer facts; no frame time or FPS from desktop is used anywhere).
Owner device facts (Tab S9 FE, Mali-G68, Forward Mobile) come from the shared brief and take precedence.

Labels used below: **[STATIC]** read from code, exact. **[MEASURED]** desktop census run (gl_compatibility, llvmpipe), counts exact,
harness cameras and a 700 m load radius, NOT the game camera. **[ESTIMATE]** my arithmetic or model, not measured, error bars stated.
**[UNVERIFIED]** engine behaviour from memory, not checked against `docs/engine-reference/godot/`; check before acting.

---------------------------------------------------------------------------------------------------------------------------------
## 0. Summary

1. The Android export uses `game/project.godot` unchanged apart from main scene, app name, and (compat variant only) the renderer
   string. Effective rendering config: Forward Mobile (Vulkan), MSAA off, no SSAA/TAA, 3D scale 1.0, directional shadow atlas 1024,
   everything else engine default. Nothing in the export makes rendering cheaper or dearer than the editor project. (section 1)
2. "terrain 88-108 sectors / ~300k tris" and "water 82k tris" are LOADED counts. Rendered terrain per frame is roughly a quarter of
   the sectors (about 25-30 of ~100, frustum 86.7 deg horizontal) plus the always-drawn far layer (30.2k tris, not in the overlay). (section 2)
3. "Water 82k tris, identical in every biome" is arithmetic: 7 ring meshes always pass culling (their AABBs contain the camera), and
   the 220 km ring alone is 52,338 of the 78,634 ring triangles. It costs vertex/binning only (about 40k vertices), which is small;
   the water cost that matters is its fragment shader on visible sea pixels. (section 3)
4. The terrain fragment shader is the prime suspect for the ~260 ms/MP: it executes 7 `rockfield()` strata evaluations
   (about 8 value-noise calls each) UNCONDITIONALLY for every pixel, even where `band_fade == 0` (flat ground, or beyond 480 m), where the
   result is the constant 0.5. Dropping that work is bit-identical in output. (section 6.3)
5. Shadows are NOT a major cost on the geometry side: terrain, water and every foliage MultiMesh have `cast_shadow = OFF`; the only
   casters are the hero and two foes. Shadow RECEIVE (PCF lookup in lit shaders within 90 m) is the part that costs pixels. (section 4)
6. Foliage and bark textures are imported lossless, uncompressed on the GPU, with NO mipmaps (24 MB for six 1024 px atlases, plus bark).
   Terrain scan arrays are fine (ETC2 + mips, 8 MB each). (section 7)
7. At 1-3 FPS the engine runs up to 8 physics ticks per rendered frame (default cap, not overridden); each tick re-seeks three skinned
   AnimationPlayers. This inflates the "resolution independent" cost exactly when the frame rate is lowest. (section 6.2)
8. Scatter builds one (sector, kind) job per RENDERED FRAME on the main thread (desktop: mean 2.3-2.6 ms, max 138-224 ms per job).
   On a 1-3 FPS device the queue (about 3,200 jobs in Le-Wahi) practically never drains, so the device probably measured a partly
   populated forest. 665 draws may understate steady state. (section 2.6)

---------------------------------------------------------------------------------------------------------------------------------
## 1. What the Android export really uses

**[STATIC]**

| Item | Value | Evidence |
|---|---|---|
| Project file source | `game/` copied to the stage dir, `.godot` import cache preserved | `tools/stage.py:5-9` |
| Only edit to project.godot | every literal `="mobile"` is replaced by `="<renderer>"` | `tools/stage.py:10-11` |
| mobile variant | replacement is the identity: file unchanged | `tools/export_reborn.sh:27-31` (`renderer=mobile`) |
| compat variant | both `renderer/rendering_method` and `.mobile` become `gl_compatibility` | `tools/stage.py:11` |
| Further edits | `run/main_scene` -> `res://reborn/reborn_main.tscn`, `config/name` | `tools/export_reborn.sh:35` |
| `config/features` | `("4.7","Mobile")` is NOT touched (capital M does not match) | `game/project.godot:7` |
| Preset | arm64-v8a only, `all_resources`, `gradle_build=false`, no rendering options, `immersive_mode=true`, unsigned then apksigner | `tools/export_reborn.sh:36-59` |
| Excluded resources | `generated/world.scn, fluid*.bin, village.json, *.webp, *.jpg, surface.png, ids.png, landscape.gd, main.gd, main.tscn, shaders/*` | `export_reborn.sh:43` |
| Renderer | `mobile` (Forward Mobile, Vulkan on Android) | `game/project.godot:23-24` |
| MSAA 3D | 0 (explicit) | `project.godot:28` |
| Directional shadow atlas | 1024 (default is 4096) | `project.godot:26` |
| VRAM compression | `import_etc2_astc=true` AND `import_s3tc_bptc=true` | `project.godot:25,27` |
| Stretch | `canvas_items` + `expand`, base 1280x720 (root viewport 2304x1440 on the tablet, per the brief) | `project.godot:12-15` |
| Physics | Jolt, 60 Hz; `max_physics_steps_per_frame` not set (engine default, 8 [UNVERIFIED]) | `project.godot:18-20` |
| Not set at all (all engine defaults) | screen_space_aa, TAA, debanding, scaling_3d_mode, positional shadow atlas size (default 4096), soft shadow quality, anisotropic filtering level, occlusion culling (off), roughness limiter | `project.godot` has no such keys |
| 3D scale at runtime | 1.0 unless the "0.66 MP test" is on | `reborn_main.gd:126-130` |

Consequences:
* The exported rendering config equals the editor config. There is no hidden quality-lowering or raising difference to explain device numbers.
* Both ETC2 and S3TC/BPTC variants are baked into every VRAM-compressed `.ctex`; on Android this only costs APK size and import time
  (`import_s3tc_bptc=true` is useless for an arm64-only APK). Not a runtime cost.
* [UNVERIFIED] Positional shadow atlas default 4096 may allocate a 4096x4096 depth target (about 32 MB at 16 bit) although every
  OmniLight has `shadow_enabled=false` (`water_system.gd:440,528,545`). Check with `RENDER_VIDEO_MEM_USED` before/after setting
  `positional_shadow_atlas_size = 0` on the viewport. Memory only, no frame-time effect expected.
* [UNVERIFIED] Anisotropic default (4x) applies to the terrain arrays, which use `filter_linear_mipmap_anisotropic`
  (`reborn_terrain.gdshader:14-15`).

---------------------------------------------------------------------------------------------------------------------------------
## 2. Terrain: LOADED vs ACTIVE vs VISIBLE vs RENDERED

### 2.1 Structure **[STATIC]**

* One `MeshInstance3D` per sector, ONE surface, ONE unique `ShaderMaterial` per sector (`terrain_streamer.gd:264-284`). So one draw call per
  sector that survives frustum culling, no shadow draw (`:283`).
* Per sector three uncompressed, mip-less textures built on the main thread: R32F height, RG8 normal, RGBA8 mask, each 129x129
  (`terrain_block.gd:82-91`, `terrain_streamer.gd:268-270`). 166,410 bytes GPU per sector, and the same again as the retained CPU
  `TerrainBlock` arrays (`terrain_block.gd:17-19`).
* Mesh is shared per LOD (5 meshes), vertices placed by the vertex shader from the height texture (`reborn_terrain.gdshader:115-121`);
  every vertex does one `texelFetch`. A 4-sided skirt closes LOD cracks.

Triangles per sector mesh (grid quads x2 plus skirt 4 tris per border segment), computed from `_grid_mesh` (`terrain_streamer.gd:346-409`):

| LOD | stride | range (m, edge distance to focus) | quads | grid tris | skirt tris | total tris | verts |
|---|---|---|---|---|---|---|---|
| 0 | 1 | 0-150 | 128x128 | 32,768 | 2,048 | **34,816** | 17,153 |
| 1 | 2 | 150-330 | 64x64 | 8,192 | 1,024 | **9,216** | 4,481 |
| 2 | 4 | 330-750 | 32x32 | 2,048 | 512 | **2,560** | 1,217 |
| 3 | 8 | 750-1400 | 16x16 | 512 | 256 | **768** | ~340 |
| 4 | 16 | 1400-end | 8x8 | 128 | 128 | **256** | ~100 |
| far layer | 2 over 16 m cells (193x295 samples) | whole island | 96x147 | 28,224 | 1,944 | **30,168** | ~14.8k |

Draw calls: 1 per resident sector in frustum + 1 for the far layer. Overlay "terrain ~300k tris" = sum of loaded sector meshes; the far
layer is NOT included although the doc comment says "the far layer is added" (`terrain_streamer.gd:151-158`: it is not).

### 2.2 Why 88-108 sectors are resident **[STATIC]**

`_wanted(focus, 1500)` returns every manifest sector whose box-edge distance to the focus is <= 1500 m (`:203-213`, `:196-200`). Disc area
pi*1500^2 / 256^2 = 107.9 sectors; the island is 12x19 with 167 land sectors in the manifest (`manifest.json: sectors 167`), so edges and
sea trim it to 88-108. Nothing in this selection knows where the camera looks.

* Unload: only beyond `load_radius + 256` = 1756 m, checked every 0.2 s (`:247-259`). Request radius 1500 vs unload 1756 is a 256 m hysteresis band.
* Request throttle: at most 4 pending decode tasks (`:220`), results drained 2 per frame on the main thread (`:234-244`).
* Order: pure distance to the focus (`:212`), the hero, not the camera, not the look direction.

### 2.3 What is ACTIVE

* Collision: sectors with edge distance < 360 m get a `HeightMapShape3D` static body (`:301-302`), released at > 488 m (`:303`). Edge distance
  < 360 m means about 12 sectors (pi*(360+128)^2/256^2 = 11.4). Built in one go for all missing sectors during the 0.2 s refresh
  (`_refresh_lod_and_collision`, `:296-305`, no per-tick budget) on the main thread; the 129x129 float array is copied into the shape
  (`:323`), Jolt builds its height field in `add_child`. A teleport (`load_now`, `:166-173`, called twice from `travel`,
  `reborn_main.gd:138,169`) builds ~12 at once.
* Scatter: foliage chunks exist for EVERY resident sector (`scatter.gd` builds for each `streamer._resident` key, `_step` at `:1081-1090`).
  Measured live node counts (harness, 43 / 82 sectors): **19,787 and 18,838 MultiMeshInstance3D chunks** (`scatter stats: chunks`).
  The game loads about 100 sectors, so expect 25-45k chunk nodes [ESTIMATE]; the renderer must visibility-range-test the frustum
  candidates of all of them every frame.
* Water ring/light/mist updates follow the focus (section 3).

### 2.4 VISIBLE and RENDERED **[STATIC] + [ESTIMATE]**

* Frustum: `camera.fov = 61` (vertical, KEEP_HEIGHT default) at 2304x1440 (16:10) -> horizontal FOV 86.6 deg (`reborn_main.gd:74`).
  That is 24 % of the circle. Sector AABBs are exact (`custom_aabb`, `:282`), so sectors behind and beside the camera ARE culled by the
  scene culler: about 24 + the ~4 around the camera = **25-30 sectors drawn of ~100 resident** [ESTIMATE].
* No occlusion culling is configured (project setting absent, no `OccluderInstance3D` in the code read): a hill does not hide the sectors behind it.
* Typical triangle composition in view [ESTIMATE]: ~3 LOD0 (104k) + 6 LOD1 (55k) + 7 LOD2 (18k) + 9 LOD3 (7k) + 3 LOD4 (1k) = about
  185k, plus the far layer 30k = ~215k rendered, versus ~300k loaded.
  Loaded LOD0 alone is 3-5 sectors = 105-174k tris because LOD0 reaches 150 m and a focus at a sector centre is 128 m from the four edge neighbours.
* The far layer is always in view (AABB covers the island, `:482`) and its fragment shader runs `discard` wherever a sector is resident
  (`reborn_terrain.gdshader:124-129`). Its vertex cost is trivial; its fragment cost is a texture tap plus an early discard where covered.
* Sector LOD3/LOD4 tiles (750-1756 m, about 55-60 sectors) sit on top of a far layer of equal or lower resolution: LOD4 uses a 32 m vertex
  grid (stride 16 x 2 m), the same as the far layer (stride 2 x 16 m). Beyond 1400 m the sector adds only its 2 m normal/mask texels.

### 2.5 Draw calls per subsystem in a typical view

Exact totals from the census run **[MEASURED]** (harness cameras, load radius 700 m, no HUD, no hero, no shadows, `--census`):

| View | visible draws | primitives | census (frustum + visibility range) | sectors resident | scatter instances | scatter chunk nodes | device equivalent (brief) |
|---|---|---|---|---|---|---|---|
| `le_eye` (Le-Wahi forest floor) | 397 | 657,284 | 327 | 43 | 34,191 | 19,787 | 665 draws / 668.1k prims |
| `lake_of_fire` (Ta-Wahi) | 174 | 346,142 | 153 | 82 | 23,271 | 18,838 | 180 draws / 262.5k prims |

Observations: device primitives for Le-Wahi (668k) match the harness (657k) within 2 %, and Ta-Wahi draws 180 vs 174. So HUD, hero, foes and the
shadow pass add only a handful of draws in Ta-Wahi (about +6); the Le-Wahi gap (665 vs 397) is foliage view dependence (the game camera sees
a longer forest slice than the 2.6 m harness camera) and/or more scatter built, not UI or characters. The census names non-foliage groups only by
parent (`@Node3D@4/...` = TerrainStreamer children, `@Node3D@5/...` = RebornWater children) and prints just the top 40 groups, so an exact
terrain/water/foliage split was not obtainable in this run (proposal T1 below adds it).

Split by static reasoning **[ESTIMATE]** for the game camera:

| Subsystem | Draw calls in view | Notes |
|---|---|---|
| Terrain | 26-31 | 25-30 sector draws + 1 far layer; 1 surface each |
| Water | 12-25 | 7 rings ALWAYS; lakes 2, marsh 2, river ribbons ~5-8, lava ribbons 3-5, falls 3 (+2 foam quads), lava pool 1, mist 2 emitters; only those in frustum |
| Lava | 1 pool (Lake of Fire) + ribbons + 1 fall | each `ShaderMaterial` lava, mode 0/1/2 |
| Foliage and props | the rest, 80 % of draws in Le-Wahi | one MultiMeshInstance3D per cell x LOD tier (x surface); `draw_estimate` is the number if everything were visible: 19,859 / 19,297 |
| Characters | 3 skinned models, surfaces per model not read (`generated/*.scn`) | +shadow-pass duplicates |
| UI | HUD `_draw` canvas, canvas draw calls not measured | `queue_redraw()` every frame (`hud.gd:165-169`) |

Foliage per kind (draw calls in the Le-Wahi view, top groups, [MEASURED] `census`): rf_gelmi tier 1: 13, rf_treefern_a tier 1: 10, rf_gelmi
tier 2: 9, rf_ceiba tier 1: 8, rf_gfern_a tier 1: 8, rock_moss_02 tier 2/1: 7+7, rf_ceiba tier 2: 6, rock_moss_01 tier 2: 6, rf_patch_b tier 2: 6,
then 5s and 4s (anthurium, treefern_b, gfern_b, kobalt, herb_b, roots_a...). 159 groups in all in that view. Full list in
`/tmp/claude-0/-home-user-Obamium-and-Maddoc/bd6aa516-b9cf-5f2e-b4f4-d0cb77bc8621/scratchpad/arch/census.log`; screenshots and summary in
`/home/user/mnr_p0/production/qa/evidence/reborn/arch_audit/`.

### 2.6 Streaming cost on the main thread **[STATIC] + [MEASURED]**

* Worker threads: only the byte parse (`terrain_block.gd:24-43`, `WorkerThreadPool.add_task`, `terrain_streamer.gd:224-231`).
* Main thread per drained sector: `ShaderMaterial.new()` + 11 `set_shader_parameter`, three `Image.create_from_data` + `ImageTexture.create_from_image`
  (each a copy, then a GPU upload), `MeshInstance3D`, `_set_loaded` which re-uploads the 12x19 mask texture (`:291-293`), mesh swap. Up to 2 per frame (`:234`).
  No GPU upload is on a worker thread. Per-sector time not measured [UNVERIFIED]; the lever is the count (2/frame), so cold load of 100
  sectors is 50 frames, which is 17-50 s at 1-3 FPS.
* Every 0.2 s: `_request_missing` -> `_wanted` (builds a dictionary-key string `"%d,%d"` for ~169 candidate cells, then `sort_custom` with a GDScript
  lambda doing two `_dist_to` per comparison, `:212`) is about 700 comparisons / 1,400 `_dist_to` calls in GDScript, plus `_unload_far` and
  `_refresh_lod_and_collision` over all ~100 sectors (`:176-185`). A small hitch every 5th of a second; [ESTIMATE] 1-4 ms on the A78 cores.
* Scatter: one build job per rendered frame (`scatter.gd:1081-1090`). [MEASURED] Le-Wahi: 1,731 builds, 3.92 s total (mean 2.27 ms), **max 138.6 ms**;
  Lake of Fire: 3,566 builds, 9.31 s (mean 2.61 ms), **max 223.8 ms** (desktop CPU; scale up for the tablet). The foliage bench measured
  3,157 jobs still pending after 350 frames in Le-Wahi. At 1-3 FPS the forest therefore fills in at 1-3 jobs per second.
  CAVEAT: the device "665 draws / 668k prims" may have been taken before steady state; a dense steady state could draw more.

---------------------------------------------------------------------------------------------------------------------------------
## 3. Water, lava, mist, lights

### 3.1 Why 82k triangles, always **[STATIC], verified by script**

`_grid_ring(half, cell, hole)` builds a full square grid and skips cells whose centre lies inside the inner square (`water_system.gd:199-228`).
Ring layout (`:21-22`, `:189-196`; `hole = previous half - 2 cells`):

| ring | cell (m) | half (m) | grid n | triangles | grid verts |
|---|---|---|---|---|---|
| 0 | 5 | 120 | 48 | 4,608 | 2,401 |
| 1 | 15 | 360 | 48 | 4,320 | 2,401 |
| 2 | 45 | 1,080 | 48 | 4,320 | 2,401 |
| 3 | 135 | 3,240 | 48 | 4,320 | 2,401 |
| 4 | 405 | 9,720 | 48 | 4,320 | 2,401 |
| 5 | 1,350 | 32,400 | 48 | 4,408 | 2,401 |
| 6 | 2,700 | 220,000 | 163 | **52,338** | 26,896 |
| total | | | | **78,634** | |

Rings are 78,634; lakes (2 polygons), marsh discs (2 x 40), river and lava ribbons (about 4 m step, 2 tris per step), falls (7 columns), foam
quads and the lava pool (2 tris) bring it to the overlay's ~82k (`_tri_count`, `:196,252,257,374,425,433,522`). Ring 6 is **64 %** of all water triangles.

### 3.2 Visibility **[STATIC]**

* Each ring is a single mesh with `custom_aabb` = full ring extent x 4 m (`:227`) and the node sits under the focus (`_process`, `:93-96`,
  snapped to the ring's own cell). The camera is always inside the XZ extent and above the slab, and the lower frustum edge points downward in
  every allowed pitch (`reborn_main.gd:207`: -0.29..1.08 rad), so every ring passes frustum culling **in every view and biome**. Hence the
  constant 78.6k submitted primitives per frame (12 % of Le-Wahi's 668k, 30 % of Ta-Wahi's 262k).
* Rings behind the camera are not culled (one mesh), and rings under terrain are still submitted; over land they are depth-rejected before
  fragment shading (blend_mix + `depth_draw_never`, drawn after opaque), so land views pay vertex/binning only, not water shading [ESTIMATE of
  GPU behaviour].
* The 220 km ring is drawn: `camera.far = 250000` (`reborn_main.gd:76`) covers it. Its triangles beyond the frustum are clipped after position shading.

### 3.3 Vertex and fragment work **[STATIC]**

* Vertex stage (sea, `water_surface.gdshader:52-67`): one `textureLod(winfo)`, `length`, two `waves()` evaluations (1 + 2 sine terms, `sqrt`, `cos`). About
  40k vertices per frame in total (ring grids minus holes). Cheap: single-digit microseconds-to-low-ms class on Mali [ESTIMATE].
* Fragment stage (`:69-122`): 1 `texture(winfo)` + `discard` test, `waves(.., 4)` (4 sin + 4 cos + sqrt), 2 `wnrm` taps, 4 `vnoise` (each 4 `hash21` + mixes),
  fresnel, foam; lit with sun + all ~13 OmniLights that overlap the draw's AABB (ring AABBs are huge, so every ring gets every enabled light) and a shadow lookup.
  This runs for every visible sea pixel, alpha-blended. It is the water cost that scales with resolution; it is zero for pixels covered by terrain.
* Lakes/marsh reuse the same shader (`body=1`), fall/river/foam use small shaders; lava uses `lava.gdshader`: a 3x3 Voronoi (9 `hash22`) per pixel
  plus 3 `vnoise` (`lava.gdshader:42-63,115-117`) over the whole Lake of Fire plane and ribbons, `cull_disabled`, no `depth_draw_never`.

### 3.4 Lights and particles **[STATIC]**

* `OmniLight3D` count = 3 (Lake of Fire, range 150 m, `:523-531`) + 1 per lava fall (1 in hydrology, range 70 m, `:436-443`) + 9 along the lava flow
  (79 path points, `range(2, 79, 9)`, range 60 m, `:540-547`) = **13**, all `shadow_enabled=false`. `_process` toggles `visible` by distance < 900 m from
  the camera each frame (`:99-100`), which is a no-op when unchanged.
* Forward Mobile evaluates the lights of an object inside its fragment shader (about up to 8 omni per object [UNVERIFIED limit]). Anything whose AABB
  overlaps a light's sphere pays the loop per pixel: terrain sectors (256 m AABB), sea rings (huge AABB), foliage chunks, props. In Ta-Wahi three
  150 m lights sit near the Lake of Fire rim, so most of the visible terrain and the lava plane pay it. This is consistent with Ta-Wahi being the
  slowest scene per draw (3 FPS at only 180 draws / 262k prims) [ESTIMATE, needs the A/B in proposal P5].
* GPUParticles3D mist: one per non-lava fall = 2 emitters, 36 particles, `preprocess = 3.0` s (one-off cost at build), emitting only < 1200 m (`:101-102`),
  unshaded alpha quads. Negligible.
* Waterfalls and lava falls: 7x(rows) grids (cheap), shaded by `water_fall.gdshader` / lava mode 1, transparent.
* All water meshes: `cast_shadow = OFF` (`:182`), mist off (`:491`). Water does not cast; it receives (lit shader).

---------------------------------------------------------------------------------------------------------------------------------
## 4. Shadows

**[STATIC]**

* One `DirectionalLight3D` with `shadow_enabled`, `SHADOW_ORTHOGONAL` (a single split), `directional_shadow_max_distance = 90` (`reborn_main.gd:116-122`).
  Atlas 1024 (`project.godot:26`). No positional shadows.
* Casters OFF: terrain sectors (`terrain_streamer.gd:283`), far layer (`:483`), water (`water_system.gd:182`), mist (`:491`), every scatter
  MultiMesh (`scatter.gd:1493`), the hit-pulse torus (`reborn_main.gd:294`). The harness census confirms `shadow_casting_surfaces=0` for the whole world
  and `shadow_draws=0`.
* Casters ON by default: the hero and the 2 Bohrok (skinned GLB models from `generated/*.scn`, `actor.gd:43-51`), plus whatever else
  `actor.gd` creates. So the shadow pass is a few draws into a 1024x1024 depth map: negligible geometry cost.
* Receivers: `reborn_terrain`, `reborn_bark`, `reborn_leaf`, `reborn_plant`, `reborn_prop`, water, lava have no `shadows_disabled`
  (`render_mode` lines listed in the shader grep). Only the impostor shaders have `shadows_disabled`
  (`reborn_impostor.gdshader:2`, `reborn_impostor_atlas.gdshader:2`). So every lit pixel within 90 m does a shadow-map lookup (PCF taps
  [UNVERIFIED count at the project default filter quality]) although the only thing that can be in that map is a character.
* Tiler cost: the shadow pass is a separate small render pass (1024^2 depth, on a handful of draws); on Mali it is a pass boundary, not a bandwidth
  problem. The real cost is the per-pixel receive lookup on terrain, foliage and water near the camera (proposal P8).

---------------------------------------------------------------------------------------------------------------------------------
## 5. Environment (`reborn_main.gd:93-123`) **[STATIC]**

| Feature | State | Per-pixel cost |
|---|---|---|
| Background | `BG_SKY`, `ProceduralSkyMaterial`, radiance size 32 | sky quad; radiance cube tiny; [UNVERIFIED] process mode AUTOMATIC likely incremental because of the sun disc |
| Ambient | `AMBIENT_SOURCE_SKY`, energy 0.75 | one radiance sample per lit fragment |
| Tonemap | Filmic, exposure 0.82 | full-screen resolve pass; HDR color 2304x1440 RGBA16F (26.5 MB) [ESTIMATE of format] |
| Fog | enabled, density 0.0001, sky_affect 0.35, no height fog, no volumetric | `exp` + mix per fragment, small |
| Glow, SSAO, SSIL, SSR, SDFGI, volumetric fog, adjustments, DoF | not enabled (not set; SSAO/SSIL/SSR/SDFGI are not available in Forward Mobile anyway) | none |
| MSAA / FXAA / TAA | 0 / off / off | none, and no AA either: edges alias at 3.3 MP |
| Screen/depth texture reads | none in any shader (grep of `hint_screen_texture`, `hint_depth_texture`, `hint_normal_roughness_texture` found nothing) | no mid-frame resolve, good for a tiler |
| Camera | fov 61, near 0.25, far 250000 | far/near = 10^6, relies on reversed-Z |

Nothing in the environment is a per-pixel cost driver. The costs are in the material shaders (section 6.3).

---------------------------------------------------------------------------------------------------------------------------------
## 6. CPU per-frame work

### 6.1 Hot spots (every `_process` / `_physics_process` in the world) **[STATIC]**

| Where | Rate | Work |
|---|---|---|
| `reborn_main._physics_process` (`:229-252`) | every physics tick | `hud.keyboard_look`, `hero.update`, 2x `enemy.update`, `follow()` |
| `follow()` (`:210-226`) | every tick | 1 `intersect_ray` (layer 1), `ground_height` (terrain `height_at`: a dictionary lookup + bilinear), `look_at`, camera offsets |
| `fighter.update` / `bohrok.update` (`bohrok.gd:62-99`, `fighter.gd`) | every tick x 3 actors | `anim.seek(clip_time, true)` (`actor.gd:64-71`), `move_and_slide()` (`actor.gd:94-109`), `clear_to()` ray per foe (`actor.gd:111-114`), `world.liquid()` (image `get_pixel` + height lookup) |
| `bohrok.route` (`bohrok.gd:48-59`) | every tick when chasing | `NavigationServer3D.map_get_path` at most every 0.36 s |
| `hud._process` (`hud.gd:165-186`) | every frame | `queue_redraw()` (full HUD canvas rebuild each frame), sample append; every 12th frame `samples.duplicate().sort()` and string formatting incl. `terrain.triangle_count()` (loops 100 sectors) |
| `TerrainStreamer._process` (`:176-185`) | every frame + every 0.2 s | drain 2; 0.2 s tick: `_wanted` + sort lambda, `_unload_far`, `_refresh_lod_and_collision` |
| `RebornScatter._process` (`:1070-1078`) | every frame | 1 build job (`_step`); every 0.6 s `_refresh` (queue maintenance) |
| `RebornWater._process` (`:93-102`) | every frame | 7 position writes (always, no change test), ~13 `visible` and 2 `emitting` writes |
| Physics bodies | | ~12 HeightMapShape3D static bodies (< 360 m), hero + 2 foes (CharacterBody3D), Po formation trimesh colliders (`scatter.gd:1395-1412`), nothing dynamic otherwise |
| Allocations | | `pulse()` creates a `TorusMesh` + `StandardMaterial3D` + tween per hit (`reborn_main.gd:276-299`); `_wanted` allocates arrays/strings every 0.2 s; HUD formats strings every 12 frames |

### 6.2 Physics catch-up at low frame rate (this matters on the device) **[STATIC] + [UNVERIFIED default]**

`physics_ticks_per_second = 60` and no `max_physics_steps_per_frame` override. When a frame takes 333 ms (3 FPS) the engine owes 20 ticks and
runs the engine default cap (8 [UNVERIFIED]) in that frame; at 90 ms (the 0.2 MP run) it runs about 5. Each tick runs the hero, 2 foes, a ray,
`move_and_slide` x3 and three forced `anim.seek(..., true)` pose updates. [ESTIMATE] 8 ticks x 3 characters x 0.3-0.7 ms = 7-17 ms per frame
at 3 FPS, 4-9 ms at 11 FPS: it is part of the "37 ms resolution independent" intercept and it grows as FPS falls.
This is a process-level attribution of the fit, not proven; measure with `Performance.TIME_PHYSICS_PROCESS` vs `TIME_PROCESS` (section 7.3).

### 6.3 Where the frame time plausibly goes (model, not measurement)

Fit from the brief: T = 37 ms + 260 ms/MP (two points). Native 2304x1440 = 3.32 MP -> about 900 ms modelled (device median ~1 FPS).

Resolution independent part (~37 ms): **mostly CPU/driver**, [ESTIMATE]:
* scene cull and visibility-range tests over 20-45k chunk nodes (single digit to ~10 ms),
* render list build + command recording for 665 draws (10-25 ms at roughly 15-35 us/draw on A78 + Vulkan driver),
* script work (streamer 0.2 s tick, scatter job, HUD redraw, 3-8 physics ticks incl. animation seek) (3-15 ms),
* vertex + binning: ~668k prims, ~0.7M vertices after the CPU cull; Mali-G68 handles this in the low single digits of ms [ESTIMATE]. The 40k
  water vertices and 215k terrain tris are inside that.
So vertex work is a minor share of the 37 ms; most of it is CPU/driver and per-frame fixed passes. The split must be measured with
`viewport_get_measured_render_time_cpu/gpu` (section 7.3).

Resolution dependent part (~260 ms/MP, i.e. fragment): the offender list by static ALU reading:
* **Terrain fragment shader** (`reborn_terrain.gdshader:123-356`), per pixel and for ALL pixels of sectors AND the far layer:
  * 7 `rockfield()` calls (`:152-158`), each = 8 `vnoise` + 2 `hash21` (lines 52-66), executed whether or not `band_fade` is zero
    (`band_fade = (1 - smoothstep(90,480,vd)) * smoothstep(22,48,slope)`, line 146). On flat ground and beyond 480 m the result is exactly
    `mix(0.5, x, 0) = 0.5`. Also `columns()`, `po_bed(po_rel_at())`, ~14 more `vnoise` for ground colours and Po/Le patches (`:164-192`), 3 for `nz`,
    1 macro, and canopy light (`:349-351`).
  * All six biome ground colours and all six rock colours are computed for every pixel and blended by region weights (`:164-203`), although most pixels have 1-2
    non-zero weights.
  * Within 260 m (`detail_end`, `:223`): scan taps. Ground 2 albedo + 2 normal taps (anisotropic), rock up to 3 triplanar axes x (2+2) taps, Le-Wahi floor
    `textureGrad` x up to 4 layers (x2 with the anti-tile second sample under 70 m) plus micro-relief noise (`:277-343`).
  * Rough count (my reading, not a compile): about 85-100 `vnoise` calls = on the order of 3-4k scalar ALU ops/pixel before the scan taps. At 3.3 MP
    that is 10-13 G ops per frame, which is of the same order as the Mali-G68 MP4 ALU throughput per 100 ms. [ESTIMATE; verify with the Mali offline compiler `malioc`]
  * `discard` in the same shader (`:127`) makes the sector draws discard-capable too (a uniform branch, not a compile-time constant), which on Mali
    prevents the terrain from acting as an early-Z/forward-pixel-kill occluder for fragments drawn later [UNVERIFIED on this driver].
* **Foliage** (`reborn_leaf/plant.gdshader`): two-sided alpha-scissor cards with `discard` (`reborn_leaf.gdshader:76-80`, `reborn_plant.gdshader:116,157`), sampling
  1024 px lossless RGBA8 atlases with NO mipmaps (section 7.1): high overdraw and texture-cache pressure on minified cards.
* **Lava and sea** shaders as above, only where visible.
* **Per-light loops** from the 13 OmniLights in Ta-Wahi (3.4).
* Shadow receive lookups on every lit pixel < 90 m (section 4).

---------------------------------------------------------------------------------------------------------------------------------
## 7. Memory

### 7.1 Estimate of resident memory by subsystem (from files) **[ESTIMATE]**

| Subsystem | CPU | GPU | Source of number |
|---|---|---|---|
| Terrain sectors, ~100 resident | 16.6 MB (`TerrainBlock` arrays, 166,446 B each, `*.bin` size) | 16.6 MB (R32F + RG8 + RGBA8 129^2, no mips) | `terrain_block.gd`, file size |
| Terrain far + regions | 0.57 MB block + 0.46 MB region images | 0.57 MB + 0.46 MB | `far.bin` 569,386 B, `regions.bin` 455,496 B |
| Terrain LOD + far meshes | | ~1.5 MB (5 LOD meshes, 24 B/vertex, 16-bit indices, far mesh ~0.55 MB) | `_grid_mesh` |
| Terrain scan arrays (12 layers 1024^2, ETC2 + mips) | | 16 MB (8,388,996 B each, albedo and normal) | `.godot/imported/terrain_*.etc2.ctexarray` |
| Jolt height fields (~12) | ~1-2 MB | | [ESTIMATE] |
| Foliage atlases (6 x 1024^2, lossless, RGBA8, no mips) | | **24 MB** (4,194,304 B each) | `.ctex` header: format 5 (RGBA8), mipmaps 0 |
| Bark textures (6 x 512^2 RGB8 -> RGBA8, no mips) | | ~6 MB | `.ctex` header: format 4, mipmaps 0 |
| Props textures (61 `.ctex`, lossless, 512^2 with 9 mips, RGB8 -> RGBA8) | | up to ~85 MB if all loaded (1.4 MB each) | `.ctex` header, 48.4 MB on disk (WebP) |
| Scatter MultiMesh buffers | 7.1 MB / 5.2 MB at 43 / 82 harness sectors | the same again (GPU copy) | `scatter stats: buffer_bytes`; game ~1.5-2x |
| Scatter chunk nodes (25-45k MultiMeshInstance3D + RS instances) | tens of MB [ESTIMATE ~1.5-2.5 KB per node] | | `chunks: 19,787 / 18,838` |
| Water maps (winfo RGBA8 4 m cells ~769x1176) | 3.6 MB image kept for `liquid()` | 3.6 MB | `water_system.gd:107-128` |
| Water normal map 256^2 + mips | 0.35 MB | 0.35 MB | `:131-140` |
| Render targets at 2304x1440 | | HDR color RGBA16F 26.5 MB + depth 13.3 MB (+ shadow map 1024^2) | resolution |
| Positional shadow atlas (default 4096^2, probably allocated) | | up to 32 MB [UNVERIFIED] | section 1 |

Resident textures + buffers on the order of 120-200 MB GPU-visible, dominated by prop textures and the lossless foliage/bark atlases. None of
this explains 1 FPS by itself, but lossless no-mip atlases cost bandwidth on every foliage pixel.

### 7.2 Why "Godot static 0.0 MiB" and what to read instead

`Performance.MEMORY_STATIC` is 0 in release templates (`hud.gd:179` reads it). Use, in a release APK:
* `OS.get_memory_info()` (dictionary: physical, free, available, stream) [UNVERIFIED: semantics on Android are device-wide, from /proc/meminfo].
* `/proc/self/status`: `VmRSS`, `VmHWM`, `VmSwap`, and `/proc/self/smaps_rollup` (`Pss`, `Private_Dirty`). Read with `FileAccess.open` and `get_line()`
  (the bench found `get_file_as_string` returns empty for /proc files, `foliage-bench-2026-12-17.md` section 2).
* `RenderingServer.get_rendering_info(RENDERING_INFO_TEXTURE_MEM_USED / BUFFER_MEM_USED / VIDEO_MEM_USED)` and the matching
  `Performance.RENDER_*_MEM_USED` monitors. With Vulkan/RD also `RenderingServer.get_rendering_device().get_memory_usage(RenderingDevice.MEMORY_TEXTURES | MEMORY_BUFFERS | MEMORY_TOTAL)`.
* `Performance.OBJECT_COUNT`, `OBJECT_NODE_COUNT`, `OBJECT_RESOURCE_COUNT`, `OBJECT_ORPHAN_NODE_COUNT` (these work in release) to watch the chunk-node population.
* Off-device: `adb shell dumpsys meminfo com.obamium.mnr.reborn.mobile` (Graphics / Native / Java PSS) next to the in-app numbers; GPU memory on Mali
  is mostly invisible to the process counters, so Godot's own `*_MEM_USED` is the only in-app GPU figure.

### 7.3 Telemetry that would settle the CPU-versus-GPU question

* `RenderingServer.viewport_set_measure_render_time(vp_rid, true)` then each frame `viewport_get_measured_render_time_cpu(vp_rid)` and
  `..._gpu(vp_rid)` (returns 0 in gl_compatibility per the bench; expected to work with Vulkan timestamps on Mali [UNVERIFIED on this device]).
* `Performance.TIME_PROCESS`, `TIME_PHYSICS_PROCESS`, `TIME_NAVIGATION_PROCESS`; plus `Engine.get_physics_ticks_per_second()` and a counter of ticks per frame.
* `get_viewport().get_render_info(Viewport.RENDER_INFO_TYPE_VISIBLE / SHADOW / CANVAS, RENDER_INFO_DRAW_CALLS_IN_FRAME / PRIMITIVES_IN_FRAME / OBJECTS_IN_FRAME)`
  (the harness already prints it, `terrain_render.gd:162`). The overlay shows only the TOTAL monitors (`hud.gd:177`), so shadow and canvas draws are mixed in.

---------------------------------------------------------------------------------------------------------------------------------
## 8. Quality-preserving proposals, ranked

Ranking = expected effect on the measured bottleneck (fragment cost, then CPU intercept) x confidence, then risk. Gains are [ESTIMATE] unless
stated; every item needs a device A/B (draw count and primitives are exact; frame time only on the tablet).

| # | Proposal | Expected gain | Risk | Files |
|---|---|---|---|---|
| P1 | **Terrain shader: stop computing what is multiplied by zero.** Guard the 7 `rockfield`/`columns` calls with `if (band_fade > 0.0)` (else 0.5), guard `rock` vs `ground` by `rockmix` (skip the unused side), evaluate only regions with weight > 0.01. Output is bit-identical (`mix(0.5, x, 0) == 0.5`). Optionally a second step: beyond ~260 m (`detail_end`, already the end of the scan detail) fetch a baked colour/tone texture instead of the procedural palette. | Largest single lever: terrain covers most land-view pixels; the skipped part is the biggest share of its ~3-4k ALU/pixel. Plausibly 30-60 % of terrain pixel time on flat/far ground. Confirm with `malioc` cycle counts before and after. | P1a branch only: very low (identical output). P1b baked colour: medium (look at 150-400 m, needs side-by-side). | `game/reborn/shaders/reborn_terrain.gdshader`; P1b: `tools/reborn/terrain/export_sectors.py`, `terrain_block.gd`, `terrain_streamer.gd` |
| P2 | **Telemetry first** (zero look risk): per-pass render info, `viewport_get_measured_render_time_cpu/gpu`, TIME_PROCESS/TIME_PHYSICS_PROCESS, physics ticks per frame, memory set from 7.2, shown in the overlay and logged to a file. Plus "kill switches" for A/B on the device (terrain albedo constant, lights off, water off, foliage off). | Turns every other estimate here into a measured number; needed to split the 37 ms. | none | `game/hud.gd`, `reborn_main.gd` (`extra_stats`) |
| P3 | **Physics catch-up cap and animation updates.** Set `physics/common/max_physics_steps_per_frame` to 2-3; call `anim.seek(..., true)` once per rendered frame (in `_process` or on the last tick), not per tick. | Removes the CPU death-spiral: up to ~7-17 ms/frame at 3 FPS, ~4-9 ms at 11 FPS [ESTIMATE]. No effect at >= 30 FPS. | low (at very low FPS game time runs slower instead of catching up) | `game/project.godot`, `game/actor.gd`, `fighter.gd`, `bohrok.gd` |
| P4 | **Remove `discard` from the sector shader**: build a far-only variant (`#define IS_FAR` + shared `#include`) so sector draws are discard-free and can occlude. | Reduces overdraw shading when terrain is drawn before things behind it; size unknown (check Mali Streamline "FPK killed quads"). | very low | `reborn_terrain.gdshader` (+ new far file), `terrain_streamer.gd:15,460-477` |
| P5 | **Lava lights.** First A/B: turn the 13 OmniLights off on the device in Ta-Wahi. If it moves the needle, replace them by an analytic lava glow computed in the terrain/prop shaders from the already-sampled `winfo` lava-depth channel (blur it once), or bound each light with `light_cull_mask` to only the terrain/lava layers and shrink the two 150 m ranges to the real glow reach. | Targets the worst scene (Ta-Wahi, 3 FPS at 180 draws). Removes up to 8 light loops per lit pixel on terrain/foliage/sea within range. | medium (look of lava glow on rocks and trunks) | `water_system.gd:436-448,523-548`, `reborn_terrain.gdshader`, `reborn_prop.gdshader` |
| P6 | **Streaming: view-aware priority and a time budget.** `_wanted` order key = distance x (1 + k x angle from the camera forward); keep a minimum all-round radius (about 1.2 sectors); build scatter for out-of-frustum sectors only when the queue is otherwise empty; replace "1 job per frame" by "jobs until 2-3 ms are used" and split jobs over 20 ms (max job is 138-224 ms on desktop). Make `is_ready_near`-style gating use the same order. | Does not change steady-state frame cost; it fixes the device being starved of foliage at 1-3 FPS, removes the 100+ ms hitches (P95/P99), lowers chunk-node count while the camera does not turn. | medium (pop-in when the camera whips round; mitigated by the all-round minimum) | `terrain_streamer.gd:203-244`, `scatter.gd:1070-1090` and `_refresh` |
| P7 | **Texture import of foliage/bark/props**: `compress/mode=0` lossless, no mips, uncompressed on the GPU -> VRAM compressed (ASTC 6x6 or ETC2 with alpha) with mipmaps. | Memory: foliage 24 MB -> ~4-6 MB; bark 6 -> ~1; props up to ~85 -> ~15 MB. Less texture bandwidth, better cache hit on minified cards. | medium: alpha-scissor needs coverage-preserving mips (the leaf shader's `scissor` comment already notes "thin out in the mips"); compare stills. | `game/reborn/textures/foliage_*.png.import`, `bark_*.import`, `props/*.import` (data only) |
| P8 | **Shadow receive pruning**: add `shadows_disabled` to the near foliage shaders (leaf/plant/bark; the far impostor shaders already have it) or fade it with distance; keep it on terrain near the hero so character shadows still land. | Removes the PCF lookup from every foliage pixel (only characters can be in the map). Small to moderate. | low for foliage; none for terrain if untouched | `reborn_leaf.gdshader:2`, `reborn_plant.gdshader:2`, `reborn_bark.gdshader:2` |
| P9 | **Water ring 6 and ring culling.** Replace the 220 km ring (52,338 tris, 64 % of water tris) by a 4-8 quad skirt or a ~500 tri ring; optionally split rings 0-5 into 4-8 tiles so tiles behind the camera are culled. | Water tris 82k -> ~30k (-63 %); primitives per frame -52k (about -8 % in Le-Wahi, -20 % in Ta-Wahi). Vertex/binning only, so the frame-time effect is small (low single-digit ms at most) [ESTIMATE]. | very low (beyond 32 km the sea is flat and fogged; `near` wave fade and `winfo` lookups are already 0/clamped there) | `water_system.gd:21-22,189-196`; verify the horizon seam visually |
| P10 | **Far representation**: do not instantiate sectors beyond ~1400 m (LOD4), let the far layer show; keep the far layer's mask/normal sampled at 16 m. Optionally merge LOD3 sectors into 2x2 super tiles sharing one material. | -15-20 draws, -15-20 materials/texture sets, -3 MB, fewer sectors to track. Small. | low-medium (loses the 2 m normal/mask detail at 1.4-1.5 km, about 2 px per texel) | `terrain_streamer.gd:23,27-28` |
| P11 | **Per-frame housekeeping**: write water ring positions only when the snapped cell changes (`water_system.gd:93-96`), `queue_redraw()` in the HUD only when text changes or at 10 Hz (`hud.gd:167`), avoid string-keyed `_wanted` allocation (cache key per sector as int). | A few hundred microseconds to ~2 ms of main thread. | very low | `water_system.gd`, `hud.gd`, `terrain_streamer.gd` |
| P12 | **Project hygiene**: positional shadow atlas size 0 (if the probe confirms the allocation), `import_s3tc_bptc=false` for the Android export. | Memory (up to 32 MB) and APK size. | none | `project.godot` (or stage-time edit in `stage.py`) |

Explicitly NOT proposed: blanket texture or density cuts, shorter draw distance, uniform foliage cells (rejected in the foliage bench), any change that
alters the visible output without a side-by-side.

Recommended order of work: P2 (measure) and P1a (identical output) and P3 first; then P4 and the P5 A/B; then P6 and P7; P8-P12 as tidy-up.

---------------------------------------------------------------------------------------------------------------------------------
## 9. Not verified / open items

* Exact terrain / water / foliage / character / UI draw split on the device: not available. The desktop census groups nodes by mesh name and
  prints the top 40 only; the draw split above is [ESTIMATE]. A grouped census (by parent node type) is part of P2.
* Per-sector main-thread instantiate cost and Jolt height-field build time were not measured.
* GPU behaviour statements (early-Z with `discard`, ring fragments rejected under terrain, light-loop cost, number of lights per object,
  PCF tap count, positional atlas allocation, physics step cap default, anisotropic default) are from engine knowledge, not from
  `docs/engine-reference/godot/` or a device trace. Confirm with Mali Streamline / `malioc` before building on them.
* Number of surfaces and triangle counts of the three characters (`generated/*.scn`) and actual HUD canvas draw count were not read.
* `scatter.gd` was read selectively (kinds, tiers, `_add_mmi`, `_process`, `_step`, `_add_collider`); `_build`, `_refresh` internals were not read line by line.
* Harness log notes one `ERROR: Condition "status < 0" is true. Returning: ERR_CANT_OPEN` at start-up (return code 0, views saved); not investigated.
* Census run: `chrt -i 0 ... terrain_render.gd -- arch_audit le_eye lake_of_fire --census --cost` in `/home/user/mnr_p0/native-godot/game`; evidence in the
  `/home/user/mnr_p0` tree under `production/qa/evidence/reborn/arch_audit/`; no tracked file was modified.
