# Android perf recovery: static shader and material audit (2026-12-17)

Scope: every shader in `native-godot/game/reborn/shaders` (14 `.gdshader`, 8 `.gdshaderinc`) plus the materials built in
`reborn/terrain/terrain_streamer.gd`, `reborn/terrain/scatter.gd`, `reborn/water/water_system.gd`. Static read of the audit tree
`/home/user/mnr_p0` (commit 6622878, Godot 4.7.2). Godot was not run. Nothing in this file is a measured number.

Evidence tags used below:
* **[F]** static fact, read from the file:line cited (tap counts, branches, render modes, import flags). Exact.
* **[E]** estimate of ALU cost. Method: scalar-op count, `hash21` ~12 ops, `vnoise` ~66 ops (4 hash + 18), `rockfield` ~610 ops
  (8 vnoise + 2 hash + ~60), `columns` ~230, `po_bed` ~270, SFU = sin/cos/pow/rsqrt class. Error band about +-35 %.
* **[H]** hypothesis about Mali/Forward Mobile internals. The `docs/engine-reference` folder does not cover Forward Mobile
  internals (depth pre-pass, lights per object, early-Z with discard), so these come from model knowledge and are unverified.
  They are marked so the on-device diagnostics in section 8 can confirm or kill them.

---------------------------------------------------------------------------------------------------------------------------------

## 0. Headline findings (read this first)

1. **The terrain fragment shader runs ~6.4k scalar ALU ops per pixel at EVERY distance and in EVERY biome [E]**, because the whole
   colour assembly (`reborn_terrain.gdshader:144-218`) is written as "compute all six regions, then weight-average", with no
   branch. 6 live `rockfield()` + 1 `columns()` (lines 152-157; ~3.9k ops), ~25 `vnoise` for ground/Le/Po patterns (~1.65k),
   `po_bed(po_rel_at())` with 8 `sin` and an 18-step loop for the Po bed colour (~0.4k) are executed on flat Ko snow, Ta ash and
   Le floor alike, and on the far block and the 750-1400 m LOD sectors. `band_fade` (line 146) only scales the result; it
   does not skip anything. The only distance gate in the shader is `vd < detail_end` (line 223, 260 m), which gates the array
   taps and the Le floor, not the procedural colour.
   Gating each term by the region weight it is multiplied by (and the rock block by `max(rockw, cliff) > 0`) gives a
   **bit-identical image** and cuts base ops by about 75-93 % depending on the scene (section 6, patch T1).
2. **Terrain taps: 8 per pixel at best, 35 at worst, of which up to 26 are anisotropic array taps [F]** (section 3). The "hex
   anti-tiling" is a 2-tap rotate-and-scale mix (`scan_a`/`scan_n`, lines 90-101). Both taps are always issued even where the
   mix weight `ak` is exactly 0 or 1 (about 40-45 % of the area [E]). Normal-scan taps keep being issued out to 260 m although
   mip averaging has flattened them to ~(0,0,1) long before.
3. **The 12-layer atlas is NOT sampled where a region does not use it [F]**: `gl`/`rl` pick one ground and one rock layer by
   dominant region (lines 227-234). Only the *procedural* branches of other biomes are paid for unconditionally.
4. **No shader uses `hint_screen_texture`, `hint_depth_texture`, `hint_normal_roughness_texture`, `depth_draw_always`, DEPTH write or
   alpha-to-coverage [F]** (grep over all 22 shader files, empty). No refraction or depth-fade in the water. The Environment
   (`reborn_main.gd:94-114`) has no SSAO/SSIL/SSR/glow/volumetric fog/DOF; only Filmic tonemap + depth fog + sky ambient. MSAA is
   0 (`project.godot:28`). So there is no hidden resolve pass in the shaders. Q4 answer: nothing forces extra passes except
   tonemapping (constant, small) [F]/[H].
5. **Nothing in the reborn scripts casts shadows [F]**: terrain (`terrain_streamer.gd:283`, `:483`), water (`water_system.gd:182`,
   `:491`), every scatter MultiMesh (`scatter.gd:1493`), village lines (`village_markers.gd:69`), sea ring (`reborn_main.gd:294`)
   are `SHADOW_CASTING_SETTING_OFF`; `reborn_main.tscn` has no mesh nodes. So the SHADOW-CASTER pass never runs a foliage
   fragment, and the 1024 px / 90 m sun shadow map (`reborn_main.gd:120-122`, `project.godot:26`) is probably empty, while
   every lit fragment within 90 m still pays the shadow-receive code [H]. Free diagnostic: `sun.shadow_enabled = false`.
6. **Foliage and bark textures are imported lossless with no mipmaps [F]** (`.import`: `compress/mode=0`, `mipmaps/generate=false`
   for `foliage_ovate.png`, `foliage_grass.png`, `bark_furrow.jpg`, `bark_furrow_n.jpg`, and the 24-view impostor atlases
   `props/rf_ceiba_imp_albedo.png` / `_normal.png`, 2048x768 RGBA8), while the shaders declare `filter_linear_mipmap(_anisotropic)`.
   That is 4 B/texel, no mip chain, every far leaf/impostor pixel minifies from level 0 (cache-hostile and aliased). The 4-view
   atlases (`*_imp4_*`) and the terrain arrays are already VRAM-compressed with mips. Only 8 of the `.import` files were sampled
   (one-liner to check all is in section 7).
7. **Ta-Wahi lighting**: 3 pool OmniLights (range 150 m, `water_system.gd:524-531`) + 9 flow lights (range 60 m, `:534-548`; hydrology
   has 79 path points -> `range(2,79,9)` = 9) + 1 light per waterfall (range 70 m, `:436-443`; 3 falls) = ~15 unshadowed omni lights.
   Forward Mobile caps lights per object at 8 omni [H]; a 256 m terrain sector near the lake sits inside many ranges, so every
   terrain pixel there runs up to 8 Burley+GGX light evaluations on top of the 6.4k ops. Lava pool (2-triangle quad, 397 x 347 m
   at y=5, `:512-521`, `lava_pool` size 320x280 x 1.24) is shaded with the same loop.
