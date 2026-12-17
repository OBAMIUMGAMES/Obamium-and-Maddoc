class_name FoliageBake
extends RefCounted
## Build-time per-instance lighting and colour for the foliage scatter (design/mata-nui-reborn/foliage/FOLIAGE-SYSTEM.md).
##
## Pure functions over a [TerrainStreamer]: the same inputs always give the same output, nothing is stored and no node is touched,
## so the scatter can call them from its (deterministic) item builder and write the result into the MultiMesh buffer:
## [codeblock]
## var cs := FoliageBake.make_canopy_sampler(streamer, _gap_noise, water_info_image, water.info_rect())   # once per attach
## var rules := FoliageBake.rules_for(species_table, "rf_gelmi")                                             # once per kind
## # per instance (pos = ground origin, height_m = the instance's height, giants = Array of Vector3(x, height_m, z)):
## var custom: Vector4 = FoliageBake.bake(streamer, pos, height_m, {"seed": ki}, giants, cs)   # -> CUSTOM.xyzw
## var tint: Color = FoliageBake.ground_tint(streamer, pos.x, pos.z, kd["tint"], rules)         # -> COLOR (a = 1)
## [/codeblock]
##
## Where each CUSTOM channel comes from (contract table in FOLIAGE-SYSTEM.md):
## [br]x = canopy sun access = 1 - [method canopy_cover]. The canopy cover is the CPU twin of canopy.gdshaderinc [code]canopy_cover()[/code]:
## the Le-Wahi biome weight (region weights), the treefall-gap noise (the scatter's [code]_gap_noise[/code], which publish_canopy bakes at
## 4 m a texel into [code]canopy_gap[/code]) and the water map's signed shore distance (the roof opens over rivers and lakes).
## The shader's height ramp (crowns above 32 m stay lit) is NOT baked: it depends on the vertex, the shader keeps it.
## [br]y = ambient occlusion = terrain concavity (a hollow darkens, a ridge and a slope do not) minus crowding under giants.
## [br]z = wind phase, w = stiffness jitter, both stable hashes of position.
##
## Limits, stated so nobody trusts the numbers beyond what they are:
## [br]- The gap noise is reproduced exactly (same FastNoiseLite object, shifted half a texel to match the baked texture, see
## [constant CanopySampler.TEXEL_SHIFT_M]); the biome and shore maps are read nearest-texel where the GPU reads bilinear (16 m and 4 m texels).
## [br]- The shader's ragged gap rim uses a float32 GLSL hash that a CPU cannot reproduce, so it is OFF by default
## ([member CanopySampler.rim_rag] = 0): an independent CPU rag would double the rim error instead of removing it.
## [br]- Heights, regions and masks come from [TerrainStreamer], which answers from the far layer where a sector is not resident. A bake near a
## sector border therefore depends on which neighbours are resident. Scatter jobs already have that property; the bake adds no new one.
## [br]- Not thread safe on the very first call (lazy noise objects): call [method warm_up] once on the main thread.

## Same threshold the scatter uses to open treefall gaps (RebornScatter.GAP_T): documentation only, the sampler reads the noise.
const GAP_T := 0.30
## Lowest and highest value any component of [method ground_tint] may take: the plant meshes keep b >= 0.6 so their leaf flag survives.
const TINT_MIN := 0.6
const TINT_MAX := 1.4
## Gain from mean concavity (sin of the horizon angle, 0..1) to lost ambient light, and its ceiling.
const HOLLOW_GAIN := 2.2
const HOLLOW_MAX := 0.6
## Share of the ambient light a full crowd of giants can take, split between crown shade and root/buttress crowding.
const CROWD_MAX := 0.4
const CROWN_SHADE := 0.55
const ROOT_SHADE := 0.45
## Default crown radius as a fraction of a giant's height (rf_ceiba: 34 m / 95 m before scaling).
const CROWN_RATIO := 0.33
## Direction pairs of the AO ring: 4 axes x 2 sides = 8 samples per radius.
const AXES: Array[Vector2] = [Vector2(1.0, 0.0), Vector2(0.70710678, 0.70710678), Vector2(0.0, 1.0), Vector2(-0.70710678, 0.70710678)]
## Biome tint multipliers in TerrainStreamer.region_at order: ta ga po le ko onu. Art placeholders, overridable by rules["biome_tint"].
const BIOME_TINT: Array[Color] = [
	Color(1.06, 0.97, 0.86), Color(0.97, 1.03, 1.03), Color(1.10, 1.00, 0.82),
	Color(0.96, 1.04, 0.94), Color(0.95, 1.00, 1.10), Color(0.92, 0.94, 0.97)]
