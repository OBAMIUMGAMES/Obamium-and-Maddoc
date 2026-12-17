extends SceneTree
## Headless checks for the foliage bake and exclusion libraries (reborn/terrain/foliage_bake.gd, foliage_exclusion.gd).
## cd native-godot/game && godot --headless --path . --script ../tests/reborn/foliage_bake_test.gd
## Exit code 0 = every check passed, 1 = at least one failed. Timing lines are informational (desktop CPU, GDScript), never asserted.

const BakeRef := preload("res://reborn/terrain/foliage_bake.gd")
const ExclusionRef := preload("res://reborn/terrain/foliage_exclusion.gd")

var _fails := 0
var _checks := 0


## Synthetic terrain: no files, no rendering. Heights come from [member mode]; the biome is Le-Wahi at weight [member le].
class FakeStreamer extends TerrainStreamer:
	var mode := "plane"
	var le := 1.0
	var moisture := 0.5

	func height_at(x: float, z: float) -> float:
		match mode:
			"hollow":
				return -4.0 * exp(-(x * x + z * z) / 72.0)
			"ridge":
				return 4.0 * exp(-(x * x + z * z) / 72.0)
			"plane":
				return 2.0 + 0.3 * x
			"void":
				return NAN
		return 0.0

	func region_at(_x: float, _z: float) -> PackedFloat32Array:
		return PackedFloat32Array([1.0 - le, 0.0, 0.0, le, 0.0, 0.0])

	func mask_at(_x: float, _z: float) -> Color:
		return Color(0.0, moisture, 0.1, 0.0)

	func island_extent() -> Vector2:
		return Vector2(3072.0, 4704.0)


func _init() -> void:
	_test_hash_and_determinism()
	_test_occlusion()
	_test_canopy_against_baked_texture()
	_test_canopy_cover()
	_test_ground_tint()
	_test_exclusion_synthetic()
	_test_exclusion_registry()
	_test_water_helpers()
	await _test_real_island()
	BakeRef._vigour_noise = null   # a static the script would otherwise hold until exit
	print("foliage_bake_test: %d checks, %d failed" % [_checks, _fails])
	quit(1 if _fails > 0 else 0)


func _check(ok: bool, what: String) -> void:
	_checks += 1
	if not ok:
		_fails += 1
		print("FAIL: ", what)


func _scatter_gap_noise() -> FastNoiseLite:
	# the same construction as RebornScatter._ready (seed_base 20261217)
	var n := FastNoiseLite.new()
	n.noise_type = FastNoiseLite.TYPE_SIMPLEX_SMOOTH
	n.seed = 20261217 ^ 0x6A9
	n.frequency = 1.0 / 55.0
	n.fractal_octaves = 2
	return n


func _fake(mode: String) -> FakeStreamer:
	var s := FakeStreamer.new()
	s.mode = mode
	return s