8. **Draw order / overdraw is unmanaged [H]**: no `render_priority` is set anywhere in the three scripts (grep empty), Mobile has
   no depth pre-pass, and terrain (has `discard` compiled in), lava pool (`discard`), foliage (alpha scissor + LOD-dither `discard`)
   all defeat early-Z *update*. Terrain is therefore probably fully shaded under trees and under the lava pool plane.

---------------------------------------------------------------------------------------------------------------------------------

## 1. Global render configuration [F]

| Item | Value | Where |
|---|---|---|
| Renderer | `mobile` (Forward Mobile) | `project.godot:23-24` |
| MSAA 3D | 0 | `project.godot:28` |
| Sun shadow | enabled, ORTHOGONAL, max distance 90 m, atlas 1024 | `reborn_main.gd:120-122`, `project.godot:26` |
| Anisotropic level | not overridden in project.godot (engine default applies; `filter_linear_mipmap_anisotropic` samplers use it) | grep empty |
| Environment | sky ambient (radiance 32), Filmic tonemap exposure 0.82, depth fog density 0.0001; **no** SSAO, SSIL, SSR, glow, volumetric fog, DOF, adjustments | `reborn_main.gd:94-114` |
| 3D scale | 1.0 (native 2304x1440) | `reborn_main.gd:130`, lead's probe |
| Lights | 1 sun + ~15 unshadowed OmniLight3D (Ta-Wahi data) | `water_system.gd:436-548` |
| Shader globals | 8 canopy globals incl. 4 textures (`canopy_gap`, `canopy_reg_a/b`, `canopy_water`) | `canopy.gdshaderinc:7-14`, `project.godot:37+` |
| `render_priority` | never set in terrain_streamer / scatter / water_system | grep empty |
| Transparency | water/river/fall/foam are `blend_mix` + `depth_draw_never`; everything else opaque or alpha scissor | shader `render_mode` lines |

---------------------------------------------------------------------------------------------------------------------------------

## 2. Catalogue: shader / material by shader

Legend: taps = texture fetches per fragment (best / worst path); "aniso" = array or 2D sampler declared
`filter_linear_mipmap_anisotropic`; varyings = explicit `varying` floats (+ implicit VERTEX/NORMAL/UV interpolants the shader reads).

| Shader (lines) | Scene objects using it | render_mode / blend | Fragment taps best / worst | Noise / hash evals | TIME | Derivs | discard / alpha | Varyings | Vertex-stage taps | Shadow-caster pass |
|---|---|---|---|---|---|---|---|---|---|---|
| `reborn_terrain.gdshader` (356) | ~88-108 terrain sectors (one ShaderMaterial each, LOD strides 1/2/4/8/16 at 150/330/750/1400 m, `terrain_streamer.gd:266-283`, `:311-316`); 1 far block (`:456-483`, `is_far`, `far_drop` 0.6, skirt 24) | cull_back, burley, schlick_ggx; opaque | 8 / 35 (array taps 0 / 26) | ~85 vnoise (~340 hash21) + 8 sin (po_hash) + 1 sin ripple | only through `canopy_light` fleck (under Le roof, line 350) | `dFdx/dFdy(luv)` lines 288-289 (non-uniform flow) + implicit derivs of every `texture()` array tap | `discard` for far block only (line 127) but compiled into every sector draw | 5 explicit (wpos 3, tuv 2) + VERTEX + NORMAL | 1 `texelFetch` R32F per vertex (line 117) | none: `cast_shadow` OFF |
| `lava.gdshader` (129) | Lake of Fire pool (mode 2, one 397x347 m quad, `water_system.gd:512-521`); lava river ribbons (mode 0, `:292`; 2 flow + 2 outflow segments); lava falls (mode 1, `:417`, 2 sheets) | cull_disabled, lambert, schlick_ggx; opaque | mode 2: 1 / 1; mode 0,1: 0 / 0 | mode 0,2: 5 vnoise + 9-cell Voronoi (9 hash22, 18 sin) ; mode 1: 5 vnoise | everything animates with TIME (plates wander, pulse, vary) | none | pool: `discard` where lava depth < 0.03 (line 102) | 5 explicit (vspeed, wpos 3, vdist) + UV | 0 (vdist = `length(MODELVIEW*VERTEX)`) | none |
| `water_surface.gdshader` (123) | 7 sea rings (cell 5..2700 m, half 120..220000 m, `water_system.gd:21-22,190-195`, 82k tris resident), calm lakes/marsh film (body 1) | blend_mix, depth_draw_never, cull_back, lambert, ggx; transparent pass | 3 / 3 (winfo, wnrm x2) | 2 vnoise (foam) + 4-wave loop (4 sin, 4 cos, 4 sqrt) + 3 sin | all (waves, foam, swash) | none | `discard` for calm/lava areas on the sea (lines 75-80) | 2 explicit + implicit | 1 `textureLod` (winfo, body 0, line 57) + 2 wave sums | none |
| `water_river.gdshader` (62) | river ribbons (`_river_mat`) | blend_mix, depth_draw_never, cull_disabled; transparent | 2 / 2 (wnrm x2, mipmapped 256^2) | 2 vnoise | all (scroll) | none | none | 5 + UV | 0 | none |
| `water_fall.gdshader` (47) | 3 water fall sheets (draped meshes, `water_system.gd:417-422`) | blend_mix, depth_draw_never, cull_disabled; transparent | 0 / 0 | 4 vnoise | all | none | none | UV only | 0 | none |
| `water_foam.gdshader` (27) | plunge-pool foam quads (PlaneMesh, `:430`) | unshaded, blend_mix; transparent | 0 / 0 | 2 vnoise + 2 sin | all | none | none | UV | 0 | none |
| `reborn_plant.gdshader` (158) | merged bark+leaf plants: Le trees' 3 mesh LODs (`_model_plant_material`, `scatter.gd:877-903`), understory trees, ferns, herbs, logs, roots, patches, grass, seedlings, fungi, litter (`_plant_material`, `:857-870`) | cull_disabled, burley, ggx; alpha scissor (`ALPHA_SCISSOR_THRESHOLD`, line 157) | leaf path 1 / 1, bark path 2 / 2 (aniso, lossless, no mips) | leaf: under roof 2 cn_noise + 2 sin; bark: 4 sin mottle + 4 derivative vec ops | fleck term only under roof | `cotangent_frame` 4 vec derivs (bark path) | alpha scissor, LOD-dither `discard` (line 115), bark back faces via `ALPHA = FRONT_FACING` | 18 explicit + UV + NORMAL + VERTEX = ~26 floats | 0 (but per-vertex `canopy_cover()` = 4 `textureLod` when `use_custom` = 0, line 80) | none (cast OFF) |
| `reborn_leaf.gdshader` (104) | standalone leaf cards; source of leaf uniforms copied into the merged plant | cull_disabled, burley, specular_disabled; alpha scissor | 1 / 1 (lossless 1024^2, no mips) | under roof 2 cn_noise + 2 sin | fleck | none | scissor + LOD discard (line 75) | 16 explicit (incl. unused `up_n` vec3) + UV + NORMAL | 4 per vertex when `use_custom` = 0 (line 67) | none |
| `reborn_bark.gdshader` (88) | standalone bark; source of bark uniforms | cull_back, burley, ggx | 2 / 2 aniso, lossless 512^2 | 4 sin mottle (+ 2 cn_noise under roof) | fleck | 4 vec derivs | LOD discard | 10 explicit + UV + NORMAL + VERTEX | 4 per vertex (line 45) | none |
| `reborn_impostor_atlas.gdshader` (134) | Le-Wahi far trees: ceiba 240-2200 m, gelmi 240-2000, banyan 240-1800, mid-storey gelmi/kobalt from 120 m to 1400-1500 m (`scatter.gd:51-64`, `:910-931`) | cull_disabled, shadows_disabled, specular_disabled, burley; scissor by `discard` (line 105/115) | 24-view: 4 / 8; 4-view: 2 / 4 (24-view atlases lossless, no mips) | under roof 2 cn_noise + 2 sin | fleck | none | `discard` on alpha, LOD discard | ~28 explicit (+ VERTEX, COLOR) | 4 when `use_custom` = 0 (line 82); `atan`/`asin` per vertex | none |
| `reborn_impostor.gdshader` (118) | generic far crowns/cones/rocks/spires for non-Le kinds (e.g. quiver tree, pine_small, pachira in Po/Ko) | cull_disabled, shadows_disabled, lambert | 0 / 0 | shape 0: 7 x (3 sin hash + 1 vnoise) + 3 vnoise ~ 0.8k + 21 sin; shapes 1-3 trivial | none | none | `discard` outside silhouette (line 113) | 11 | 0 | none |
| `reborn_prop.gdshader` (79) | rocks, boulders, basalt columns, sea stacks, granite/sandstone/basalt cliff walls (`scatter.gd:742, 966-978`), Po buttes with `po_strata` | cull_back, burley, ggx; opaque | 6 / 6 always (3 axes x albedo+normal, aniso arrays) | po_strata only: 2 po_vn (8 sin) + 18-step loop; canopy_light under roof | fleck | implicit | none | 14 | 0 + per-vertex `canopy_cover()` 4 taps (line 46) | none |

