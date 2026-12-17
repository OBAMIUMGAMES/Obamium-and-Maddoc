# Foliage engine plumbing - engine programmer A report (2026-12-17)

Scope: `reborn/foliage_config.gd` (new), `reborn/terrain/scatter.gd` (functions of the contract), `tests/reborn/terrain_render.gd` (`--foliage=` plumbing).
Godot 4.7.2, gl_compatibility, llvmpipe software GL. Timings are NOT mobile numbers; nothing here is an Android measurement. Nothing committed.

## APIs checked before use
Read `docs/engine-reference/godot/` `VERSION.md`, `breaking-changes.md`, `deprecated-apis.md`, `modules/rendering.md`: nothing there touches
`MultiMesh.use_custom_data/buffer/set_instance_*`, `GeometryInstance3D.set_instance_shader_parameter/visibility_range_*`,
`RenderingServer.global_shader_parameter_add/set`, `Shader.get_shader_uniform_list`, `Time.get_ticks_usec`, `FastNoiseLite`, `RegEx`, `ShaderInclude`
(none of the 4.5-4.7 breaking/deprecated rows names them). Everything else proved by probe (`scratchpad/probe/probe1.gd`, 4.7.2 gl_compatibility):
- `Shader.get_shader_uniform_list()` lists material uniforms but NOT `instance uniform`s -> instance uniforms are detected by scanning the shader source and its `#include`s.
- `set_instance_shader_parameter` with an undeclared name prints no error (the guard is still in).
- `RenderingServer.global_shader_parameter_get_list()` ERRORS outside the editor ("should never be used outside the editor") -> the wind globals are guarded by `ProjectSettings.has_setting("shader_globals/<name>")` + a static flag, not by the list.
- A shader that names a `global uniform` before it is added still compiles/renders (GLES3 compiles at first use): declaring in `_ready` is safe.
- FADE_DISABLED hysteresis: hidden tier appears at `begin + m` / `end - m`, visible tier stays until `begin - m` / `end + m` (matches the shader specialist's probe).
- Visibility ranges are measured to the CENTRE of the (custom) AABB: custom_aabb centred at x=100, end 150 m: visible from camera x=-40 (centre 140 m), hidden at x=-60 (centre 160 m, origin only 60 m).

## Flags implemented (`FoliageConfig`, `--foliage=k=v,k=v`; every default = today's behaviour)
| key | state |
|---|---|
| (parser) | `FoliageConfig.parse/describe/is_default`, `CHOICES`, `problems`; unknown key or bad value -> warning, default kept. `class_name FoliageConfig`; scatter/harness `preload` it so a stale class cache cannot break them (run `godot --headless --path . --import` once after pulling: done here). |
| `cell_m` 0/32/64/128 | DONE: `_add_tier_chunks` uses the forced edge for every tier (per = 256/edge). |
| `lod_fade` native/off/dither | DONE: native = FADE_SELF (unchanged); off/dither = FADE_DISABLED with the existing margins as hysteresis. dither also sets `lod_in`/`lod_out` instance params (see concern below) and `lod_mode=1` on every foliage material that declares it. |
| `custom_data` | DONE: `use_custom_data` before `instance_count`, 20-float stride, CUSTOM from `it["bake"]` (Vector4) else (1, 1, position-hash phase, 0.5); material `use_custom=1.0` where declared. Bake hook `_bake_item(it, ki, key)` calls `FoliageBake.bake_item` only if the script exists and has that method. |
| `aabb` conservative | DONE: `_kind_aabb` (union of every tier mesh AABB), `_conservative_aabb` per cell (instance basis+origin, impostor quad extents, wind expansion `wind_amp x h`), cached in the build context so tiers on the same cell share one box. Horizontally symmetric about the cell origin (visibility is measured to the AABB centre). |
| `upload` per_instance | DONE: `_upload_per_instance` replays the same buffer through `set_instance_transform/color/custom_data`. |
| `wind` legacy/v2/off | DONE: globals `wind_dir/wind_speed/wind_gust/wind_enabled` declared once; advanced in `_process` only when `wind=v2`; materials get `wind_mode/wind_h/wind_stiff/wind_fade/wind_gust_amt` where declared (kind field or `foliage_species.json` override via `_kind_value`). |
| `tint` ground | PENDING (E9): flag exists and triggers `_bake_item` (which may set `it["c"]`); needs foliage_bake.gd's real API checked. |
| `imp_views` | Flag parsed only (atlas selection belongs to the technical artist / atlas material builder; not wired in `_atlas_impostor_material` yet). |
| `exclude_fn` | DONE as a hook: public `var exclude_fn: Callable` (kind index, x, z) -> bool, consulted in `_scatter_items` right after the water test, before the later rng draws. Unset = no change. foliage_exclusion.gd installation is pending (E9). |
| `stats()` | DONE: builds, build_usec_total, build_usec_max, instances, chunks, draw_estimate, buffer_bytes, pending, aabb_vol_legacy, aabb_vol_cons; persistent dict, no per-call allocation. `terrain_render.gd --census` prints it. |

## Status log
- E1 foliage_config.gd + `--foliage=` plumbing: done, harness runs.
- E2 cell_m: done (not yet benchmarked).
- E3 lod_fade: done.
- E4 custom_data: done.
- E5 conservative AABB: done.
- E6 per_instance upload: done.
- E7 stats(): done.
- E8 wind globals + material params: done (shader side not yet exercised).
- E9: pending.

## Default identity proof
(see the section appended below)
- [step 1, 16:1x] default identity re-proved after bake/exclusion/species wiring with `--fixed-fps 30` (wall-clock TIME made every plain run differ by ~600k px run-to-run): HEAD scatter+harness in a clean copy vs working tree, SAME shaders: le_eye max diff 0, 0 px; le_medium max diff 0, 0 px; draws/tris identical (le_eye 469 / 737960, le_medium 399 / 640434 at fixed-fps). Cell sizes (le_eye, fixed-fps, desktop software GL, not mobile): cell_m 0 = 469 draws / 738 k tris, 32 = 1539 / 905 k, 64 = 694 / 601 k, 128 = 272 / 402 k. aabb=conservative: 293 draws / 597 k tris, cell AABB volume 0.305 x legacy, 197 px differ (max 28). Probed: FADE_SELF pops, visibility range measured to custom-AABB centre.
- [step 2] lead notice received: instance uniforms do not scale in Compatibility; switching lod_in/lod_out to per-tier ShaderMaterial duplicates (material uniforms) and widening node ranges to contain the fade zone.
- [step 3] a: per-tier dither materials done (lod_in/lod_out are material uniforms on per-kind-tier duplicates, node ranges widened to [begin-m, end+m] with margins 0 in dither); instance-uniform code removed. b: exclusion flag renamed `exclude` (feathered 30 m, hash-thinned, off by default); bake/tint wired to FoliageBake.bake / ground_tint. c: imp_views=4 selects _imp4 atlas (cols=4, rows=1) when files exist, else warns.

## FINAL - default identity (final code, desktop software GL, `--fixed-fps 30`, NOT a mobile number)
Method: `terrain_render.gd -- <tag> le_eye le_medium --census` with `--fixed-fps 30`; without it every run differs from the previous one by ~600 k of 921 600
pixels (TIME-driven sway), so a pixel comparison is only meaningful at fixed fps. fol2_before = HEAD scatter.gd + HEAD harness in a clean copy of mnr_base
(same current shader files copied in, checksum-verified identical at the end of the run); fol2_after = working tree, all flags default.
- le_eye: max per-channel diff 0, differing pixels 0 / 921 600; draws 469 vs 469, triangles 737 960 vs 737 960.
- le_medium: max per-channel diff 0, differing pixels 0 / 921 600; draws 399 vs 399, triangles 640 434 vs 640 434.
Evidence: production/qa/evidence/reborn/fol2_after/ (working tree) and scratchpad copy fol2_before.

## FINAL - flags (all default off/today; draws and triangles are le_eye, desktop software GL, not mobile)
| flag | state | measured |
|---|---|---|
| cell_m | done | 0: 469 draws / 738 k tris; 32: 1539 / 905 k; 64: 694 / 601 k; 128: 272 / 402 k (no pixel/frame-time benchmark yet) |
| lod_fade off / dither | done | off: 288 draws / 590 k tris (no full-opacity tier overlap), 82 k px differ from native; dither: per-tier material duplicates, 459 draws / 730 k tris, le_medium 393 / 630 k |
| custom_data | done | buffers 4.31 MB -> 5.38 MB (+25 %), ground tint + bake run without errors (601 k px differ: tint changes the picture, flag-gated) |
| aabb conservative | done | cell AABB volume 0.305 x legacy (3.85e9 / 12.6e9 m3); 293 draws / 597 k tris; 197 px differ (max 28/255) |
| upload per_instance | done | same data through the per-instance API; builds timed in stats() (not yet compared head to head: perf analyst) |
| wind v2 | done | globals declared once, advanced in _process only when v2; params set where declared |
| tint ground | done | FoliageBake.ground_tint on plants only, species json tint keys aliased (moisture_response->moisture, altitude_response->altitude, vigour_amp->vigour) |
| exclude | done, off | FoliageExclusion via exclude_fn, 30 m feather + position-hash thinning. NOTE the le_eye camera stands inside the Le-Koro reserved footprint: exclude=1 (unfeathered test) took the view from 469 to 138 draws and cleared the floor, so do not enable it for the benchmark route |
| imp_views 4 | done | loads `<name>_imp4` (cols=4, rows=1, one elevation) when files exist, else warning + 24-view atlas; no impostor is on screen in le_eye/le_medium so it is not yet visually verified (needs an aerial view) |
| stats() | done | builds, build_usec_*, instances, chunks, draw_estimate, buffer_bytes, pending, aabb volumes |

## Concerns
- Dither: node ranges are measured to the centre of the cell AABB, the shader dithers per instance; a cell wider than the band (cell_m 64/128, far tiers) cuts instances at cell level before their band completes. Margins are dropped in dither mode (range = [begin - m, end + m]) because Godot's hysteresis hides the incoming tier until begin + m (probed). Optional follow-up: widen by the cell half-diagonal (vertex-cost trade-off, needs a benchmark).
- Tiers with several surfaces or stock materials (rocks, --no-merge plants) keep the hard cut in dither mode.
- foliage_species.json `amp` (e.g. 0.012 for ceiba) is much smaller than the 0.15 contract default: the conservative AABB is only conservative if the wind shader never moves a vertex further than amp x height.
- Frame time was not measured (software GL); nothing here is Android-verified.