# ---------------------------------------------------------------------------------------------------- bake
func _test_hash_and_determinism() -> void:
	var s := _fake("plane")
	var cs := BakeRef.make_canopy_sampler(s, _scatter_gap_noise())
	var giants: Array = [Vector3(30.0, 55.0, 12.0), Vector3(-20.0, 48.0, 5.0)]
	var rules := {"seed": 4}
	var a: Vector4 = BakeRef.bake(s, Vector3(12.3, 5.0, 8.7), 6.0, rules, giants, cs)
	var b: Vector4 = BakeRef.bake(s, Vector3(12.3, 5.0, 8.7), 6.0, rules, giants, cs)
	_check(var_to_bytes(a) == var_to_bytes(b), "bake: identical inputs give identical bytes")
	var cs2 := BakeRef.make_canopy_sampler(s, _scatter_gap_noise())
	var c: Vector4 = BakeRef.bake(s, Vector3(12.3, 5.0, 8.7), 6.0, rules, giants, cs2)
	_check(var_to_bytes(a) == var_to_bytes(c), "bake: a freshly built sampler gives the same bytes")
	_check(var_to_bytes(BakeRef.ground_tint(s, 3.0, 4.0, Color(0.85, 1.0, 0.8), {})) == var_to_bytes(BakeRef.ground_tint(s, 3.0, 4.0, Color(0.85, 1.0, 0.8), {})), "ground_tint: deterministic")
	# range of every channel over a field of positions, and spread of phase / jitter
	var lo := Vector4(9, 9, 9, 9)
	var hi := Vector4(-9, -9, -9, -9)
	var rng := RandomNumberGenerator.new()
	rng.seed = 7
	var ok := true
	for i in 600:
		var p := Vector3(rng.randf_range(-250.0, 250.0), 0.0, rng.randf_range(-250.0, 250.0))
		var v: Vector4 = BakeRef.bake(s, p, rng.randf_range(1.0, 60.0), {"seed": i % 5}, giants, cs)
		for k in 4:
			lo[k] = minf(lo[k], v[k])
			hi[k] = maxf(hi[k], v[k])
			if v[k] < 0.0 or v[k] > 1.0 or is_nan(v[k]):
				ok = false
	_check(ok, "bake: sun, ao, phase, jitter all in 0..1 (%s .. %s)" % [lo, hi])
	_check(hi.z - lo.z > 0.9 and hi.w - lo.w > 0.9, "bake: phase and jitter cover the unit interval")
	_check(BakeRef.phase(Vector3(1, 2, 3)) == BakeRef.phase(Vector3(1, 99, 3)), "phase ignores y")
	_check(BakeRef.jitter(1, Vector3(5, 0, 5)) != BakeRef.jitter(2, Vector3(5, 0, 5)), "jitter: seeds are independent")
	var rules_off := {"sun": false, "ao": false}
	var off: Vector4 = BakeRef.bake(s, Vector3(12.3, 5.0, 8.7), 6.0, rules_off, giants, cs)
	_check(off.x == 1.0 and off.y == 1.0, "bake: sun/ao switches write 1.0")
	s.free()


func _test_occlusion() -> void:
	var hollow := _fake("hollow")
	var ridge := _fake("ridge")
	var plane := _fake("plane")
	var p := Vector3(0.0, 0.0, 0.0)
	var ao_h: float = BakeRef.occlusion(hollow, p, 6.0)
	var ao_r: float = BakeRef.occlusion(ridge, p, 6.0)
	var ao_p: float = BakeRef.occlusion(plane, p, 6.0)
	print("  ao hollow %.3f  ridge %.3f  slope %.3f" % [ao_h, ao_r, ao_p])
	_check(ao_h < ao_r - 0.1, "occlusion: hollow darker than ridge")
	_check(ao_r > 0.999 and ao_p > 0.999, "occlusion: a ridge and a plain slope are unoccluded")
	_check(ao_h >= 0.0 and ao_h <= 1.0, "occlusion: in range")
	# crowding: a 55 m giant 4 m away shades a 3 m plant; a shorter neighbour and the plant itself do not
	var near: Array = [Vector3(4.0, 55.0, 0.0)]
	var far: Array = [Vector3(200.0, 55.0, 0.0)]
	var low: Array = [Vector3(4.0, 2.0, 0.0)]
	var base: float = BakeRef.occlusion(plane, p, 4.0, [], 3.0)
	var under: float = BakeRef.occlusion(plane, p, 4.0, near, 3.0)
	_check(under < base - 0.1, "occlusion: a giant's root zone darkens the plant (%.3f -> %.3f)" % [base, under])
	_check(BakeRef.occlusion(plane, p, 4.0, far, 3.0) == base, "occlusion: a distant giant changes nothing")
	_check(BakeRef.occlusion(plane, p, 4.0, low, 3.0) == base, "occlusion: a shorter neighbour does not shade")
	_check(BakeRef.occlusion(plane, p, 4.0, [BakeRef.neighbour(p, 3.0)], 3.0) == base, "occlusion: an instance does not shade itself")
	_check(BakeRef.occlusion(_fake("void"), p, 4.0) == 1.0, "occlusion: off-map terrain gives 1.0")
	for s: FakeStreamer in [hollow, ridge, plane]:
		s.free()