Notes on the table:
* `fol_lod_drop` (foliage_lod.gdshaderinc:69-75) is free when `lod_mode` is 0 or outside a fade zone (no fetch; the 16-entry Bayer array is only read in the zone).
* `reborn_leaf`/`reborn_bark` are the source materials for `_plant_material` (`scatter.gd:857-870`); I could not prove from the greps whether any kind still draws them directly. Their cost is the same code as the leaf/bark branches of `reborn_plant`.
* Foliage vertex stage (wind v2): 3 + 3 sin per vertex + `crown_tone()` (3 sin hashes) + `var_t` hash + `canopy_cover` (4 taps, 2 cn_noise) per vertex when `use_custom` = 0. `canopy_cover(org.xz)` is per instance but evaluated per vertex. Roughly 0.5k ops + 4 taps per foliage vertex [E]; with ~0.3 M foliage triangles in Le-Wahi this belongs to the resolution-independent ~37 ms, not to the per-pixel cost.

---------------------------------------------------------------------------------------------------------------------------------

## 3. Q1: `reborn_terrain.gdshader` in detail

### 3.1 Tap budget per pixel [F]

| Stage | Taps | Lines |
|---|---|---|
| far block only: `loaded_mask` (nearest) then `discard` | 1 | 124-129 |
| `nmap`, `mmap` (bilinear, no mips) | 2 | 130, 135 |
| `region_a`, `region_b` | 2 | 141-142 |
| `canopy_cover()`: `canopy_reg_a`, `canopy_reg_b`, `canopy_gap`, `canopy_water` (`textureLod`), executed for every pixel inside the canopy rect, i.e. all island terrain, all biomes | 4 | 349, canopy.gdshaderinc:34-46 |
| ground scan (`vd < 260`, `rockmix < 0.98`, `lwt < 0.95`): albedo x2 + normal x2 (the 2 "anti-tile" taps) | 4 | 239-246, 90-101 |
| rock triplanar (`rockmix > 0.02`), per axis with `w > 0.04`: albedo x2 + normal x2 | 4 per axis, 12 max | 248-275 |
| Le floor, litter: albedo+normal; `vd < 70`: +2 for the rotated second sample | 2-4 | 293-304 |
| Le floor, wet / moss / bank: 2 each when weight > 0.02 | 0-6 | 305-322 |
| `shore_sd()` for the Le floor | 1 | 282, 107-112 |

Best path (any pixel with `vd >= 260 m`, which includes the far block and LOD2-LOD4 sectors): **8 taps** (9 on the far block), 0 array taps.
Typical near flat Po/Ko/Ta ground: 12 taps (4 array taps).
Typical near Le floor: 13-19 taps (4-10 array taps incl. `shore_sd`).
Cliff/rock: 8 + 8..12 (+4 in the ground/rock blend zone) = 16-24.
Worst: 8 + 4 (ground) + 12 (rock) + 10 (Le) + 1 (shore) = **35 taps, 26 of them anisotropic array taps** (needs a Le slope pixel with both rock and ground weights, e.g. river bank cliffs).
Each anisotropic trilinear array tap can cost up to ~8 bilinear fetches at 4x anisotropy [H, depends on the engine default anisotropy level and footprint]. Terrain textures are VRAM compressed 4096x3072 sliced 4x3 = 12 layers x 1024^2 with mips (`terrain_albedo.jpg.import`: `compress/mode=2`, `slices 4x3`).

