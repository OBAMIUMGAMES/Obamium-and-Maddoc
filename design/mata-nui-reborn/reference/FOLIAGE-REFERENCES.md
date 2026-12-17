# Foliage / Vegetation External References (Assessment)

Assessed: 2026-12-17. Read-only research. Nothing under `/home/user/mnr` other than this file was touched; no cloned code or script was run.
Target: Godot 4.7 mobile (Android), `gl_compatibility` renderer, per-sector (256 m) `MultiMeshInstance3D` grids built in GDScript, `visibility_range` dither fades, one shared `plant` spatial shader.

Engine pin note: `docs/engine-reference/godot/VERSION.md` pins Godot 4.7 but `Installed at pin time` is NOT DETERMINED. `deprecated-apis.md` and `breaking-changes.md` were NOT read in this pass. No new engine-API code is proposed below; only API names that appear in the cited sources.

## Method and provenance

Shallow clones (`git clone --depth 1`) into the session scratchpad (may be cleared; re-clone by hash to re-verify):

| Ref | Commit (HEAD at clone time) | Commit date |
|---|---|---|
| duffrecords/godot-mobile-optimized-foliage | `11123ae2b91d3be3662064598cc66bcd8067fb14` ("redesign plugin: BakedFoliage auto-bake, EditorPlugin, LOD impostor system") | 2026-06-13 |
| duffrecords/godot-mobile-optimized-grass | `546cfd6f0c140672f1da0c765a8ddd534c033f9a` ("add version number") | 2026-06-13 |
| TokisanGames/Terrain3D | `ea9067bfcecf8f91d2db0cf96697b4ff7010f5a7` ("Update godot-cpp to 10.0.1, move MSVC and build_docs to Godot 4.8") | 2026-12-15 |

Scratch paths: `/tmp/claude-0/-home-user-Obamium-and-Maddoc/bd6aa516-b9cf-5f2e-b4f4-d0cb77bc8621/scratchpad/refs/{foliage,grass,terrain3d}/repo`.

Both duffrecords repos ship a `CLAUDE.md` addressed to coding agents. Treated as untrusted data: read for content, nothing in them was followed.

"Verified" below means read in the cloned source/docs. "UNVERIFIED" means from memory, from a repo's own claim, or not checked.

## Summary

| Ref | Exists | Licence (SPDX) | Verdict |
|---|---|---|---|
| Foliage | Yes, public, v1.0.0 plugin | MIT | Adopt idea only (small shader snippets copyable with MIT notice) |
| Grass | Yes, public, v1.0.0 plugin | MIT | Adopt idea only |
| Terrain3D | Yes, public, active (commit 2 days before assessment) | MIT | Adopt idea only (do not adopt the addon) |

Cross-cutting facts:
- Neither duffrecords repo implements wind (grep for `wind`, `sway`, `TIME` over addons and shaders: no hits). Terrain3D docs state wind and grass-flattening shaders are NOT provided. Wind has to be our own design; none of these three gives code for it.
- Both duffrecords repos target the **Mobile** renderer (`renderer/rendering_method="mobile"`, feature tag "4.6") and require MSAA 3D. Neither mentions Compatibility anywhere. Their core trick (`alpha_to_coverage_and_one`) is therefore untested by them on our renderer.
- No Godot 4.7 editor, Godot source or Android device was available in this pass, so three renderer claims remain UNVERIFIED (see "Open verification items").

---

## 1. duffrecords/godot-mobile-optimized-foliage

### (a) Availability and licence
- Public GitHub repo, editor plugin `addons/mobile_optimized_foliage/` ("Mobile Optimized Foliage", author Ian Young, `plugin.cfg` version 1.0.0). Project config targets Godot 4.6, Mobile renderer, `msaa_3d=1` (2x).
- `LICENSE`: "MIT License", "Copyright (c) 2025 Ian Young". SPDX: **MIT**. Condition: the copyright and permission notice must be included in all copies or substantial portions.

