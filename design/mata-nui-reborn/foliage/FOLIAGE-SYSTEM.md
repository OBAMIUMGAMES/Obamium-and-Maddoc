# Mata Nui Reborn - foliage system (contract and status)

Living document. Owner: lead session. Scope: one reusable foliage pipeline for every biome (Le-Wahi first), on the existing
streamed-heightmap terrain and the **gl_compatibility** renderer. Research is done (`reference/FOLIAGE-REFERENCES.md`, all
three repos IDEA-ONLY); this file is the implementation contract. All shader and GDScript is **original code**. If any line is
ever derived from a third-party repo, keep its MIT copyright + licence notice beside it.

## Hard facts (verified, not assumed)
Verified in this checkout by `native-godot/tests/reborn/multimesh_matrix_test.gd` (Godot 4.7.2, gl_compatibility, software GL):
- `MultiMesh.buffer` for TRANSFORM_3D + colours + custom data is **20 floats per instance**: 12 transform (three rows of
  `basis.row, origin.component`), 4 COLOR, 4 CUSTOM. `use_colors`/`use_custom_data` must be set before `instance_count`.
- Vertex stage: `MODEL_MATRIX[3].xyz` is the instance origin in **world space including the MultiMeshInstance3D's own transform**.
- Vertex stage: `COLOR` = **mesh vertex colour x instance colour, per component, alpha included**. The plant meshes carry
  r = baked tone, b = leaf flag (1) / bark (0), a = wind weight, so instance COLOR must keep a = 1 and b >= 0.6.