### 3.2 Procedural ALU per pixel [E]

Unconditional (every terrain pixel, every distance, every biome):

| Block | Lines | Cost |
|---|---|---|
| `nz` (3 vnoise), `macro` (1) | 144, 149 | ~0.26k |
| 6 live `rockfield()` (st_ta, ga, po, le, ko, on) + `columns()` | 152-157, 69-79 | ~3.9k |
| `strata2` (7th rockfield, line 158) | 158 | 0 (never read; the driver removes it) |
| ground patterns: g_ga (1), g_po (1+1+9), Le block (8), po_streak (1) | 165-198 | ~1.4k |
| `po_bed(po_rel_at())`: 8 `sin`, 18-step mix loop | 161, po_strata.gdshaderinc:23-35 | ~0.4k |
| `canopy_cover()` in-rect: 4 taps + 2 cn_noise | 349 | ~0.17k |
| region blends (6 x 2 vec3 weighted sums), snow, shore, seabed | 193-218 | ~0.3k |
| **Total base** | | **~6.4k scalar ops, ~10 SFU** |

Detail path adds (`vd < 260`): +0.3k flat ground; +0.6k rock triplanar; +1.2k Le floor incl. the micro-relief block (8 vnoise, lines 334-343) and the `ak` and patch noises.
Engine-generated lighting on top: Burley + GGX, sun with shadow receive, sky ambient radiance sample, fog, plus up to 8 omni lights in Ta-Wahi (~0.1-0.15k each) [E, H].

### 3.3 Is the expensive path used for the far block and the 750-1400 m sectors? **Yes.**

* All sectors and the far block use the same shader, same code path. There is no distance-based cheap path for the procedural colour.
  `terrain_streamer.gd:311-316` only swaps the mesh (stride) and `skirt_m`; the material is identical for LOD 0 and LOD 4.
* `band_fade` (line 146) goes to 0 beyond 480 m or below 22 deg slope; the code then evaluates 6 rockfields and multiplies them by 0.
  The result of `mix(0.5, rockfield(..), 0.0)` is exactly 0.5; the work is wasted. `rock` itself (line 203-204) is blended with
  weight `max(rockw, cliff)` which is exactly 0 for slope below ~26 deg and no cliff mask, so on flat terrain the whole rock block is dead work.
* `vd < detail_end` (line 223) cuts array taps and the Le floor beyond 260 m, and `dfade` (line 224) fades the scan result from 91 m to 260 m,
  but between ~200 m and 260 m the taps are all issued while their contribution is below ~10 % (smoothstep fade).
* The far block only visibly renders beyond the load radius (1500 m; its pixels under loaded sectors take the `discard` at line 127 after one tap), so
  it never reaches the detail branch; its whole cost is the 6.4k base ops, for the entire horizon band of terrain.

### 3.4 Other-biome layers: sampled or not?

* **Array layers**: one ground layer and one rock layer are selected by dominant region (`gl`, `rl`, lines 227-234). Other biomes' layers are not fetched. Good.
* **Procedural biome branches**: all six regions' ground colours and rock tones are computed regardless of weight (lines 152-157, 164-192, 195-202) and then blended
  by `ra`/`rb` weights (lines 193, 203). This is "blend all", not dynamic branching: the main waste. At a pure Ko pixel `ra.rgba = 0`, so Ta/Ga/Po/Le/On terms are multiplied by 0.
* **Canopy**: `canopy_cover()` re-reads the same biome weights from `canopy_reg_a/b` (canopy.gdshaderinc:34-35) although `region_a/b` were fetched at lines 141-142 (the file comments label both "ta ga po le / ko onu"; equality of the two textures is **not proven** here), then computes the gap and water terms even where `le` is 0 (the result `smoothstep(0.40, 0.75, le)` is exactly 0 for `le <= 0.40`).

### 3.5 Cost of the named features

| Feature | Cost | Evidence |
|---|---|---|
| "Hex anti-tiling" | not hex: 2-tap rotate/scale mix; every scan sample = 2 taps (albedo) + 2 (normal), always both even when `ak` is 0 or 1 (`ak` = smoothstep(0.35, 0.65, vnoise), ~40-45 % of area saturated [E]) | 90-101, 225 |
| Triplanar | 3 axes x 4 taps, per-axis gate `w > 0.04` (lines 256, 261, 266): typical 1-2 axes on cliffs, 3 axes only near 45 deg normals | 248-275 |
| Normal-map taps | half of all scan taps; contribution multiplied by `detail_normal * dfade` (344) | 96-101, 243-245 |
| Region/layer blending | 6-way weighted sums computed for all pixels | 193, 203 |
| Canopy shading | taps + noise per pixel (all biomes); `canopy_light` itself exits early when cover is 0 (canopy.gdshaderinc:65-67), so only Le pays the fleck noise | 349-351 |
| Macro/colour maps | no macro texture; `macro` is 1 vnoise; colour comes from `mmap`/`region` (4 bilinear taps) | 135-142, 149 |
| Derivatives | `dFdx/dFdy(luv)` are computed inside `if (lwt > 0.02 && dfade > 0.0)` (line 281-289), i.e. non-uniform control flow; the `texture()` array taps are also inside branches and use implicit derivatives (undefined at branch edges on quads) | 281-289, 241-275 |

### 3.6 Vertex stage

1 `texelFetch` of an R32F nearest texture per vertex, one matrix multiply; per sector LOD 0 = 129 x 129 vertices, LOD 1 = 65^2, ... LOD 4 = 9^2 (`_grid_mesh(per / stride ...)`, `terrain_streamer.gd:340-341`). Insignificant against the fragment cost [E]. The `custom_aabb` is set (line 281) so culling is correct.

### 3.7 Discard compiled into every sector draw [H]