## Tint rule defaults (keys of the species table's tint block; unknown keys are ignored, missing keys fall back here):
## hue_jitter  +-fractional chroma shift along the yellow <-> teal axis, per instance;
## moisture    0..1 strength of dry (pale olive) <-> wet (deep cool green) by the moisture mask;
## sediment    0..1 strength of the paler, warmer silt tint;
## altitude    0..1 strength of the cooler, paler tint between alt_m[0] and alt_m[1];
## vigour      +-brightness/greenness amplitude of the patch-scale vigour noise (patches of vigour_scale_m);
## biome       0..1 weight of the biome table.
const DEFAULT_RULES := {
	"hue_jitter": 0.035, "moisture": 0.5, "sediment": 0.35, "altitude": 0.5, "alt_m": [0.0, 400.0],
	"vigour": 0.10, "vigour_scale_m": 45.0, "biome": 1.0,
}

static var _vigour_noise: FastNoiseLite


## CPU copy of the data canopy.gdshaderinc reads. Build one with [method make_canopy_sampler] and share it.
class CanopySampler extends RefCounted:
	## publish_canopy bakes noise(i, j) into texel (i, j) and the GPU reads bilinear at texel centres, so the shader sees the noise half
	## a 4 m texel (2 m) towards -x/-z of the lookup position. Verified against a baked image in tests/reborn/foliage_bake_test.gd.
	const TEXEL_SHIFT_M := 2.0
	## Treefall-gap noise, the scatter's _gap_noise (shared, read only).
	var gap_noise: FastNoiseLite
	## Island rect the shader's canopy_rect covers: origin x, z, size x, z (metres). Outside it the cover is 0, as on the GPU.
	var rect := Vector4.ZERO
	## Water map (RGBA8, G = signed shore distance (sd / 32) * 0.5 + 0.5, sd > 0 in water) or null; [member shore_rect] is its rect.
	var shore: Image
	var shore_rect := Vector4.ZERO
	## Amplitude multiplier of the ragged gap rim (0 = smooth rim, 1 = the shader's amplitude with a CPU hash). See the class note.
	var rim_rag := 0.0
	var rag_noise: FastNoiseLite

	## Gap noise 0..1 as the shader sees it (0.65 is the scatter's gap threshold).
	func gap_value(x: float, z: float) -> float:
		return gap_noise.get_noise_2d(x - TEXEL_SHIFT_M, z - TEXEL_SHIFT_M) * 0.5 + 0.5

	## Signed distance to the nearest shore in metres (> 0 in water, clamped to +-32), or NAN where there is no water map.
	func shore_distance(x: float, z: float) -> float:
		if shore == null or shore_rect.z <= 0.0:
			return NAN
		var u := (x - shore_rect.x) / shore_rect.z
		var v := (z - shore_rect.y) / shore_rect.w
		if u <= 0.0 or v <= 0.0 or u >= 1.0 or v >= 1.0:
			return NAN
		var px := shore.get_pixel(int(u * shore.get_width()), int(v * shore.get_height()))
		return (px.g * 2.0 - 1.0) * 32.0

	## Ragged-rim offset in about -0.5..0.5 (0 when [member rim_rag] is 0).
	func rag(x: float, z: float) -> float:
		if rim_rag <= 0.0 or rag_noise == null:
			return 0.0
		return (rag_noise.get_noise_2d(x, z) * 0.5) * rim_rag