func _test_canopy_against_baked_texture() -> void:
	# Rebuild canopy_gap exactly as RebornScatter.publish_canopy does for a 480 x 480 m window, then compare the CPU value at
	# random points with the bilinear sample the GPU would take (texel centres at (i + 0.5) / w).
	var gap := _scatter_gap_noise()
	var px := 4.0
	var rect := Vector4(-240.0, -240.0, 480.0, 480.0)
	var m := gap.duplicate() as FastNoiseLite
	m.frequency = gap.frequency * px
	m.offset = Vector3(rect.x / px, rect.y / px, 0.0)
	var w := int(rect.z / px)
	var h := int(rect.w / px)
	var img := m.get_image(w, h, false, false, false)
	var s := _fake("plane")
	var cs := BakeRef.make_canopy_sampler(s, gap)
	var rng := RandomNumberGenerator.new()
	rng.seed = 11
	var err_shift := 0.0
	var err_none := 0.0
	for i in 400:
		var x := rng.randf_range(rect.x + 8.0, rect.x + rect.z - 8.0)
		var z := rng.randf_range(rect.y + 8.0, rect.y + rect.w - 8.0)
		var gpu := _bilinear(img, (x - rect.x) / px - 0.5, (z - rect.y) / px - 0.5)
		err_shift = maxf(err_shift, absf(cs.gap_value(x, z) - gpu))
		err_none = maxf(err_none, absf(gap.get_noise_2d(x, z) * 0.5 + 0.5 - gpu))
	print("  gap texture vs CPU: max error %.4f with the half-texel shift, %.4f without" % [err_shift, err_none])
	# the residual is the 8-bit texture (0.004) plus bilinear interpolation of 4 m texels: measured optimum of the shift is 2.0 m
	# (1.5 m -> 0.029, 2.5 m -> 0.031, 0 -> 0.117)
	_check(err_shift < 0.025, "canopy: CPU gap value matches the baked 4 m texture (max error %.4f)" % err_shift)
	_check(err_shift < err_none, "canopy: the half-texel shift is closer to the texture than none")
	s.free()


func _bilinear(img: Image, fx: float, fz: float) -> float:
	var x0 := floori(fx)
	var z0 := floori(fz)
	var tx := fx - x0
	var tz := fz - z0
	var v00 := img.get_pixel(x0, z0).r
	var v10 := img.get_pixel(x0 + 1, z0).r
	var v01 := img.get_pixel(x0, z0 + 1).r
	var v11 := img.get_pixel(x0 + 1, z0 + 1).r
	return lerpf(lerpf(v00, v10, tx), lerpf(v01, v11, tx), tz)


func _test_canopy_cover() -> void:
	var gap := _scatter_gap_noise()
	var s := _fake("plane")
	var cs := BakeRef.make_canopy_sampler(s, gap)
	# find a closed-forest point and a treefall-gap point in a 800 m window
	var closed := Vector2.ZERO
	var open := Vector2.ZERO
	var gmin := 9.0
	var gmax := -9.0
	var x := -400.0
	while x <= 400.0:
		var z := -400.0
		while z <= 400.0:
			var g: float = cs.gap_value(x, z)
			if g < gmin:
				gmin = g
				closed = Vector2(x, z)
			if g > gmax:
				gmax = g
				open = Vector2(x, z)
			z += 8.0
		x += 8.0
	print("  gap value range in the window %.3f .. %.3f" % [gmin, gmax])
	var cover_closed: float = BakeRef.canopy_cover(s, closed.x, closed.y, cs)
	var cover_open: float = BakeRef.canopy_cover(s, open.x, open.y, cs)
	_check(cover_closed > 0.99, "canopy: closed forest cover ~1 (%.3f)" % cover_closed)
	_check(cover_open < cover_closed - 0.5, "canopy: a treefall gap opens the roof (%.3f)" % cover_open)
	_check(absf(BakeRef.canopy_sun(s, closed.x, closed.y, cs) - (1.0 - cover_closed)) < 1e-6, "canopy: sun = 1 - cover")
	# other biome: no rainforest roof
	s.le = 0.0
	_check(BakeRef.canopy_sun(s, closed.x, closed.y, cs) == 1.0, "canopy: no Le-Wahi weight, full sun")
	s.le = 1.0
	# outside the island rect the shader returns 0 cover
	_check(BakeRef.canopy_cover(s, 5000.0, 0.0, cs) == 0.0, "canopy: outside the island rect there is no roof")
	# water: a 4 m-cell map, everything dry except a lake around the closed point
	var wimg := Image.create(64, 64, false, Image.FORMAT_RGBA8)
	var dry := Color(0.0, (-30.0 / 32.0) * 0.5 + 0.5, 0.0, 1.0)
	var wet := Color(0.0, (12.0 / 32.0) * 0.5 + 0.5, 0.0, 1.0)
	wimg.fill(dry)
	var wrect := Vector4(closed.x - 128.0, closed.y - 128.0, 256.0, 256.0)
	for j in range(24, 40):
		for i in range(24, 40):
			wimg.set_pixel(i, j, wet)
	var cw := BakeRef.make_canopy_sampler(s, gap, wimg, wrect)
	_check(absf(cw.shore_distance(closed.x, closed.y) - 12.0) < 0.5, "canopy: shore distance decodes the water map (%.2f)" % cw.shore_distance(closed.x, closed.y))
	_check(BakeRef.canopy_cover(s, closed.x, closed.y, cw) < 0.05, "canopy: the roof opens over water")
	var far_pt := Vector2(wrect.x + 6.0, wrect.y + 6.0)
	_check(is_equal_approx(BakeRef.canopy_cover(s, far_pt.x, far_pt.y, cw), BakeRef.canopy_cover(s, far_pt.x, far_pt.y, cs)), "canopy: dry land keeps its cover with a water map")
	s.free()