`discard` at line 127 is only reachable when the `is_far` uniform is true, but it is compiled into the one shader used by all ~100 sector draws. On Mali, a shader that contains `discard` cannot update the depth buffer early and cannot be killed by later covering geometry (forward pixel kill). Splitting a far variant (patch T4) removes `discard` from the sector shader. Benefit depends on draw order, which is unmanaged; test, do not assume.

---------------------------------------------------------------------------------------------------------------------------------

## 4. Q2: lava and water

### 4.1 `lava.gdshader`

* **Pool (mode 2)**: 1 `winfo` tap (`texture`, bilinear, line 100) + `discard` when depth < 0.03 (lines 101-104). Noise: domain warp 2 vnoise (106), Voronoi `plates()` with the full 3x3 loop (9 `hash22`, 9 `length`, 18 `sin`, lines 42-63), `w` (115), `vary` (116), `crust` (123) = 5 vnoise. ~1.0k ops, ~19 SFU [E]. All TIME dependent. Opaque, no blending, no screen/depth reads.
* **Distance LOD is only cosmetic**: `fade = smoothstep(120, 700, vdist)` (76) makes the pattern average out (122) but `plates()` and all noise run at any distance. Beyond 700 m `fade = 1` and `heat` is exactly `avg`; the only thing the pattern still drives is the hot-core tint `pow(crack, 2)` (line 124). So the 1.0k ops are nearly wasted there (patch L1, near-exact beyond ~1000 m). The Lake of Fire quad is 397 x 347 m, so for a rim camera most lava pixels are < 500 m away and this early-out does not help that scene; mid-range savings need approximations (L1b-L1d in `lava_water_patches.md`).
* **`vdist` is wrong on the pool** [F]: it is computed per vertex (`length(MODELVIEW_MATRIX * VERTEX)`, line 68) and linearly interpolated across **two** triangles 397 x 347 m wide. Distance is not linear across a large triangle, so `fade`, `wob` and the crack width `w` (line 115) are mis-evaluated over most of the pool. Using `length(VERTEX)` in the fragment (view-space position) is cheaper than the varying and correct. This also changes the look slightly (more cracks near the camera): flagged as a visual change.
* **Pool overdraw [H]**: terrain basin pixels below the plane (`level_m` 5 m) are shaded at ~6.4k ops and then overwritten by the pool quad when the terrain draws first. The pool has `discard` so it cannot be drawn first and hide the basin through early-Z. Fix directions: a pool mesh that follows the outline (drops the discard), or `render_priority` negative on the pool so the basin is depth-rejected (test, since draw order is by sort key).
* **Rivers (mode 0)** and **falls (mode 1)**: same compiled shader; uniform `mode` branches are coherent, but register allocation is the max over all modes (Voronoi path), which can lower occupancy for the cheap falls too [H].
* **Vertex**: 2 + a few triangles; negligible.
* **Lights**: 3 pool lights (energy 2.0, range 150 m) + 9 flow lights (1.4, 60 m) + 3 fall lights (2.2, 70 m), all `shadow_enabled = false`. Per-fragment cost is paid by the pool quad itself and all neighbouring terrain/prop/foliage fragments.

### 4.2 Water shaders

| Shader | Per-fragment | Notes |
|---|---|---|
| `water_surface` body 0 (sea) | 3 taps (1 bilinear `winfo`, 2 mipmapped normal) + `waves(.., 4)` (4 sin, 4 cos, 4 sqrt; the sqrt is constant-foldable) + 2 vnoise + ~3 sin + pow(x, 4) + 3 normalize = ~0.6k ops, ~16 SFU [E] | `blend_mix`, `depth_draw_never`: tile-memory blend, no resolve. `nfade` (line 83) is 0 beyond 700 m but the taps and the 4-wave loop still run (amp = 0, detail = 0 then): exact early-out W1. `fn` (2 vnoise, line 105) is only needed near shores or crests. |
| `water_surface` body 1 (lakes) | same code path | `discard` if `calm < 0.5` (line 78) |
| `water_river` | 2 taps + 2 vnoise ~0.25k | only along ribbons |
| `water_fall` | 4 vnoise ~0.3k | small coverage |
| `water_foam` | 2 vnoise ~0.15k | small coverage |

* **No refraction, no reflection probe, no depth fade, no `hint_screen_texture`/`hint_depth_texture`**: the "depth" in the water is baked into `winfo` (R channel). Q2 hidden-resolve concern: not present [F].
* **Sea rings, 7 draws**: `body == 0` vertex stage = 1 `textureLod` + `waves(1)` + `waves(2)` (`water_system.gd` mesh 82k tris resident, ~41k vertices): negligible per frame [E]. The rings are transparent and sorted by object origin; they all sit at the same snapped origin (`water_system.gd:94-96`), so sort order between rings is arbitrary (overlap only 2 cells wide, not a cost issue).
* **Coverage**: sea pixels cost only where the sea is above the terrain depth (early-Z test works even with `discard`); inland scenes (Ta rim, Po basin, Ko valley) see little sea. Le-Wahi rivers are thin ribbons.

---------------------------------------------------------------------------------------------------------------------------------

## 5. Q3: foliage shaders