## Build a sampler. [param gap_noise] is RebornScatter._gap_noise; [param water_info] the RGBA8 image behind RebornWater.info_texture()
## (get_image() once) with [param water_rect] = RebornWater.info_rect(); both water arguments may be omitted.
## [codeblock]
## var cs := FoliageBake.make_canopy_sampler(streamer, _gap_noise)
## [/codeblock]
static func make_canopy_sampler(streamer: TerrainStreamer, gap_noise: FastNoiseLite, water_info: Image = null, water_rect: Vector4 = Vector4.ZERO) -> CanopySampler:
	var s := CanopySampler.new()
	s.gap_noise = gap_noise
	var ext := streamer.island_extent()
	s.rect = Vector4(streamer.origin.x, streamer.origin.y, ext.x, ext.y)
	s.shore = water_info
	s.shore_rect = water_rect
	s.rag_noise = FastNoiseLite.new()
	s.rag_noise.noise_type = FastNoiseLite.TYPE_SIMPLEX_SMOOTH
	s.rag_noise.seed = 4177
	s.rag_noise.frequency = 0.09
	s.rag_noise.fractal_octaves = 2
	return s


## Create the lazy noise objects now (call once on the main thread before any worker thread uses the bake).
static func warm_up() -> void:
	_vigour()


## 0 in the open, 1 under a closed rainforest roof: the CPU twin of canopy_cover() in canopy.gdshaderinc.
## Without a [param sampler] only the biome term is evaluated (no gap noise, no water).
## [codeblock]
## var c := FoliageBake.canopy_cover(streamer, x, z, cs)   # 0.0 in a treefall gap, 1.0 in closed forest
## [/codeblock]
static func canopy_cover(streamer: TerrainStreamer, x: float, z: float, sampler: CanopySampler = null) -> float:
	if sampler != null and sampler.rect.z > 0.0:
		var r := sampler.rect
		if x <= r.x or z <= r.y or x >= r.x + r.z or z >= r.y + r.w:
			return 0.0
	var le := streamer.region_at(x, z)[3]
	var cover := smoothstep(0.40, 0.75, le)
	if cover <= 0.0 or sampler == null or sampler.gap_noise == null:
		return cover
	var rag := sampler.rag(x, z)
	cover *= 1.0 - smoothstep(0.555, 0.69, sampler.gap_value(x, z) + rag * 0.09)
	if cover <= 0.0:
		return 0.0
	var sd := sampler.shore_distance(x, z)
	if not is_nan(sd):
		cover *= smoothstep(3.0, 19.0, -sd + rag * 10.0)
	return clampf(cover, 0.0, 1.0)


## Sun access 0..1 at a ground position (1 = open sky): 1 - [method canopy_cover]. This is CUSTOM.x.
static func canopy_sun(streamer: TerrainStreamer, x: float, z: float, sampler: CanopySampler = null) -> float:
	return 1.0 - canopy_cover(streamer, x, z, sampler)


