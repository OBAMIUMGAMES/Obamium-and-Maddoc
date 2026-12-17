# Foliage bake and exclusion libraries (2026-12-17)

Status: DONE, uncommitted. Test: `cd native-godot/game && godot --headless --path . --script ../tests/reborn/foliage_bake_test.gd` -> 66 checks, 0 failed, exit 0.

Files (all new, no existing file touched):
- `native-godot/game/reborn/terrain/foliage_bake.gd` (class `FoliageBake`, RefCounted, static)
- `native-godot/game/reborn/terrain/foliage_exclusion.gd` (class `FoliageExclusion`, RefCounted)
- `native-godot/tests/reborn/foliage_bake_test.gd`

Status log: foliage_bake.gd written + parses; foliage_exclusion.gd written + loads (7 sites, 20 routes / 96 segments); test written and passing.

## Engine API check (docs/engine-reference/godot/breaking-changes.md, deprecated-apis.md)
Read both in full. Relevant rows: 4.7 "overrides inherit a typed return" (the test's FakeStreamer overrides all return explicitly), 4.7 packed-array
element writes (none used on properties), deprecated `OS.get_ticks_msec` (used `Time.get_ticks_usec`). New-to-repo APIs used and not covered by those
docs, therefore UNVERIFIED against reference but exercised by the passing test on 4.7.2: `FastNoiseLite.get_image/duplicate`, `Image.get_pixel`,
`static var`, `Rect2.end`, `Callable.call`. Nothing post-cutoff.

## Signatures the scatter engineer calls
Use `const FoliageBakeRef := preload("res://reborn/terrain/foliage_bake.gd")` and `const FoliageExclusionRef := preload("res://reborn/terrain/foliage_exclusion.gd")`:
the class_names are not in the stale `.godot/global_script_class_cache.cfg` (FoliageConfig is not either), so a headless `--script` run does not know them
until `godot --headless --path . --import` has run once. `foliage_exclusion.gd` itself refers to itself by path for the same reason.

```
# once per attach / per kind
FoliageBake.make_canopy_sampler(streamer: TerrainStreamer, gap_noise: FastNoiseLite, water_info: Image = null, water_rect: Vector4 = Vector4.ZERO) -> FoliageBake.CanopySampler
    gap_noise = RebornScatter._gap_noise (the same object, read only); water_info = water.info_texture().get_image() (once); water_rect = water.info_rect()
FoliageBake.warm_up() -> void                       # call once on the main thread before any worker thread bakes
FoliageBake.load_species(path = "res://reborn/data/foliage_species.json") -> Dictionary       # {} when missing
FoliageBake.rules_for(species: Dictionary, kind: String) -> Dictionary                        # DEFAULT_RULES + entry["tint_rules"|"tint"|entry]
FoliageBake.neighbour(origin: Vector3, height_m: float) -> Vector3                            # packs a giant: Vector3(x, HEIGHT, z)

# per instance
FoliageBake.bake(streamer, pos: Vector3, height_m: float, kind_rules: Dictionary = {}, neighbours: Array = [], sampler: CanopySampler = null) -> Vector4
    -> CUSTOM.xyzw = (sun, ao, phase, jitter). kind_rules keys, all optional: "sun" bool, "ao" bool, "ao_radius" m (default 18 % of height clamped 2.5..8),
       "crown_ratio" (0.33), "seed" int (species index, for the jitter). neighbours: Array of Vector3(x, tree_height_m, z); only trees taller than the instance shade it.
FoliageBake.ground_tint(streamer, x: float, z: float, base: Color, rules: Dictionary = {}) -> Color   # each component clamped [0.6, 1.4], a = 1
    -> COLOR. Only for kinds whose own tint is >= 0.6 (not dark rock / dead wood: they would be lifted to 0.6).
# parts, if wanted separately
FoliageBake.canopy_cover(streamer, x, z, sampler = null) -> float        # 0 open .. 1 closed roof (CPU twin of canopy.gdshaderinc canopy_cover)
FoliageBake.canopy_sun(streamer, x, z, sampler = null) -> float          # 1 - cover = CUSTOM.x. Shader then uses cover = 1 - CUSTOM.x; its height ramp (crowns > 32 m stay lit) stays in the shader
FoliageBake.occlusion(streamer, pos: Vector3, radius_m: float, neighbours: Array = [], height_m: float = 0.0, crown_ratio: float = 0.33) -> float
FoliageBake.phase(pos: Vector3) -> float          # hash of x,z at 5 cm, y ignored
FoliageBake.jitter(seed: int, pos: Vector3) -> float

# exclusion
var ex := FoliageExclusion.load_registry(sites_path = "res://reborn/data/village-sites.json", routes_path = "", include_underground = false)
ex.is_excluded(x: float, z: float, margin_m: float = 0.0, mask: int = FoliageExclusion.ALL) -> bool      # mask: SITES = 1, CORRIDORS = 2, ALL = 3
ex.exclusion_weight(x, z, feather_m: float, margin_m: float = 0.0, mask = ALL) -> float                  # 0 inside .. 1 beyond feather: density multiplier
ex.distance_to_nearest(x, z, limit_m = 48.0, mask = ALL) -> float ; ex.site_at(x, z, margin_m = 0.0) -> String ; ex.describe() ; ex.problems
FoliageExclusion.near_water(liquid_fn: Callable, x, z, h: float, buffer_m: float, streamer: TerrainStreamer = null, samples: int = 8) -> bool
FoliageExclusion.shore_distance(info: Image, rect: Vector4, x, z) -> float    # signed m, > 0 in water, NAN outside; the O(1) riverbank test: > -buffer_m
```
Tint rule keys (defaults in `FoliageBake.DEFAULT_RULES`; unknown keys ignored): hue_jitter 0.035, moisture 0.5, sediment 0.35, altitude 0.5, alt_m [0,400],
vigour 0.10, vigour_scale_m 45, biome 1.0, optional biome_tint (6 Colors, ta ga po le ko onu). The biome table is an art placeholder for the technical artist.

## Measured (desktop CPU, GDScript, this sandbox; NOT Android)
- bake per instance on real Le-Wahi terrain (14 resident sectors, 2000 points, 8 giants): 38.7 us/call = canopy_sun 3.7 + occlusion 30.2 (17 height_at) + hashes. ground_tint 11.5 us. Synthetic terrain: 18.8 us.
  A ~4500 instance Le-Wahi sector costs ~175 ms of bake, ~65 ms for the 1441-instance litter kind alone: spread the jobs or set `"ao": false` / a small "ao_radius" on litter.
- is_excluded: 0.71 us away from the registry (bounds early-out), 3.64 us around Le-Koro. near_water: up to 17 liquid_fn calls (use shore_distance instead).
- CPU gap noise vs the baked 4 m canopy_gap texture (same construction as publish_canopy): max error 0.0181 with the 2 m half-texel shift, 0.117 without (1.5 m: 0.029, 2.5 m: 0.031).
- AO: hollow 0.529, ridge 1.000, plain slope 1.000 (radius 6 m); a 55 m giant 4 m away drops a 3 m plant's AO by > 0.1.

## Limits and concerns
- Route geometry is NOT in the shipped registry (`res://reborn/data/village-sites.json` has route names only). Corridors come from `res://reborn/data/routes.json` if present,
  else (desktop checkout only) from `design/mata-nui-reborn/blueprint/blueprint.json`. For Android, `tools/reborn/village_sites.py` should also export `routes` to routes.json (not done, not my file).
- Settlement exclusion with no villages built carves a 220 x 220 m bald square in the rainforest at Le-Koro: keep it behind a flag or use `exclusion_weight` with a feather. Onu-Koro (underground) is skipped by default.
- The shader's ragged gap rim (float32 GLSL hash) cannot be reproduced on the CPU; `CanopySampler.rim_rag` is 0 by default (an independent CPU rag would double the rim error). Region map is read nearest-texel (GPU: bilinear, 16 m texels), water map nearest (4 m).
- Heights/regions/masks come from TerrainStreamer and fall back to the far layer where a sector is not resident, so a bake near a sector border depends on residency (scatter already has that property).
- `foliage_species.json` does not exist yet: the "tint_rules" / "tint" key layout is my assumption, the technical artist should confirm it.
- Test exit prints "7 ObjectDB instances leaked / 2 dummy texture RIDs" after the real TerrainStreamer was freed: not investigated, looks like streamer texture noise at exit; exit code stays 0.