| Item | Finding |
|---|---|
| Alpha scissor vs blend | **Scissor everywhere** (`ALPHA` + `ALPHA_SCISSOR_THRESHOLD`: leaf 80, plant 157, atlas impostor `discard` 105/115) plus LOD-dither `discard`; no blending, no sorting, no depth pre-pass (Mobile) [H] -> overdraw is paid in full shading cost per layer. |
| Fragment cost per layer | leaf card: 1 tap + ~0.2k (open) to ~0.45k (under roof: 2 cn_noise, 2 sin, tint) + lighting with `BACKLIGHT` (extra transmittance term) [E]. Plant bark path: 2 aniso taps + `cotangent_frame` + mottle sin ~0.5k. |
| Atlas impostor | 24-view layout 4 albedo taps, scissor, then 4 normal taps = 4..8 taps, ~0.35k + lighting. The quad is the whole bounding **sphere** square (`sphere_d`, `dsz`, lines 53-54), so large parts are alpha 0: those pixels are shaded up to the discard. Trees at 240-2200 m (`scatter.gd:51-64`) make this the main far-forest overdraw source in Le-Wahi. |
| Per-pixel canopy shading | `canopy_light_r` early-outs when `c <= 0.001` (canopy.gdshaderinc:65-67): free in the open, upper crowns and every non-Le scene; under the roof it is 2 `cn_noise` + 2 `sin` + smoothsteps. |
| Wind (vertex) | v2: 3 sin (travelling gust) + 3 sin (flutter) + distance cut `wind_fade` 70/150 m that returns before any trig for far instances (foliage_wind.gdshaderinc:44-48). Legacy (default `wind_mode` 0): 6-7 sin per leaf vertex. Cheap relative to the fragment side. |
| Per-vertex canopy lookup | when `use_custom` = 0 (default, `foliage_common.gdshaderinc:8`) `canopy_cover(org.xz)` runs per vertex: 4 `textureLod` + 2 cn_noise + ~40 ops (leaf 67, plant 80, bark 45, atlas 82, prop 46). Instance-constant but not hoisted. `use_custom = 1` removes it but the custom-data path was already evaluated and rejected (foliage-bench-2026-12-17.md); not re-proposed. |
| Varyings | plant ~26 floats/vertex (18 explicit + UV + NORMAL + VERTEX), leaf 21, bark 18, atlas ~35 (4 vertices per quad). `up_n` in `reborn_leaf` (line 23) is a constant `(0,1,0)` never read in fragment [F]. Varying write/read traffic is the tiler's per-vertex bandwidth. |
| Textures | `foliage_*.png` 1024^2 RGBA8 **lossless, no mips** (4 MiB each); `bark_*(_n).jpg` 512^2 lossless, no mips; `rf_*_imp_(albedo/normal).png` 2048x768 lossless, no mips (6.3 MiB each, 24-view default `imp_views=24`, `foliage_config.gd:77`); the 4-view `*_imp4_*` atlases are `compress/mode=2` + mips. Samplers say `filter_linear_mipmap(_anisotropic)`. With no mip chain every minified fetch reads level 0 [F]. |
| Props (`reborn_prop`) | always 6 aniso array taps (3 axes x albedo+normal, lines 57-61), no per-axis gate, no distance taper; cliff walls fade at 800-900 m (`scatter.gd` kinds `cliff_*`, `fade` 800/900), so a granite cliff at 500 m pays all 6 for a surface whose mip level is already near the layer's mean. Large coverage in Ko/Ta cliff views. |
| Generic impostor | shape 0 evaluates 7 blobs with 3 `sin` hashes each (they depend only on the flat `ivar`) and a `vnoise` per blob **before** the inside test (line 78); ~1.6k ops + 21 sin per pixel [E]. Used for non-Le far trees; low coverage in the four scenes. |
| Shadow-caster pass | not executed: all MMIs and meshes are `SHADOW_CASTING_SETTING_OFF`. If someone enables shadows later: the scissor/`discard` shaders require the fragment in the shadow pass (alpha), the cost then is the leaf tap + LOD discard per caster layer [H]. |

Overdraw risk ranking in Le-Wahi: understory (patch_seed 20/ha-class density, litter 22, grass 9, ferns 14, herbs, fronds; all `reborn_plant` leaf cards with scissor) near the camera (fade 40-170 m) and the atlas impostor quads (240-2200 m).

---------------------------------------------------------------------------------------------------------------------------------

## 6. Q4: things that force extra passes or break early-Z on Forward Mobile

| Item | Present? | Evidence / note |
|---|---|---|
| `hint_screen_texture` | no | grep, all 22 files |
| `hint_depth_texture` | no | grep |
| `hint_normal_roughness_texture` | no | grep |
| `depth_draw_always`, DEPTH write | no | grep; water uses `depth_draw_never` |
| alpha-to-coverage / MSAA interaction | no | `msaa_3d = 0` (`project.godot:28`) |
| SSAO, SSIL, SSR, glow, volumetric fog, DOF, adjustments | no | `reborn_main.gd:94-114` |
| Tonemap | yes (Filmic) | one full-screen pass reading the HDR colour buffer (resolve + read): constant, ~13 MB at 2304x1440 per direction [E] |
| Fog | yes, depth fog | per fragment exp, ~10 ops |
| Sky | procedural, radiance 32 | background pass only on pixels not covered; ambient from sky = 1-2 cube taps per lit pixel [H] |
| Sun shadow with no casters | probable | `reborn_main.gd:120-122`; all scatter/terrain/water casters are OFF [F]; per-fragment shadow-receive code is paid anyway [H] |
| ~15 omni lights, no shadows | yes | `water_system.gd:436-548`; Mobile limit 8 omni per object [H] |
| `discard` in opaque shaders | terrain (far), lava pool, all foliage | defeats early depth update on Mali [H] |
| Depth pre-pass | none on Mobile [H] | so terrain under trees and under the lava pool is shaded then overwritten |
| `render_priority` | never set | grep |

Conclusion: the shaders do not force resolve passes. The extra cost is **ALU in the terrain shader, lighting loops, overdraw, and texture bandwidth/cache behaviour of uncompressed no-mip foliage textures**.

---------------------------------------------------------------------------------------------------------------------------------

## 7. Ranking: per-pixel cost x screen coverage, for the owner's scenes