## Ambient occlusion 0..1 (1 = unoccluded) at [param pos] (only x, z are read; the centre height is taken from the terrain, so a sunk
## instance origin does not matter). Terrain term: for each of 4 axes the mean height of the two ring points at +-radius minus the centre
## height is the concavity along that axis (a plane gives 0, a hollow > 0, a ridge < 0); only hollows darken. Evaluated at
## [param radius_m] (weight 0.6) and half of it (0.4). Crowding term: [param neighbours] is an Array of Vector3 (x = world x, y = the
## tree's HEIGHT in metres, z = world z) of taller trees nearby; a tree darkens the ground under its crown (radius [param crown_ratio] x its
## height) and, more strongly, around its trunk foot. A tree no taller than [param height_m] (including the instance itself) never shades.
## Cost: 17 [method TerrainStreamer.height_at] calls plus one pass over the neighbours.
## [codeblock]
## var giants: Array = [Vector3(120.0, 52.0, -40.0)]    # a 52 m tree at (120, -40)
## var ao := FoliageBake.occlusion(streamer, Vector3(118.0, 0.0, -36.0), 4.0, giants, 3.0)
## [/codeblock]
static func occlusion(streamer: TerrainStreamer, pos: Vector3, radius_m: float, neighbours: Array = [], height_m: float = 0.0, crown_ratio: float = CROWN_RATIO) -> float:
	var h0 := streamer.height_at(pos.x, pos.z)
	if is_nan(h0):
		return 1.0
	var occ := 0.0
	var r2 := radius_m * 0.5
	for ax: Vector2 in AXES:
		occ += 0.6 * _axis_hollow(streamer, pos.x, pos.z, h0, ax, radius_m) + 0.4 * _axis_hollow(streamer, pos.x, pos.z, h0, ax, r2)
	var terrain_loss := clampf(occ * 0.25 * HOLLOW_GAIN, 0.0, HOLLOW_MAX)
	var crowd := 0.0
	if not neighbours.is_empty():
		crowd = _crowding(pos.x, pos.z, height_m, neighbours, crown_ratio)
	return clampf(1.0 - terrain_loss - crowd * CROWD_MAX, 0.0, 1.0)


## Pack a giant for the [param neighbours] argument of [method occlusion] / [method bake]: Vector3(x, height_m, z).
static func neighbour(origin: Vector3, height_m: float) -> Vector3:
	return Vector3(origin.x, height_m, origin.z)


## Stable hash of the instance position, 0..1 (CUSTOM.z, the wind phase). Position is quantised to 5 cm; y is ignored so a re-sunk or
## re-aligned instance keeps its phase.
static func phase(pos: Vector3) -> float:
	return _hash01(floori(pos.x * 20.0), floori(pos.z * 20.0), 0x51)


## Stable per-species hash of the position, 0..1 (CUSTOM.w, stiffness/vigour jitter). Different [param seed] values are independent.
static func jitter(seed: int, pos: Vector3) -> float:
	return _hash01(floori(pos.x * 20.0), floori(pos.z * 20.0), 0x1000 + seed * 7919)