### (b) What it actually implements (verified in source)
Per-tree, editor-baked foliage; not a world-scale system.
- **Scatter / mesh format** (`baked_foliage.gd` `_scatter_on_surface`, lines ~459-539): glTF trunk/branch meshes mirrored as plain `MeshInstance3D`s; leaf cards (a small quad mesh) scattered on a target branch mesh as ONE `MultiMeshInstance3D` per tree (`TRANSFORM_3D`, `use_custom_data=true`). Triangle-area-weighted sampling (cumulative area + bisect, sqrt barycentric). Orientation slerped toward the outward direction, random twist, height-based scale taper. Seeded RNG, so deterministic. Instance buffer is zeroed on `NOTIFICATION_EDITOR_PRE_SAVE` and rebuilt at `_ready()`.
- **Baked fake lighting** (lines ~338-358): per-instance brightness = wrapped N.L against the sun direction x height-based occlusion, stored in `INSTANCE_CUSTOM.r` once at bake. No per-frame lighting.
- **Leaf shader** (`foliage_shadow.gdshader`): `unshaded, cull_disabled, blend_mix, alpha_to_coverage_and_one, ambient_light_disabled, fog_disabled`. Alpha is sharpened for A2C with `tex.a = (tex.a - thr) / max(fwidth(tex.a), 1e-4) + 0.5`, then `ALPHA_SCISSOR_THRESHOLD`/`ALPHA_ANTIALIASING_EDGE` are set. Albedo = texture x `INSTANCE_CUSTOM.r` x stem-gradient AO (from `VERTEX.y`).
- **Distance fade** (same shader): in `vertex()` the distance from `MODEL_MATRIX` origin to camera (`INV_VIEW_MATRIX`) gives `v_lod_fade`; in `fragment()` `if (dither(FRAGCOORD.xy) > v_lod_fade) discard;`. Textureless dither = interleaved gradient noise `fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715))))`. (This is the published Jimenez 2014 IGN formula; the attribution is from memory, the repo only calls it "interleaved gradient noise".)
- **Impostor LOD** (`foliage_impostor.gdshader`, `impostor_baker.gd`): editor bakes 4 orthographic views (+Z, +X, -Z, -X) via a SubViewport (MSAA 4x, `own_world_3d`) into a 2x2 atlas (512 px cells, 1024x1024 PNG), bottom-aligned per cell. Runtime quad is a Y-axis billboard; vertex stage writes `POSITION` directly; view index from camera azimuth in the node's local frame; fragment `mix()`es the two adjacent cells and un-premultiplies (`rgb / a`).
- **Complementary dither crossfade** (impostor shader lines ~67-74): the impostor discards when `(1 - dither) > fade_in`, the leaf cards discard when `dither > fade`. The two keep complementary pixel sets, so combined coverage is 100% with no gap and no blending.
- **Visibility ranges**: leaf MMI `visibility_range_end = lod_switch_distance`; impostor `visibility_range_begin/end`; all with `VISIBILITY_RANGE_FADE_DISABLED`. The code comment claims "VISIBILITY_RANGE_FADE_SELF is Forward+ only" (repo's claim, UNVERIFIED by me); the shader does all fading instead.
- **Blob shadow**: a `Decal` per tree with a radial `GradientTexture2D`.
- No wind. No spatial partitioning (one MMI per tree). Terrain demo is also unshaded.

### (c) Compatibility with our setup
| Item | Assessment |
|---|---|
| Godot 4.7 | Authored on 4.6. Nothing in the shaders/scripts uses 4.7-only features. Not run on 4.7. UNVERIFIED but low risk. |
| `gl_compatibility` | **Targets Mobile only.** Risks: (1) `alpha_to_coverage_and_one` + MSAA behaviour in Compatibility UNVERIFIED; (2) `Decal` is, to my recollection, not supported in Compatibility - UNVERIFIED, check 4.7 docs; (3) `FADE_SELF` support in Compatibility UNVERIFIED (repo says Forward+ only); (4) spatial built-ins used (`INSTANCE_CUSTOM`, `INV_VIEW_MATRIX`, `FRAGCOORD`, `POSITION` override) are expected to exist in Compatibility, UNVERIFIED. |
| Per-sector 256 m MMI grids built in GDScript | Architecture mismatch (per-tree nodes, editor bake, scene mirroring). The shader tricks are architecture-independent. |
| `visibility_range` dither fades | Their shader fade is a substitute that does not depend on `FADE_SELF`. If our `FADE_SELF` dither is confirmed to work on-device, their fade is redundant at sector granularity, but still gives per-plant (not per-sector) fade. |
| Shared `plant` shader | Their `INSTANCE_CUSTOM.r` = brightness. We must allocate our own custom-data channels so these do not collide with any existing use. |

Requirement summary for anything we adopt: works with `MODEL_MATRIX` of multimesh instances (believed to include the per-instance transform; UNVERIFIED, test), uses only `unshaded`-compatible built-ins, no Decal, no dependence on Mobile-only features.

### (d) What we could adopt
1. **Complementary-dither crossfade** between two representations (mesh cards -> impostor/billboard, or LOD0 -> LOD1 sectors): invert the dither on the incoming side. Pure shader math, textureless, works without `visibility_range` fade modes.
2. **Per-instance distance fade in `vertex()`** (one varying) for smooth per-plant fade-out rather than per-sector pop/fade.
3. **Bake light/AO at build time into `INSTANCE_CUSTOM`**: our GDScript sector builder can pack baked sun-wrap lighting and height AO per plant; the shader only multiplies. Stem/height gradient from `VERTEX.y` for base darkening.
4. **A2C edge sharpening line** (`(a - thr)/fwidth(a) + 0.5`) - only if A2C is confirmed to work on our renderer; otherwise use plain alpha scissor.
5. **4-view impostor atlas + azimuth blend** for trees at mid/far range. Needs our own editor bake tool; their `impostor_baker.gd` is an editor-only plugin tied to `BakedFoliage`.
6. Do NOT adopt: Decal blob shadows, per-tree MMI/mirroring architecture, editor plugin.

Attribution: ideas and the public IGN formula need none (credit Jimenez in a comment). If any shader or GDScript text is copied or closely adapted, put in the file header: `Portions adapted from godot-mobile-optimized-foliage (https://github.com/duffrecords/godot-mobile-optimized-foliage), Copyright (c) 2025 Ian Young, MIT License`, and add the full MIT text to the project's third-party notices file.

### (e) Verdict
**Adopt idea only.** Mobile-renderer/Decal/editor-baked per-tree architecture does not fit Compatibility sector grids, but the complementary-dither crossfade, build-time baked light in `INSTANCE_CUSTOM`, and the 4-view impostor are directly transferable.

---

## 2. duffrecords/godot-mobile-optimized-grass

### (a) Availability and licence
- Public GitHub repo, editor plugin `addons/mobile_optimized_grass/` (v1.0.0, author Ian Young). Project targets 4.6, Mobile renderer. Its `project.godot` also references an `addons/godot_ai` plugin/autoload that is NOT in the clone (irrelevant; do not copy that `project.godot`).
- `LICENSE`: "MIT License", "Copyright (c) 2025 Ian Young". SPDX: **MIT**.

### (b) What it actually implements (verified in source)
- **Shader** (`mobile_optimized_grass.gdshader`): `unshaded, cull_disabled, blend_mix, alpha_to_coverage_and_one, ambient_light_disabled, fog_disabled, shadows_disabled`. Same A2C sharpening line as the foliage repo. `VERTEX *= INSTANCE_CUSTOM.r` (per-instance scale). Colour = `mix(tex.rgb, COLOR.rgb, blend_factor)` where `COLOR` is the multimesh per-instance colour (sampled from terrain vertex colours at scatter time = fake ground tint/shadow).
- **Defect found (verified lines 42-58)**: the vertical gradient (`v_blend`, `shift`, `adjusted`, `height_factor`) is computed but never used for the final colour; the mix uses the constant `blend_factor`. The README's "vertical gradient blend" is not actually applied.
- **Scatter** (`grass_scatter.gd`): stratified jittered grid (cell = sqrt(area/count)) or Bridson Poisson disc on XZ; both accept with probability `density^power`; density from 4 per-vertex channels in `ARRAY_CUSTOM0` (4 plant types); XZ -> triangle lookup via a spatial hash on the terrain mesh; island seeding for disconnected meshes. Rotation is random yaw only (no normal alignment).
- **Instancing structure**: one `MultiMeshInstance3D` per plant type (4 total) spanning the whole terrain. **No chunking, no LOD, no `visibility_range`, no custom AABB** (grep over addon and both demo scenes: none).
- **Bake format**: `FileAccess.store_var()` of an Array of per-instance Dictionaries (basis columns, origin, colour, custom data); loaded with per-instance `set_instance_*` calls. (The editor pre-save hook correctly uses `multimesh.get_buffer()`/`set_buffer()` with a stride of 20 floats = 12 transform + 4 colour + 4 custom, but runtime load does not.)
- Editor painter dock (paint density/tint into mesh arrays with undo). README performance claim "90 fps on Meta Quest 3" with 2-quad cross cards: repo claim, not reproduced.
- No wind.

### (c) Compatibility with our setup
| Item | Assessment |
|---|---|
| Godot 4.7 | Authored on 4.6; not run on 4.7; UNVERIFIED, low risk (plain shader + GDScript). |
| `gl_compatibility` | Same A2C/MSAA UNVERIFIED risk as the foliage repo. `shadows_disabled`, `ambient_light_disabled`, `fog_disabled` are standard render modes (expected fine in Compatibility, UNVERIFIED). README recommends MSAA 4x/8x, which is costly on Compatibility Android; no data. |
| Per-sector 256 m MMI grids | Architecturally opposite: one whole-terrain MMI cannot be frustum/distance culled. Not usable as-is. |
| Terrain | Requires a terrain `MeshInstance3D` with `ARRAY_CUSTOM0` density and `ARRAY_COLOR`; ours is a streamed chunk system, so placement code would be rewritten against our height/splat data. |

### (d) What we could adopt
1. **Ground-tint-per-instance via `COLOR`**: at sector build time sample our terrain colour/shadow at each plant's position and write it as the multimesh instance colour; blend toward it near the base (`UV.y`/`VERTEX.y` weighted). Implement the gradient properly (their version does not).
2. **Density-weighted acceptance (`density^power`)** and **stratified jitter** scatter; **Bridson Poisson** if blue-noise spacing is wanted. Seed per sector from sector coordinates for determinism. Poisson in GDScript is slow (their README: "several frames"), so run it in a `WorkerThreadPool` task or pre-bake.
3. **Buffer-based instance upload**: build a `PackedFloat32Array` and assign `multimesh.buffer` instead of per-instance setters (the repo itself uses buffers in its save hook, not at load).
4. **Cheap geometry**: 2 crossed quads instead of 3 (their Quest tuning).
5. Do NOT adopt: whole-terrain single MMI, `store_var` dictionary bake, mesh-triangle XZ lookup (we have a heightfield), editor painter.

Attribution: same as repo 1 with `godot-mobile-optimized-grass`. If we only reimplement the algorithms (stratified/Bridson are textbook) no attribution is legally needed; credit anyway if our code follows their structure.

### (e) Verdict
**Adopt idea only.** No LOD/chunking/wind, whole-terrain MMIs and a mesh-triangle scatter that do not fit our sector grids; only the per-instance ground tint, density-weighted scatter and buffer upload are worth carrying over.

---

## 3. Terrain3D (TokisanGames/Terrain3D, docs terrain3d.readthedocs.io)

### (a) Availability and licence
- Public, actively maintained C++ GDExtension (commit dated 2026-12-15). Docs source is in `doc/docs` of the repo (read there, not on readthedocs). Not a GDScript addon: needs compiled binaries per platform.
- `LICENSE.txt`: "MIT License", "Copyright (c) 2023-2026 Cory Petkovsek, Roope Palmroos, and Contributors." SPDX: **MIT**.
- `project/addons/terrain_3d/terrain.gdextension`: `compatibility_minimum = 4.6`. 4.7 is above the minimum; an explicit 4.7 support statement was not found in what I read (release notes not checked). UNVERIFIED for 4.7 specifically.

### (b) What the foliage instancer actually implements (verified in `src/terrain_3d_instancer.{h,cpp}` and `doc/docs/instancer.md`)
- **Storage/format**: instances stored per `Terrain3DRegion`: `mesh_id -> 32x32 m cell -> [Transform3D[], Color[], modified]` (`CELL_SIZE = 32`), saved in region files.
- **Rendering**: no scene nodes. It creates `RenderingServer` instances and multimeshes directly (`RS->instance_create`, `instance_set_base`, `instance_set_scenario`), one MMI per (region, mesh id, LOD, cell), positioned at the region origin. All LOD MMIs of a cell get the LOD0 custom AABB (`instance_set_custom_aabb`, `multimesh_set_custom_aabb`) so there are no gaps at transitions.
- **LOD**: up to 10 LODs (artist meshes named `*LODn` or the auto-generated Godot LODs). Per LOD `instance_geometry_set_visibility_range(begin, end, begin_margin, end_margin, FADE_SELF)` when `fade_margin > 0`, else `FADE_DISABLED`. LOD switches per 32 m cell, not per instance (docs say so).
- **Shadows**: `last_shadow_lod` and a `shadow_impostor` mechanism (render LOD0 without shadows, cast shadows from a lower LOD MM that is reused).
- **Placement**: painting uses `Terrain3DData::get_surface_height()` plus optional physics raycast and slope range (`_get_usable_height`). Code placement via `add_transforms(mesh_id, xforms, colors)` buckets transforms by `get_region_location(origin)` (no height query), `add_multimesh`, `append_location`. The docs also offer a GPU-particle-shader procedural alternative (`extras/particle_example`; not opened, UNVERIFIED) and list MultiMesh vs particle trade-offs.
- **Wind/interaction**: explicitly not provided ("We don't currently provide these shaders").
- Doc limitations: no per-instance culling, no collision, single mesh per asset, one material override.

### (c) Compatibility with our setup
| Question | Answer |
|---|---|
| Can the instancer sit on an existing, externally generated heightmap terrain? | **Not standalone.** `Terrain3DInstancer` is an internal object of the `Terrain3D` node (`initialize(Terrain3D*)`, uses `_terrain->get_data()`, `get_assets()`, `get_world_3d()`); it requires `Terrain3DData` regions to exist and stores instances in region data. Terrain3D can import any exported heightmap (README, `heightmaps.md`), but then Terrain3D owns height data, mesh clipmap and collision, duplicating and conflicting with our own streamed chunk system. Running it with its terrain mesh/collision disabled as a pure instancer is not documented (UNVERIFIED). `add_transforms` itself needs no height, but still needs initialised data/regions. Whether it auto-creates a region for transforms outside existing regions: UNVERIFIED. |
| `gl_compatibility` | `doc/docs/platforms.md`: "The OpenGLES 3.0 Compatibility renderer is fully supported since Terrain3D 1.0 and Godot 4.4." That statement is about the addon as a whole; it does not say whether instancer `FADE_SELF` dithering works under Compatibility (UNVERIFIED). |
| Android | Same doc: "As of Terrain3D 0.9.1 and Godot 4.2, Android is reported to work. It is still a bit experimental" (set `max_regions` 64-256, ETC2/ASTC import, some devices lack texture-array support; arm32/arm64 binaries shipped). This entry predates 1.x, so Android + Compatibility + Terrain3D 1.x is not documented as validated. Those caveats concern the terrain material, not the instancer. |
| Godot 4.7 | `compatibility_minimum = 4.6` only; UNVERIFIED for 4.7 (see above). |
| Process | Adding a GDExtension is a new runtime for this project: needs technical-director sign-off before anyone proposes adopting it. |

### (d) What we could adopt (ideas only)
1. **32 m cell grid of MMIs, per-LOD MMIs, shared custom AABB**: our 256 m sector divides into 8x8 = 64 cells of 32 m. Finer cells give better frustum/distance culling and per-cell LOD at the cost of more draw calls; on mobile draw-call count is the constraint, so pick a coarser sub-cell (for example 64 m = 4x4 per sector) or measure. Terrain3D itself warns about "MultiMesh3D nodes for every mesh type, every 32 m square".
2. **Create multimeshes/instances directly through `RenderingServer`** instead of `MultiMeshInstance3D` nodes, to cut scene-tree overhead for hundreds of cells (use `RenderingServer.multimesh_*`/`instance_*`; exact 4.7 signatures NOT checked against the engine reference).
3. **Same custom AABB for all LOD MMIs of a cell** to avoid gaps at LOD transitions.
4. **LOD by distance range per LOD with a fade margin** (the same `visibility_range` mechanism we already use), so our sector LOD tuning follows a known-working pattern.
5. **Slope and hole filtering at placement** (`is_in_slope`, hole/NaN height skip) as a template for our rainforest placement rules.
6. **Shadow impostor** concept: only relevant if we ever cast foliage shadows on Compatibility; otherwise skip.
7. Do NOT adopt the addon, region data format or terrain material.

Attribution: ideas need none. If any C++ is ported or closely followed into GDScript, include `Copyright © 2023-2026 Cory Petkovsek, Roope Palmroos, and Contributors, MIT License (Terrain3D)` and the MIT text in third-party notices.

### (e) Verdict
**Adopt idea only.** Instancer is welded to Terrain3D regions/data and a compiled GDExtension that our own streamed chunk terrain cannot sit under; the 32 m cell + per-LOD MMI + shared-AABB design is the part worth copying.

---

## Open verification items (UNVERIFIED, none blocking this report)

These decide whether the A2C-based techniques and the visibility-range fades are usable at all on our renderer. Settle with one small on-device test scene (Android, `gl_compatibility`, Godot 4.7) or by reading Godot 4.7 source/docs (`drivers/gles3`, `Decal` and `GeometryInstance3D` class docs):
1. Does `alpha_to_coverage_and_one` (with `ALPHA_ANTIALIASING_EDGE`) take effect under `gl_compatibility` with MSAA 3D enabled, and at what cost on the target GPU class?
2. Does `VISIBILITY_RANGE_FADE_SELF` (dither fade) work under `gl_compatibility`? (The foliage repo claims Forward+ only; Terrain3D calls it but only documents Compatibility as "supported" overall.)
3. Is `Decal` supported under `gl_compatibility`? (Recollection: no; relevant only to the foliage repo's blob shadow.)
4. Does `MODEL_MATRIX` inside a MultiMesh `vertex()` include the per-instance transform (needed for per-instance fade)?
5. Terrain3D: explicit Godot 4.7 support statement, `extras/particle_example` content, and whether a pure-instancer configuration exists.

## Verification results (2026-12-17, implementation pass)

The open items above were settled on Godot 4.7.2 `gl_compatibility` (software GL, llvmpipe) by probes in this repo. Sources:
`native-godot/tests/reborn/multimesh_matrix_test.gd`, `production/polish/foliage-shader-2026-12-17.md`,
`production/polish/foliage-engine-2026-12-17.md`, `production/polish/foliage-bench-2026-12-17.md`. None of this is a mobile-GPU
measurement; no Android device was available.

| # | Item | Result |
|---|---|---|
| 1 | `alpha_to_coverage` under Compatibility | NOT TESTED and NOT USED. Treated as unavailable. Our cutout materials use `ALPHA_SCISSOR_THRESHOLD` and a shader `discard`. Still UNVERIFIED on device. |
| 2 | `VISIBILITY_RANGE_FADE_SELF` under Compatibility | VERIFIED: it only pops. Coverage was exactly 0 or 1 at every sampled distance in 8 sweeps (range end 40 m, margin 10 m). Replaced by an original complementary Bayer-dither in `foliage_lod.gdshaderinc`; the node uses `FADE_DISABLED` with its range widened to contain the fade. |
| 3 | `Decal` under Compatibility | NOT TESTED and NOT USED (blob shadows are not part of our design). UNVERIFIED. |
| 4 | `MODEL_MATRIX` in a MultiMesh `vertex()` | VERIFIED: `MODEL_MATRIX[3].xyz` is the instance origin in world space. Buffer layout is 20 floats per instance (12 transform, 4 COLOR, 4 CUSTOM). `COLOR` = vertex colour x instance colour. |
| 5 | Terrain3D on 4.7 | NOT RE-CHECKED (idea-only reference; we keep our streamed heightmap terrain). |

Additional engine facts found while building the system (these were not in either duffrecords repo or the Terrain3D docs):
- **Instance uniforms do not scale.** Three nodes sharing one material work, but 400 nodes fail with "Too many instances using shader
  instance variables" (every node with instance uniforms reserves slots in one shared buffer). Per-tier LOD fade values are therefore plain
  material uniforms on per-tier `ShaderMaterial` duplicates, never instance uniforms.
- **Visibility ranges are measured to the centre of the (custom) AABB**, not to each instance, so a cell wider than the fade band is cut
  before the band completes. Cell size and fade margin have to be chosen together.
- `RenderingServer.global_shader_parameter_get_list()` errors outside the editor. Guard with `ProjectSettings.has_setting("shader_globals/<name>")`.
- `Shader.get_shader_uniform_list()` omits `instance uniform`s.
- `RenderingServer.viewport_get_measured_render_time_cpu/gpu` returns 0.0 in `gl_compatibility`: no engine GPU time is available, so GPU cost
  needs a device profiler (not available here).
- Wind: none of the three references implements wind. Ours is original code (`foliage_wind.gdshaderinc`, species table `foliage_species.json`).

Reuse and attribution: **no third-party code was copied.** The three repositories (duffrecords/godot-mobile-optimized-foliage,
duffrecords/godot-mobile-optimized-grass, TokisanGames/Terrain3D; all MIT, commits listed above) were read for ideas only (32 m cells,
one MultiMesh per cell and LOD, a shared conservative AABB, the instancer data flow). If any line is ever derived from them, keep the MIT
copyright and licence notice beside it. The `CLAUDE.md` files in both duffrecords repos were treated as untrusted data and not followed.

## Recommended next steps
- Run the on-device test above before committing to A2C. (The dither-fade design no longer depends on it: see Verification results.)
- Author wind ourselves (none of the three provides it).
- The three references are now listed in `reference/REFERENCE-REGISTRY.md` (code references section).