func _test_ground_tint() -> void:
	var s := _fake("plane")
	var extreme := {"hue_jitter": 0.6, "moisture": 1.0, "sediment": 1.0, "altitude": 1.0, "vigour": 0.9, "alt_m": [0.0, 10.0]}
	var ok := true
	var rng := RandomNumberGenerator.new()
	rng.seed = 3
	var lo := 9.0
	var hi := -9.0
	for i in 500:
		var base := Color(rng.randf_range(0.6, 1.4), rng.randf_range(0.6, 1.4), rng.randf_range(0.6, 1.4), 0.3)
		s.moisture = rng.randf()
		s.le = rng.randf()
		var c: Color = BakeRef.ground_tint(s, rng.randf_range(-200.0, 200.0), rng.randf_range(-200.0, 200.0), base, extreme if i % 2 == 0 else {})
		for v in [c.r, c.g, c.b]:
			lo = minf(lo, v)
			hi = maxf(hi, v)
			if v < 0.6 - 1e-6 or v > 1.4 + 1e-6:
				ok = false
		if c.a != 1.0:
			ok = false
	_check(ok, "ground_tint: every component in [0.6, 1.4] and alpha 1 (%.3f .. %.3f)" % [lo, hi])
	# plausible response: wet and dry ground tint differently, defaults stay subtle
	var dry := Color()
	var wet := Color()
	s.moisture = 0.0
	dry = BakeRef.ground_tint(s, 10.0, 10.0, Color(1, 1, 1), {"hue_jitter": 0.0, "vigour": 0.0})
	s.moisture = 1.0
	wet = BakeRef.ground_tint(s, 10.0, 10.0, Color(1, 1, 1), {"hue_jitter": 0.0, "vigour": 0.0})
	_check(dry.b < wet.b and dry.r > wet.r, "ground_tint: dry ground is yellower, wet ground greener-cooler (%s vs %s)" % [dry, wet])
	var rules: Dictionary = BakeRef.rules_for({"rf_gelmi": {"tint": {"vigour": 0.2}}}, "rf_gelmi")
	_check(is_equal_approx(float(rules["vigour"]), 0.2) and is_equal_approx(float(rules["moisture"]), 0.5), "rules_for: species entry overrides, defaults fill the rest")
	_check(BakeRef.rules_for({}, "nothing") == BakeRef.DEFAULT_RULES, "rules_for: missing species gives the defaults")
	s.free()