Coverage figures are **guesses** (no camera data available statically); they only rank, they do not predict ms. Unit: k scalar ops
per screen pixel (cost x fraction of the 3.32 MP covered by shaded fragments, including overdraw layers where stated). The measured
resolution-dependent cost for Le-Wahi is ~260 ms per MP (lead's two-point fit), i.e. ~41k lane-ops per pixel if everything were ALU on an
assumed Mali-G68 MP5 (~5 cores x 32 FP32 lanes at ~1 GHz; spec from memory, unverified). The terrain's 6.4k is a sixth to a third of
that; the rest is plausibly lighting, overdraw and texture cost. Treat as a consistency check, not evidence.

| Rank | Item | Ta-Wahi lava rim | Le-Wahi forest | Po-Wahi dunes | Ko valley snow | Why |
|---|---|---|---|---|---|---|
| 1 | **Terrain base colour** (`reborn_terrain`) | 6.4k x ~0.5 = 3.2 (+ light loop) | 6.4k + detail ~1.2k x ~0.7-1.0 shaded (no pre-pass) = 5.3-7.6 | 6.4k x ~0.9 = 5.8 | 6.4k x ~0.9 = 5.8 | unconditional blend-all path + up to 26 array taps |
| 2 | **Lighting loop** (Burley+GGX, sun shadow receive, <=8 omni) on all lit materials | 8 omni on terrain, lava, props = +0.8-1.2k x ~0.7 | sun + ambient only ~0.3k x 1.0 | ~0.3k | ~0.3k | `shadow_enabled` with no casters; ~15 omni in Ta |
| 3 | **Lava pool / river** | ~1.0k + 8 lights x ~0.2 = ~0.4 (+ basin overdraw of rank 1) | none | none | none | 9-cell Voronoi + 5 vnoise, TIME, `discard` |
| 4 | **Foliage leaf-card layers** (plant/leaf) | low | 0.45k x 4-8 layers x ~0.7 = 1.3-2.5 | low | low | scissor overdraw, uncompressed no-mip tex |
| 5 | **Atlas impostor quads** (`reborn_impostor_atlas`) | none | ~0.5k + 8 taps x 3-6 layers x ~0.3 = 0.5-0.9 | none | none | sphere-sized quads, shaded then discarded |
| 6 | **Props triplanar** (`reborn_prop`) | basalt cliffs 6 taps + 0.2k x ~0.1 | low | buttes/boulders, `po_strata` ~0.6k x ~0.1 | granite cliffs 6 taps + 0.2k x ~0.15 | 6 aniso taps, no gating |
| 7 | **Sea rings** (`water_surface`) | low | rivers/lake minor | coast only | none | 0.6k x small coverage |
| 8 | falls, foam, generic impostor, bark | minor | minor | minor | minor | small coverage |

By scene: Ta-Wahi = terrain + 8-light loop + lava; Le-Wahi = terrain + foliage layers (+ impostor overdraw); Po-Wahi and Ko = terrain almost alone (+ prop cliffs in Ko). **Terrain base colour is the first target in every scene.**

To confirm the `.import` finding for all foliage/bark/impostor textures run (read-only):
`grep -L "compress/mode=2" /home/user/mnr_p0/native-godot/game/reborn/textures/*.import /home/user/mnr_p0/native-godot/game/reborn/props/*.png.import`

---------------------------------------------------------------------------------------------------------------------------------

## 8. Rewrite proposals (quality-preserving) and diagnostic variants

Patch text and diagnostic shaders are in
`/tmp/claude-0/-home-user-Obamium-and-Maddoc/bd6aa516-b9cf-5f2e-b4f4-d0cb77bc8621/scratchpad/shader_patches/` (scratchpad: copy anything you keep).
Files: `terrain_patches.md` (T1-T4), `lava_water_patches.md` (L1, L2, W1), `props_foliage_patches.md` (P1, F1, F2), and the
`diag_*.gdshader` files. None of this was compiled or run.

### 8.1 Patches

| ID | Target | Change | Expected reduction | Visual risk |
|---|---|---|---|---|
| **T1** | terrain 144-218 | Gate region terms by weight (`ra.r > 0.0` ...), `po_bed` by `ra.b`, Le block by `ra.a`, whole rock block by `max(rockw, cliff) > 0.0`, each rockfield also by `band_fade > 0.0`. Terms with weight exactly 0 contribute exactly 0, so output is **bit-identical**. Branches are coherent (smooth bilinear region/slope fields). | Base 6.4k -> ~0.45k (Ko flat, -93 %), ~0.5k flat Ta (-92 %), ~1.6k Po (-75 %), ~1.3k Le floor (-80 %), +0.6-1.2k per rock region on slopes. 0 taps change. | none (identical output); region borders cost the sum of the 2 regions present |
| **T2** | `canopy_cover` | After reading `canopy_reg_a/b`, `if (le <= 0.40) return 0.0` before `canopy_gap`, noise, water taps (exact); optional: take `region_a/b` values from the terrain's own taps (needs proof the two textures match). | non-Le: -2 taps (or -4), -~0.14k ops; Le: 0 | none |
| **T3** | `scan_a/scan_n` and call sites | (a) derivatives computed once at top level (`dFdx(wpos)`), `textureGrad` inside branches; (b) skip the tap whose mix weight is exactly 0 (`ak < 0.001` skip b, `ak > 0.999` skip a); (c) skip normal-scan taps beyond ~120-150 m (mip-averaged to flat). | (b) ~22 % fewer scan taps [E]; (c) halves array taps in 150-260 m; (a) removes undefined-derivative quads at branch edges | (a) none, (b) none, (c) low (A/B at 150-260 m on Le floor and cliffs) |
| **T4** | `is_far` | Split `reborn_terrain_far.gdshader` via `#define TERRAIN_FAR` + shared include; sector shader loses `discard`; far shader drops the whole detail path and uses `specular_disabled` (distance fog covers it). | far block: same as T1; sectors: early-Z update returns (benefit [H]) | far: none expected (specular under fog) ; needs one A/B screenshot |
| **L1** | lava | Beyond ~1000 m skip `plates`, warp and `w`/`vary` noise (`edge = 1.0`, constant hot tint). Mid-range (rim) variants L1b-L1d (2x2 Voronoi, drop warp > 150 m, baked noise tap) are approximations. | beyond 1000 m: ~1.0k -> ~0.1k per pixel (-90 %); **no gain for rim views < 500 m**; L1b-d: -0.2..-0.5k [E] | beyond 1000 m: faint orange/yellow tint modulation lost; L1b-d: crack shape changes slightly, A/B needed |
| **L2** | lava | `vdist = length(VERTEX)` in fragment (fixes the 2-triangle interpolation error); optional pool outline mesh instead of `discard`. | removes one varying; correct LOD distance | pool near-field cracks get more detail (more correct) |
| **W1** | water_surface | `nfade <= 0.0` skips `waves(.., 4)` + 2 `wnrm` taps (exact: result is the flat sea normal); compute `fn` only where `edge`, `lines` or `caps` can be non-zero. | beyond 700 m: -2 taps, -~0.25k ops, -10 SFU; deep open sea: -0.13k | none (exact) |
| **P1** | `reborn_prop` | Gate each triplanar axis with `w > 0.04` like the terrain; beyond ~80 m use the dominant axis for albedo only (normal skipped). | 6 taps -> 2-4 near, 1 far (-50..-85 %) | low (blend seams on curved props; use soft threshold) |
| **F1** | foliage / bark / impostor textures | Re-import `foliage_*.png`, `bark_*`, `*_imp_*.png` as VRAM compressed with mipmaps (like the already-compressed `*_imp4_*`); keep `fix_alpha_border`; for thin blades keep the existing lower `scissor` or bake alpha-coverage-preserving mips offline. | texture bandwidth /4..8, cache-friendly minification; fixes far-leaf aliasing | medium: alpha-cutout edges can thin in mips (the grass comment at `scatter.gd:835` suggests this was seen); verify on grass, fronds, fungi |
| **F2** | atlas impostor | Replace the sphere-square quad with a trimmed polygon (8-12 vertices around the alpha silhouette of the atlas) | ~30-50 % fewer shaded-then-discarded pixels on impostors [E] | none (cropped area is alpha 0) |
| **F3** | foliage varyings | Remove unused `up_n` (leaf); pack `cn_cov`/`cn_h`/`fol_ao`/`tone`/`var_t` into vec4s | -3..6 floats per vertex | none |
| **S1** (no shader) | `reborn_main.gd:120` | If no node needs sun shadows (all scatter/terrain/water casters are OFF), `sun.shadow_enabled = false` | removes the shadow-receive code on every lit fragment [H] | none if nothing casts; keep for any node added later |

Order of value: T1, S1 (verify), T3, F1, L1+L2, P1, T2, T4, F2, W1, F3.

### 8.2 Diagnostic variants (runtime switch) for each hotspot

Swap the Shader resource on the live ShaderMaterial (`mat.shader = DIAG`), do not use a uniform branch in the real shader: a branch keeps the worst-case register allocation and under-reports the saving. Pre-warm each variant once so pipeline compilation does not enter the timing. All variants keep the real vertex stage so geometry/binning cost is unchanged.

| Hotspot | Variant (file in `shader_patches/`) | What it isolates |
|---|---|---|
| Terrain | `diag_terrain_flat_unshaded.gdshader`: real vertex stage, `unshaded` flat colour | floor: raster + ROP + tonemap + overdraw of terrain geometry |
| Terrain | `diag_terrain_flat_lit.gdshader`: flat albedo, lit (Burley+GGX, sun, omni, fog) | lighting cost on terrain (difference to unshaded) |
| Terrain | `diag_terrain_taps.gdshader` with `diag_array_taps` (0..26): all 8 base taps + N array taps, no ALU | cost per array tap (slope of frame time vs N) |
| Terrain | `diag_terrain_alu.gdshader` with `diag_vnoise` (0..100): N vnoise, no taps | cost per vnoise on device; x85 predicts the base colour cost |
| Terrain real | real shader vs flat_lit vs taps(8) + alu(85) | tells whether T1 (ALU) or T3 (taps) matters more |
| Lava | `diag_lava_flat.gdshader`: emissive flat colour, same `discard` and vertex | pattern cost vs raster/lights/discard |
| Water | `diag_water_flat.gdshader`: blend, flat colour + alpha, same discards | wave/foam/taps cost vs blend/raster |
| Foliage | `diag_leaf_alpha_only.gdshader`: 1 tap + scissor, flat albedo (works for plant/leaf cards) | scissor overdraw + texture fetch vs shading/lighting |
| Props | `diag_prop_flat.gdshader` | 6-tap triplanar + canopy vs raster |

Scene-level switches that need no shader edit (already supported by the code):
* `RenderingServer.global_shader_parameter_set("canopy_on", 0.0)`: `canopy_cover` returns before any tap (canopy.gdshaderinc:31-33) = cost of the canopy lookups across terrain, props, foliage vertices.
* `canopy_water_on = 0.0`: removes `shore_sd` and the water term taps.
* `wind_enabled = 0.0`: wind v2 returns before any trig (foliage_wind.gdshaderinc:45-48) (legacy wind_mode 0 ignores it).
* `sun.shadow_enabled = false`, hide the pool OmniLights (`_lights`), `visible = false` on the lava pool `MeshInstance3D` "LakeOfFire", on the far block, on sea rings.
* Desktop (not device): `Viewport.debug_draw = DEBUG_DRAW_OVERDRAW` per scene gives exact relative overdraw by object class (supported in Forward Mobile [H]); counts are hardware independent.

Suggested ladder per scene (each step one frame-time sample on the Tab S9 FE, same camera): real -> sun shadow off -> omni lights hidden -> canopy_on 0 -> terrain flat_lit -> terrain flat_unshaded -> foliage hidden -> terrain taps(8)+alu(85). Differences of adjacent steps are the attributable costs.

---------------------------------------------------------------------------------------------------------------------------------

## 9. Open items and unverified points

* Mali-G68 throughput, Forward Mobile light-per-object limit (8 omni), early-Z / forward-pixel-kill behaviour with `discard`, absence of a depth pre-pass in Mobile, default anisotropy level, `DEBUG_DRAW_OVERDRAW` support in Mobile: from model knowledge, **not** in `docs/engine-reference` (VERSION.md also lists "Installed at pin time: NOT DETERMINED"; the pinned runtime is 4.7.2 per the lead).
* Whether `canopy_reg_a/b` and `region_a/b` hold identical data (needed for the T2 optional variant).
* Which nodes outside the reborn scripts (player, other scenes) cast shadows; whether any kind still draws `reborn_leaf`/`reborn_bark` directly instead of the merged plant.
* `.import` flags for textures not sampled (only 8 files read).
* Camera coverage numbers in section 7 are assumptions; the diagnostic ladder replaces them with measurements.
* Terrain `strata2` (line 158) is assumed dead-code-eliminated by the driver compiler; if not, T1 saves another ~0.6k.