## Per-instance colour multiplier from the ground the instance stands on. Components multiply [param base] (the kind's own tint) by:
## biome (region weights x [constant BIOME_TINT]), moisture and sediment (mask g, b), altitude, patch-scale vigour noise and a per-instance
## hue jitter along the yellow <-> teal axis; every component of the result is clamped to [0.6, 1.4] and alpha is 1 (contract: COLOR.a = 1).
## Kinds whose base tint is below 0.6 (dark rock, dead wood) are not meant for this function: they would be lifted to 0.6.
## [param rules] uses the keys of [constant DEFAULT_RULES]; missing keys use the defaults, an empty dictionary is valid.
## [codeblock]
## var tint := FoliageBake.ground_tint(streamer, x, z, Color(0.85, 1.0, 0.8), FoliageBake.rules_for(table, "shrub_03"))
## [/codeblock]
static func ground_tint(streamer: TerrainStreamer, x: float, z: float, base: Color, rules: Dictionary = {}) -> Color:
	var f := Vector3.ONE
	var reg := streamer.region_at(x, z)
	var mask := streamer.mask_at(x, z)
	var bw := float(rules.get("biome", DEFAULT_RULES["biome"]))
	var wsum := reg[0] + reg[1] + reg[2] + reg[3] + reg[4] + reg[5]
	if bw > 0.0 and wsum > 0.001:
		var table: Array = rules.get("biome_tint", BIOME_TINT)
		var bt := Vector3.ZERO
		for i in 6:
			var c := table[i] as Color
			bt += Vector3(c.r, c.g, c.b) * (reg[i] / wsum)
		f = f.lerp(bt, bw)
	var km := float(rules.get("moisture", DEFAULT_RULES["moisture"]))
	f *= Vector3.ONE.lerp(Vector3(1.07, 1.01, 0.84).lerp(Vector3(0.93, 1.03, 0.95), smoothstep(0.05, 0.8, mask.g)), km)
	f *= Vector3.ONE.lerp(Vector3(1.06, 1.03, 0.96), clampf(mask.b, 0.0, 1.0) * float(rules.get("sediment", DEFAULT_RULES["sediment"])))
	var ka := float(rules.get("altitude", DEFAULT_RULES["altitude"]))
	if ka > 0.0:
		var alt: Array = rules.get("alt_m", DEFAULT_RULES["alt_m"])
		var h := streamer.height_at(x, z)
		if not is_nan(h):
			var a := clampf((h - float(alt[0])) / maxf(float(alt[1]) - float(alt[0]), 1.0), 0.0, 1.0)
			f *= Vector3.ONE.lerp(Vector3(0.94, 0.98, 1.06), a * ka)
	var amp := float(rules.get("vigour", DEFAULT_RULES["vigour"]))
	if amp > 0.0:
		var sc := 1.0 / maxf(float(rules.get("vigour_scale_m", DEFAULT_RULES["vigour_scale_m"])), 1.0)
		var dv := _vigour().get_noise_2d(x * sc, z * sc) * amp
		f *= Vector3(1.0 - 0.35 * dv, 1.0 + dv, 1.0 - 0.2 * dv)
	var hj := float(rules.get("hue_jitter", DEFAULT_RULES["hue_jitter"]))
	if hj > 0.0:
		var s := _hash01(floori(x * 20.0), floori(z * 20.0), 0x33) * 2.0 - 1.0
		f += Vector3(0.7, 0.2, -0.7) * (hj * s)
	return Color(clampf(base.r * f.x, TINT_MIN, TINT_MAX), clampf(base.g * f.y, TINT_MIN, TINT_MAX), clampf(base.b * f.z, TINT_MIN, TINT_MAX), 1.0)


## Tint rules for one kind: [constant DEFAULT_RULES] overridden by the species table entry (reborn/data/foliage_species.json, written by the
## technical artist). The entry's "tint_rules" or "tint" Dictionary is used when present, else the entry itself; unknown keys are ignored.
static func rules_for(species: Dictionary, kind: String) -> Dictionary:
	var out: Dictionary = DEFAULT_RULES.duplicate()
	var entry: Variant = species.get(kind, {})
	if entry is Dictionary:
		var e := entry as Dictionary
		var src: Variant = e.get("tint_rules", e.get("tint", e))
		if src is Dictionary:
			for k: Variant in (src as Dictionary):
				out[k] = (src as Dictionary)[k]
	return out


## Read the species table (res://reborn/data/foliage_species.json); an empty Dictionary when the file is missing or malformed.
static func load_species(path: String = "res://reborn/data/foliage_species.json") -> Dictionary:
	if not FileAccess.file_exists(path):
		return {}
	var parsed: Variant = JSON.parse_string(FileAccess.get_file_as_string(path))
	return parsed as Dictionary if parsed is Dictionary else {}