# ------------------------------------------------------------------------------------------------ exclusion
func _test_exclusion_synthetic() -> void:
	var ex := ExclusionRef.new()
	ex.add_site("box", Vector2(100.0, 100.0), Vector2(0.8, 0.6), Vector2(80.0, 40.0), 0.0)
	ex.add_corridor("trail", PackedVector2Array([Vector2(-300.0, 0.0), Vector2(-100.0, 0.0), Vector2(-100.0, 200.0)]), 8.0)
	ex.build()
	_check(ex.is_excluded(100.0, 100.0), "exclusion: centre of a footprint")
	# the long axis (0.8, 0.6) is rotated: a point 38 m along it is inside, 38 m along x is outside the 40 x 20 half extents once rotated
	_check(ex.is_excluded(100.0 + 38.0 * 0.8, 100.0 + 38.0 * 0.6), "exclusion: inside along the rotated long axis")
	_check(not ex.is_excluded(100.0 + 38.0, 100.0, 0.0, ExclusionRef.SITES), "exclusion: the same distance along x is outside the rotated footprint")
	_check(ex.is_excluded(100.0 + 38.0, 100.0, 10.0, ExclusionRef.SITES), "exclusion: a 10 m margin reaches it")
	_check(not ex.is_excluded(100.0, 100.0 + 200.0), "exclusion: 200 m away is free")
	_check(ex.is_excluded(-200.0, 3.0), "exclusion: on the corridor")
	_check(not ex.is_excluded(-200.0, 6.0), "exclusion: beside the corridor (half width 4 m)")
	_check(ex.is_excluded(-200.0, 6.0, 3.0), "exclusion: corridor margin")
	_check(ex.is_excluded(-100.0, 150.0) and not ex.is_excluded(-90.0, 150.0), "exclusion: second corridor segment")
	_check(not ex.is_excluded(-200.0, 3.0, 0.0, ExclusionRef.SITES), "exclusion: mask SITES ignores corridors")
	_check(ex.is_excluded(-200.0, 3.0, 0.0, ExclusionRef.CORRIDORS), "exclusion: mask CORRIDORS sees them")
	# a large margin is honoured even beyond the hash padding
	_check(ex.is_excluded(100.0, 100.0 + 20.0 + 150.0, 140.0), "exclusion: margin larger than the cell padding")
	_check(ex.exclusion_weight(100.0, 100.0, 30.0) == 0.0 and ex.exclusion_weight(100.0, 400.0, 30.0) == 1.0, "exclusion_weight: 0 inside, 1 far")
	var mid := ex.exclusion_weight(140.0, 130.0, 30.0)   # 10 m beyond the short end along the long axis
	_check(mid > 0.0 and mid < 1.0, "exclusion_weight: smooth between (%.3f)" % mid)
	_check(ex.site_at(100.0, 100.0) == "box" and ex.site_at(500.0, 500.0) == "", "exclusion: site_at")
	# empty registry never excludes
	var empty := ExclusionRef.new()
	empty.build()
	_check(not empty.is_excluded(0.0, 0.0, 100.0), "exclusion: empty registry")