- `INSTANCE_CUSTOM` arrives unmodified (linear floats).
- `instance uniform` works in gl_compatibility: two MeshInstance3D sharing one ShaderMaterial showed different
  `set_instance_shader_parameter` values (lead's probe, 2026-12-17). FOL-1 must confirm the same on a MultiMeshInstance3D.
- Per the owner's reading of the Godot docs (and to be re-proved by a probe, not trusted): alpha-to-coverage is **not** available
  in Compatibility, native visibility-range *fade* (`VISIBILITY_RANGE_FADE_SELF`) needs Forward+, Decals are unsupported in 4.7
  Compatibility. **Do not rely on any of them.** `scatter.gd` currently sets `VISIBILITY_RANGE_FADE_SELF` (line ~951): FOL-1 proves
  what it does in Compatibility and replaces it with a shader dither.
- `docs/engine-reference/godot/` has no Compatibility-renderer notes. Before using an API, read `breaking-changes.md` and
  `deprecated-apis.md` there and state in the report which APIs were checked.

## Per-instance data contract (all instance buffers, every biome)
| field | meaning |
|---|---|
| COLOR.rgb | per-instance tint multiplier, linear, clamped to [0.6, 1.4]: biome x ground x moisture x altitude x vigour |
| COLOR.a | always 1.0 (multiplies the vertex wind weight) |
| CUSTOM.x | baked canopy sun access 0..1 (1 = open sky). Replaces the per-vertex mask lookup where present |
| CUSTOM.y | baked ambient occlusion 0..1 (1 = unoccluded): terrain concavity, neighbouring giants, root crowding |
| CUSTOM.z | wind phase 0..1 (x 2 pi), stable per instance (hash of position) |
| CUSTOM.w | species-relative stiffness/vigour jitter 0..1 (the species stiffness itself is a material uniform) |
Old data keeps working: with `custom_data` off, buffers stay 16 floats and the shaders must treat the CUSTOM block as
(1, 1, 0, 0.5) via a uniform `use_custom` (0/1) - no shader recompile, no second material set.

## Feature flags (`res://reborn/foliage_config.gd`, class `FoliageConfig`, one instance owned by RebornScatter as `cfg`)
Every flag defaults to today's behaviour until its benchmark (FOL-4) shows an advantage; flipping a default is its own commit.
| flag | values | meaning |
|---|---|---|
| cell_m | 0 (today: per-tier 32/64/128/256), 32, 64, 128 | MultiMesh cell edge inside a 256 m sector |
| lod_fade | "native" (today), "off", "dither" | "off" = hard cut with the existing visibility-range margins as hysteresis; "dither" = complementary shader dither |
| custom_data | bool | bake CUSTOM.xyzw (20-float buffers) |
| wind | "legacy", "v2", "off" | `foliage_wind.gdshaderinc` v2: height-dependent bend, phase, stiffness, gusts, distance cut-off |
| imp_views | 24 (today: 8 azimuth x 3 elevation), 4 | tree impostor atlas layout; 4 = azimuth blend of two views |
| upload | "bulk" (today: `mm.buffer`), "per_instance" | for the streaming benchmark only |
| tint | "legacy", "ground" | per-instance colour from biome + moisture + sediment + altitude |
| aabb | "legacy", "conservative" | shared per-cell custom AABB covering every LOD tier and the maximum wind displacement |
Harness syntax: `--foliage=cell_m=64,lod_fade=dither,custom_data=1`. Parsing lives in `FoliageConfig.parse(String)`.

## Shader uniform names (the shader specialist implements them, the engine programmer sets them - do not rename)
Plant/leaf/bark/impostor shaders expose: `use_custom` (float 0|1, material), `lod_mode` (int 0 off | 1 dither, material),
`instance uniform vec2 lod_in` (metres where this tier fades IN: start, end; (0,0) = no fade-in) and
`instance uniform vec2 lod_out` (fades OUT: start, end; (0,0) = none), both set per MultiMeshInstance3D so all tiers share one
material; `wind_mode` (int 0 legacy | 1 v2 | 2 off, material), `wind_h` (float, metres over which the bend ramps = the kind's
height), `wind_stiff` (float, species stiffness), `wind_fade` (vec2 metres: full strength -> zero), `wind_gust_amt` (float).
If a probe shows instance uniforms misbehave on a MultiMeshInstance3D, the shader specialist says so in its report and the
fallback is one material duplicate per tier (same shader, so no extra program).

## Impostor atlas layouts
`imp_views=24` is today's atlas (cols 8 azimuth x rows 3 elevations 0/35/70, json from `bake_impostor.py`, four-cell blend in
`reborn_impostor_atlas.gdshader`). `imp_views=4`: **4 columns x 1 row**, column i = the same azimuth convention as the existing
json at azimuth i x 90 deg, one elevation ring (15 deg unless the technical artist shows a better one), same json keys with
`cols=4, rows=1`. The shader blends the two nearest azimuths (2 fetches against today's 4). Files: `<name>_imp4_albedo.png`,
`<name>_imp4_normal.png`, `<name>_imp4.json`. The shader reads `cols`/`rows` uniforms, so one shader serves both layouts.

## Shader globals (declared once by the scatter, `RenderingServer.global_shader_parameter_add`)
`wind_dir` (vec2, unit), `wind_speed` (float m/s), `wind_gust` (float 0..1, a slow travelling noise the scatter advances in
`_process`), `wind_enabled` (float). Distance cut-off and species stiffness are per-material uniforms.

## File ownership (parallel work; use Edit on shared files, never Write over a whole existing file)
| owner | files |
|---|---|
| shader specialist | `reborn/shaders/*.gdshader*` (new: `foliage_lod.gdshaderinc`, `foliage_wind.gdshaderinc`; edit: `reborn_plant`, `reborn_leaf`, `reborn_bark`, `reborn_impostor`, `reborn_impostor_atlas`), `tests/reborn/multimesh_matrix_test.gd` (extend only) |
| engine programmer | `reborn/foliage_config.gd` (new), `reborn/terrain/scatter.gd` (functions `_scatter_items`, `_build`, `_add_tier_chunks`, `_write`, `_add_mmi`, material setup, `_process`), new `reborn/terrain/foliage_bake.gd` |
| technical artist | `tools/reborn/props/bake_impostor.py`, impostor atlas images under `reborn/props/`, `reborn/data/foliage_species.json` (stiffness, gust response, tint rules per kind) |
| performance analyst + QA | `tests/reborn/foliage_bench.gd` (new), `production/polish/foliage-*`, `production/qa/evidence/reborn/fol*` |
| lead (me) | `reborn_terrain.gdshader`, terrain layer textures, the BASE_KINDS table (kind dicts, lines 10-108 of scatter.gd) |
Everyone: report in `production/polish/foliage-<role>-2026-12-17.md`; commit nothing (the lead commits each piece as its own reversible commit).

## Status (updated by the lead)
| # | item | state |
|---|---|---|
| 1 | spatial cells 32/64/128 | per-tier grid exists; flag + benchmark pending |
| 2 | deterministic density scatter | exists (eco: moist, clump, gap, sep, slope, alt, region weights, water exclusion); path/settlement exclusion hook pending |
| 3 | build-time canopy/AO in custom data | pending |
| 4 | complementary-dither LOD | pending (today: native fade, suspect in Compatibility) |
| 5 | 4-view impostors | 8x3 exists; 4-view pending |
| 6 | wind v2 | ad-hoc sin() in plant shader; pending |
| 7 | ground-derived tint | per-kind tint x random only; pending |
| 8 | conservative AABB | per-cell AABB with 40 m margin, no wind term; pending |
| 9 | bulk upload | in use (`mm.buffer`); A/B pending |