## The whole per-instance bake: Vector4(sun, ao, phase, jitter) = CUSTOM.xyzw. [param kind_rules] keys (all optional): "sun" (bool, false
## writes 1.0), "ao" (bool, false writes 1.0), "ao_radius" (metres, default 18 % of [param height_m] clamped to 2.5..8), "crown_ratio",
## "seed" (int, species index for the jitter). [param neighbours] as in [method occlusion] (may be empty).
## Cost on a desktop CPU is printed by tests/reborn/foliage_bake_test.gd.
## [codeblock]
## var custom := FoliageBake.bake(streamer, Vector3(10.0, 5.0, 20.0), 6.0, {"seed": 3}, [], cs)
## buffer[o + 16] = custom.x; buffer[o + 17] = custom.y; buffer[o + 18] = custom.z; buffer[o + 19] = custom.w
## [/codeblock]
static func bake(streamer: TerrainStreamer, pos: Vector3, height_m: float, kind_rules: Dictionary = {}, neighbours: Array = [], sampler: CanopySampler = null) -> Vector4:
	var sun := 1.0
	if bool(kind_rules.get("sun", true)):
		sun = canopy_sun(streamer, pos.x, pos.z, sampler)
	var ao := 1.0
	if bool(kind_rules.get("ao", true)):
		var radius := float(kind_rules.get("ao_radius", clampf(height_m * 0.18, 2.5, 8.0)))
		ao = occlusion(streamer, pos, radius, neighbours, height_m, float(kind_rules.get("crown_ratio", CROWN_RATIO)))
	return Vector4(sun, ao, phase(pos), jitter(int(kind_rules.get("seed", 0)), pos))


# ------------------------------------------------------------------------------------------------ internals

## sin(horizon angle) of the concavity along one axis at one radius: 0 for planes and ridges.
static func _axis_hollow(streamer: TerrainStreamer, x: float, z: float, h0: float, ax: Vector2, r: float) -> float:
	var h1 := streamer.height_at(x + ax.x * r, z + ax.y * r)
	var h2 := streamer.height_at(x - ax.x * r, z - ax.y * r)
	if is_nan(h1) or is_nan(h2):
		return 0.0
	var t := ((h1 + h2) * 0.5 - h0) / maxf(r, 0.01)
	if t <= 0.0:
		return 0.0
	return t / sqrt(1.0 + t * t)


## 0..1 combined shade of the taller neighbours on a point: crown shade under the crown plus root crowding around the trunk foot.
static func _crowding(x: float, z: float, height_m: float, neighbours: Array, crown_ratio: float) -> float:
	var keep := 1.0
	for nb: Vector3 in neighbours:
		var th := nb.y
		if th <= height_m:
			continue
		var dx := x - nb.x
		var dz := z - nb.z
		var crown := th * crown_ratio
		var reach := crown * 1.15
		var d2 := dx * dx + dz * dz
		if d2 >= reach * reach:
			continue
		var d := sqrt(d2)
		var under := 1.0 - smoothstep(0.55 * crown, 1.15 * crown, d)
		var foot := 1.0 - smoothstep(0.03 * th, 0.10 * th, d)
		var tall := smoothstep(height_m, height_m * 2.0 + 6.0, th)
		keep *= 1.0 - clampf((under * CROWN_SHADE + foot * ROOT_SHADE) * tall, 0.0, 0.9)
	return 1.0 - keep


static func _vigour() -> FastNoiseLite:
	if _vigour_noise == null:
		var n := FastNoiseLite.new()
		n.noise_type = FastNoiseLite.TYPE_SIMPLEX_SMOOTH
		n.seed = 9031
		n.frequency = 1.0
		n.fractal_octaves = 2
		_vigour_noise = n
	return _vigour_noise


## Murmur3 32-bit finaliser: well mixed, platform independent (integers only).
static func _mix32(v: int) -> int:
	var h := v & 0xFFFFFFFF
	h ^= h >> 16
	h = (h * 0x85EBCA6B) & 0xFFFFFFFF
	h ^= h >> 13
	h = (h * 0xC2B2AE35) & 0xFFFFFFFF
	h ^= h >> 16
	return h


## Hash of two integer lattice coordinates and a salt to [0, 1).
static func _hash01(a: int, b: int, salt: int) -> float:
	var h := _mix32(a + 0x9E3779B9 + _mix32(b + salt * 0x85EBCA6B))
	return float(h) / 4294967296.0