func _test_exclusion_registry() -> void:
	var ex := ExclusionRef.load_registry()
	print("  registry: ", ex.describe(), "  problems: ", ex.problems)
	_check(ex.site_count() >= 6, "registry: sites loaded (%d)" % ex.site_count())
	# Le-Koro reserves 220 x 220 m around (-213.1, 1041.9)
	var c := Vector2(-213.1, 1041.9)
	_check(ex.is_excluded(c.x, c.y), "registry: Le-Koro centre is excluded")
	_check(ex.site_at(c.x, c.y) == "le_koro", "registry: the footprint there is le_koro")
	_check(ex.is_excluded(c.x + 108.0, c.y + 108.0, 0.0, ExclusionRef.SITES), "registry: inside the Le-Koro corner")
	_check(not ex.is_excluded(c.x + 110.0 + 200.0, c.y, 0.0, ExclusionRef.SITES), "registry: 200 m beyond the Le-Koro edge is free of footprints")
	_check(not ex.is_excluded(c.x - 110.0 - 200.0, c.y, 0.0, ExclusionRef.SITES), "registry: 200 m beyond the other edge is free too")
	_check(ex.site_at(-592.0, -843.6) == "", "registry: underground Onu-Koro is not reserved at the surface")
	if ex.segment_count() > 0:
		# midpoint of the first Ko-Koro to Kini-Nui segment must sit in its corridor
		var blueprint := JSON.parse_string(FileAccess.get_file_as_string(ProjectSettings.globalize_path("res://").path_join(ExclusionRef.BLUEPRINT_REL).simplify_path())) as Dictionary
		var pts: Array = ((blueprint["routes"] as Dictionary)["ko_le"] as Dictionary)["path_m"]
		var mid := (Vector2(float(pts[0][0]), float(pts[0][1])) + Vector2(float(pts[1][0]), float(pts[1][1]))) * 0.5
		_check(ex.is_excluded(mid.x, mid.y, 0.0, ExclusionRef.CORRIDORS), "registry: the middle of route ko_le is a corridor")
		_check(not ex.is_excluded(mid.x, mid.y, 0.0, ExclusionRef.SITES) or ex.site_at(mid.x, mid.y) != "", "registry: corridor test is independent of sites")
	else:
		print("  (route geometry not found: corridor checks skipped, see problems above)")
	# cost of a query: far from everything (bounds early-out) and inside the registry bounds
	var t0 := Time.get_ticks_usec()
	var hits := 0
	for i in 20000:
		if ex.is_excluded(1200.0 + float(i % 50), -2000.0 + float(i % 37), 8.0):
			hits += 1
	var t_far := float(Time.get_ticks_usec() - t0) / 20000.0
	t0 = Time.get_ticks_usec()
	for i in 20000:
		if ex.is_excluded(-240.0 + float(i % 101), 1000.0 + float(i % 89), 8.0):
			hits += 1
	var t_near := float(Time.get_ticks_usec() - t0) / 20000.0
	print("  TIMING (desktop CPU, GDScript): is_excluded %.2f us away from the registry, %.2f us around Le-Koro (%d hits)" % [t_far, t_near, hits])


func _test_water_helpers() -> void:
	# a round lake of radius 50 m around the origin, level 0, ground 0
	var lake := func(at: Vector3) -> Vector2:
		return Vector2(1.0, 0.0) if Vector2(at.x, at.z).length() < 50.0 else Vector2(3.0, 0.0)
	_check(ExclusionRef.near_water(lake, 10.0, 10.0, -2.0, 5.0), "near_water: in the lake")
	_check(ExclusionRef.near_water(lake, 58.0, 0.0, 3.0, 12.0), "near_water: on the bank within the buffer")
	_check(not ExclusionRef.near_water(lake, 100.0, 0.0, 3.0, 12.0), "near_water: far inland")
	_check(not ExclusionRef.near_water(lake, 58.0, 0.0, 3.0, 4.0), "near_water: a small buffer does not reach the water")
	_check(not ExclusionRef.near_water(Callable(), 0.0, 0.0, 0.0, 10.0), "near_water: no liquid function, no water")
	# shore distance map: 32 x 32 texels of 4 m, G = (sd / 32) * 0.5 + 0.5
	var img := Image.create(32, 32, false, Image.FORMAT_RGBA8)
	for j in 32:
		for i in 32:
			var sd := clampf(float(i - 16) * 4.0, -32.0, 32.0)   # water (positive) on the right half
			img.set_pixel(i, j, Color(0.0, (sd / 32.0) * 0.5 + 0.5, 0.0, 1.0))
	var rect := Vector4(0.0, 0.0, 128.0, 128.0)
	var d_a: float = ExclusionRef.shore_distance(img, rect, 42.0, 50.0)    # texel 10: sd = -24
	var d_b: float = ExclusionRef.shore_distance(img, rect, 90.0, 50.0)    # texel 22: sd = +24
	_check(absf(d_a - (-24.0)) < 0.6 and absf(d_b - 24.0) < 0.6, "shore_distance: reads the map (%.1f on land, %.1f in water)" % [d_a, d_b])
	_check(is_nan(ExclusionRef.shore_distance(img, rect, -5.0, 50.0)) and is_nan(ExclusionRef.shore_distance(null, rect, 5.0, 5.0)), "shore_distance: NAN outside or without a map")


# ---------------------------------------------------------------------------------------------- real island
func _test_real_island() -> void:
	if not FileAccess.file_exists("res://reborn/data/terrain/manifest.json"):
		print("  (terrain data not found: real-island timing skipped)")
		return
	var st := TerrainStreamer.new()
	root.add_child(st)
	await process_frame   # _ready (manifest, far layer, regions) must have run before load_now
	var focus := Vector3(-213.0, 0.0, 1042.0)
	st.load_now(focus, 380.0)
	print("  real streamer: %d sectors resident around Le-Koro" % st.resident_count())
	var cs := BakeRef.make_canopy_sampler(st, _scatter_gap_noise())
	var giants: Array = []
	var rng := RandomNumberGenerator.new()
	rng.seed = 21
	for i in 8:
		giants.append(Vector3(focus.x + rng.randf_range(-40.0, 40.0), rng.randf_range(40.0, 66.0), focus.z + rng.randf_range(-40.0, 40.0)))
	var pts: Array[Vector3] = []
	for i in 2000:
		var x := focus.x + rng.randf_range(-130.0, 130.0)
		var z := focus.z + rng.randf_range(-130.0, 130.0)
		pts.append(Vector3(x, st.height_at(x, z), z))
	var ok := true
	var sun_lo := 9.0
	var sun_hi := -9.0
	var ao_lo := 9.0
	var t0 := Time.get_ticks_usec()
	var first: Array[Vector4] = []
	for p in pts:
		var v: Vector4 = BakeRef.bake(st, p, 6.0, {"seed": 2}, giants, cs)
		first.append(v)
	var t_bake := float(Time.get_ticks_usec() - t0) / float(pts.size())
	for v in first:
		for k in 4:
			if v[k] < 0.0 or v[k] > 1.0 or is_nan(v[k]):
				ok = false
		sun_lo = minf(sun_lo, v.x)
		sun_hi = maxf(sun_hi, v.x)
		ao_lo = minf(ao_lo, v.y)
	_check(ok, "real island: 2000 bakes all in range")
	_check(sun_hi - sun_lo > 0.3, "real island: the canopy varies around Le-Koro (sun %.2f .. %.2f, ao min %.2f)" % [sun_lo, sun_hi, ao_lo])
	var same := true
	for i in 200:
		if var_to_bytes(BakeRef.bake(st, pts[i], 6.0, {"seed": 2}, giants, cs)) != var_to_bytes(first[i]):
			same = false
	_check(same, "real island: repeated bakes are byte-identical")
	t0 = Time.get_ticks_usec()
	for p in pts:
		BakeRef.canopy_sun(st, p.x, p.z, cs)
	var t_sun := float(Time.get_ticks_usec() - t0) / float(pts.size())
	t0 = Time.get_ticks_usec()
	for p in pts:
		BakeRef.occlusion(st, p, 4.0, giants, 6.0)
	var t_ao := float(Time.get_ticks_usec() - t0) / float(pts.size())
	t0 = Time.get_ticks_usec()
	var tint_ok := true
	for p in pts:
		var c: Color = BakeRef.ground_tint(st, p.x, p.z, Color(1, 1, 1), {})
		if c.r < 0.6 - 1e-6 or c.r > 1.4 + 1e-6 or c.g < 0.6 - 1e-6 or c.g > 1.4 + 1e-6 or c.b < 0.6 - 1e-6 or c.b > 1.4 + 1e-6:
			tint_ok = false
	var t_tint := float(Time.get_ticks_usec() - t0) / float(pts.size())
	_check(tint_ok, "real island: ground_tint in [0.6, 1.4]")
	print("  TIMING (desktop CPU, GDScript, real Le-Wahi terrain, %d samples): bake %.1f us/call  (canopy_sun %.1f, occlusion with 8 giants %.1f, ground_tint %.1f)" % [pts.size(), t_bake, t_sun, t_ao, t_tint])
	# the same on the synthetic streamer, to show what the terrain lookups cost
	var fs := _fake("plane")
	var fcs := BakeRef.make_canopy_sampler(fs, _scatter_gap_noise())
	t0 = Time.get_ticks_usec()
	for p in pts:
		BakeRef.bake(fs, p, 6.0, {"seed": 2}, giants, fcs)
	print("  TIMING (desktop CPU, GDScript, synthetic terrain): bake %.1f us/call" % (float(Time.get_ticks_usec() - t0) / float(pts.size())))
	fs.free()
	st.free()
