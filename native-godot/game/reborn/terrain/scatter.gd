class_name RebornScatter
extends Node3D
## Rocks, boulders, plants and trees scattered over the terrain, one MultiMesh per kind per sector.
##
## Placement is deterministic: a sector's cells are hashed from the sector key and the kind index, so the same rock stays
## in the same place every visit and nothing is stored. Sectors build when the streamer loads them (a few kinds per frame)
## and free when it unloads them. Every kind carries its own fade-out distance so far clutter never reaches the GPU.
## Props come from tools/reborn/props/decimate_props.py (Poly Haven, CC0) and are normalised to a target size on load.

## Biome order matches TerrainStreamer.region_at: ta ga po le ko onu.
const KINDS := [
	# glb, biomes (weight per ta ga po le ko onu), per-1000m2 density, size m (min, max longest side), slope deg (min, max),
	# altitude (min, max), fade-out distance, sink fraction, align to ground normal, tint
	{"glb": "moon_rock_02", "w": [1.0, 0.0, 0.0, 0.0, 0.0, 0.0], "dens": 3.0, "size": [0.8, 3.2], "slope": [0, 60], "alt": [1, 900], "fade": 260.0, "sink": 0.25, "align": 0.4, "tint": Color(0.55, 0.55, 0.58)},
	{"glb": "moon_rock_06", "w": [1.0, 0.0, 0.0, 0.0, 0.3, 0.0], "dens": 2.0, "size": [1.0, 4.5], "slope": [10, 70], "alt": [1, 900], "fade": 300.0, "sink": 0.3, "align": 0.3, "tint": Color(0.5, 0.5, 0.52)},
	{"glb": "dead_trunk", "w": [1.0, 0.0, 0.0, 0.0, 0.0, 0.0], "dens": 0.55, "size": [3.5, 7.0], "slope": [0, 30], "alt": [3, 500], "fade": 280.0, "sink": 0.05, "align": 0.0, "tint": Color(0.18, 0.15, 0.13)},
	{"glb": "rock_moss_01", "w": [0.0, 0.8, 0.0, 0.8, 0.0, 0.0], "dens": 0.5, "size": [2.5, 6.0], "slope": [0, 50], "alt": [1, 400], "fade": 320.0, "sink": 0.3, "align": 0.5, "tint": Color(1, 1, 1)},
	{"glb": "rock_moss_02", "w": [0.0, 0.7, 0.0, 0.9, 0.0, 0.5], "dens": 0.5, "size": [2.0, 5.0], "slope": [0, 50], "alt": [1, 400], "fade": 320.0, "sink": 0.3, "align": 0.5, "tint": Color(1, 1, 1)},
	{"glb": "rock_09", "w": [0.0, 0.5, 0.0, 0.3, 0.3, 1.0], "dens": 2.2, "size": [0.7, 2.6], "slope": [0, 60], "alt": [0.5, 900], "fade": 220.0, "sink": 0.3, "align": 0.4, "tint": Color(1, 1, 1)},
	{"glb": "rock_07", "w": [0.0, 0.5, 0.0, 0.0, 0.8, 1.0], "dens": 1.6, "size": [0.8, 3.0], "slope": [0, 60], "alt": [0.5, 900], "fade": 220.0, "sink": 0.3, "align": 0.4, "tint": Color(1, 1, 1)},
	{"glb": "nama_boulder_03", "w": [0.0, 0.0, 1.0, 0.0, 0.0, 0.0], "dens": 1.6, "size": [1.5, 6.0], "slope": [0, 55], "alt": [1, 700], "fade": 330.0, "sink": 0.25, "align": 0.3, "tint": Color(1.0, 0.82, 0.68)},
	{"glb": "nama_boulders_01", "w": [0.0, 0.0, 1.0, 0.0, 0.0, 0.0], "dens": 1.2, "size": [2.0, 8.0], "slope": [0, 55], "alt": [1, 700], "fade": 330.0, "sink": 0.2, "align": 0.3, "tint": Color(1.0, 0.8, 0.64)},
	{"glb": "nama_cliff_01", "w": [0.0, 0.0, 1.0, 0.0, 0.0, 0.3], "dens": 0.12, "size": [10.0, 22.0], "slope": [20, 85], "alt": [3, 900], "fade": 520.0, "sink": 0.4, "align": 0.9, "tint": Color(1.0, 0.78, 0.6)},
	{"glb": "rock_face_01", "w": [0.4, 0.5, 0.0, 0.0, 1.0, 0.7], "dens": 0.16, "size": [7.0, 16.0], "slope": [30, 85], "alt": [2, 1000], "fade": 520.0, "sink": 0.4, "align": 0.9, "tint": Color(1, 1, 1)},
	{"glb": "rock_face_02", "w": [0.4, 0.5, 0.0, 0.2, 1.0, 0.7], "dens": 0.16, "size": [6.0, 14.0], "slope": [30, 85], "alt": [2, 1000], "fade": 520.0, "sink": 0.4, "align": 0.9, "tint": Color(1, 1, 1)},
	{"glb": "boulder_01", "w": [0.0, 0.4, 0.0, 0.3, 1.0, 0.4], "dens": 0.7, "size": [1.4, 4.5], "slope": [0, 55], "alt": [1, 1000], "fade": 300.0, "sink": 0.3, "align": 0.3, "tint": Color(1, 1, 1)},
	{"glb": "fern_02", "w": [0.0, 0.5, 0.0, 1.0, 0.0, 0.3], "dens": 9.0, "size": [0.9, 2.0], "slope": [0, 40], "alt": [1, 400], "fade": 90.0, "sink": 0.0, "align": 0.7, "tint": Color(0.75, 0.95, 0.7)},
	{"glb": "anthurium", "w": [0.0, 0.3, 0.0, 1.0, 0.0, 0.0], "dens": 5.0, "size": [1.2, 2.4], "slope": [0, 35], "alt": [1, 400], "fade": 90.0, "sink": 0.0, "align": 0.6, "tint": Color(0.7, 0.95, 0.7)},
	{"glb": "shrub_03", "w": [0.0, 0.7, 0.1, 0.4, 0.0, 0.3], "dens": 3.5, "size": [1.0, 2.2], "slope": [0, 35], "alt": [1, 400], "fade": 110.0, "sink": 0.0, "align": 0.5, "tint": Color(0.85, 1.0, 0.8)},
	{"glb": "root_cluster", "w": [0.0, 0.0, 0.0, 1.0, 0.0, 0.0], "dens": 0.35, "size": [3.5, 7.0], "slope": [0, 30], "alt": [1, 400], "fade": 240.0, "sink": 0.1, "align": 0.0, "tint": Color(0.8, 0.75, 0.7)},
	{"glb": "pachira", "w": [0.0, 0.6, 0.0, 0.8, 0.0, 0.0], "dens": 0.5, "size": [7.0, 15.0], "slope": [0, 28], "alt": [1, 350], "fade": 520.0, "sink": 0.0, "align": 0.0, "tint": Color(0.85, 1.0, 0.85)},
	{"glb": "pine_small", "w": [0.0, 0.0, 0.0, 0.0, 1.0, 0.0], "dens": 1.3, "size": [5.0, 11.0], "slope": [0, 40], "alt": [30, 480], "fade": 480.0, "sink": 0.0, "align": 0.0, "tint": Color(0.7, 0.85, 0.72)},
	{"glb": "quiver_tree", "w": [0.0, 0.0, 0.6, 0.0, 0.0, 0.0], "dens": 0.18, "size": [3.0, 6.5], "slope": [0, 30], "alt": [3, 500], "fade": 300.0, "sink": 0.0, "align": 0.0, "tint": Color(1.0, 0.95, 0.85)},
	# authored geology and giant trees (tools/reborn/props/author_geology.py), drawn with reborn_prop.gdshader
	{"glb": "basalt_a", "w": [1.0, 0.1, 0.0, 0.0, 0.0, 0.0], "dens": 0.28, "size": [3.5, 7.0], "slope": [0, 55], "alt": [0.5, 400], "fade": 380.0, "sink": 0.12, "align": 0.2, "tint": Color(1, 1, 1), "mat": {"layer": 0, "tile": 3.0, "tint": Color(0.55, 0.55, 0.6), "mix": 0.5}},
	{"glb": "basalt_b", "w": [1.0, 0.1, 0.0, 0.0, 0.0, 0.0], "dens": 0.14, "size": [8.0, 14.0], "slope": [0, 60], "alt": [0.5, 400], "fade": 520.0, "sink": 0.12, "align": 0.3, "tint": Color(1, 1, 1), "mat": {"layer": 0, "tile": 3.5, "tint": Color(0.55, 0.55, 0.6), "mix": 0.5}},
	{"glb": "basalt_c", "w": [1.0, 0.0, 0.0, 0.0, 0.0, 0.0], "dens": 0.05, "size": [14.0, 24.0], "slope": [0, 60], "alt": [0.5, 300], "fade": 800.0, "sink": 0.1, "align": 0.3, "tint": Color(1, 1, 1), "mat": {"layer": 0, "tile": 4.0, "tint": Color(0.55, 0.55, 0.6), "mix": 0.5}},
	{"glb": "sea_stack", "w": [0.2, 0.7, 0.0, 0.0, 0.0, 0.8], "dens": 0.10, "size": [10.0, 22.0], "slope": [0, 40], "alt": [-3, 6], "fade": 700.0, "sink": 0.12, "align": 0.0, "tint": Color(1, 1, 1), "mat": {"layer": 1, "tile": 5.0, "tint": Color(0.8, 0.78, 0.7), "mix": 0.55}, "shore": true},
	{"glb": "sandstone_arch", "w": [0.0, 0.0, 1.0, 0.0, 0.0, 0.0], "dens": 0.022, "size": [16.0, 30.0], "slope": [0, 35], "alt": [2, 400], "fade": 900.0, "sink": 0.06, "align": 0.0, "tint": Color(1, 1, 1), "mat": {"layer": 2, "tile": 4.5, "tint": Color(1.0, 0.8, 0.62), "mix": 0.6}},
	{"glb": "hoodoo", "w": [0.0, 0.0, 1.0, 0.0, 0.0, 0.0], "dens": 0.32, "size": [7.0, 14.0], "slope": [0, 35], "alt": [2, 400], "fade": 520.0, "sink": 0.08, "align": 0.0, "tint": Color(1, 1, 1), "mat": {"layer": 2, "tile": 3.5, "tint": Color(1.0, 0.78, 0.6), "mix": 0.6}},
	{"glb": "mesa_block", "w": [0.0, 0.0, 1.0, 0.0, 0.0, 0.0], "dens": 0.03, "size": [30.0, 70.0], "slope": [0, 40], "alt": [2, 400], "fade": 1100.0, "sink": 0.1, "align": 0.0, "tint": Color(1, 1, 1), "mat": {"layer": 2, "tile": 6.0, "tint": Color(1.0, 0.76, 0.58), "mix": 0.6}},
	{"glb": "buttress_tree_a", "w": [0.0, 0.2, 0.0, 1.0, 0.0, 0.0], "dens": 0.16, "size": [30.0, 44.0], "slope": [0, 26], "alt": [1, 300], "fade": 900.0, "sink": 0.0, "align": 0.0, "tint": Color(1, 1, 1), "mat": {"layer": 1, "tile": 3.0, "tint": Color(0.42, 0.32, 0.24), "mix": 0.9, "sway": 0.5, "crown_frac": 0.7, "leaf": Color(0.14, 0.32, 0.08)}},
	{"glb": "buttress_tree_b", "w": [0.0, 0.1, 0.0, 1.0, 0.0, 0.0], "dens": 0.07, "size": [38.0, 58.0], "slope": [0, 26], "alt": [1, 300], "fade": 1100.0, "sink": 0.0, "align": 0.0, "tint": Color(1, 1, 1), "mat": {"layer": 1, "tile": 3.0, "tint": Color(0.42, 0.32, 0.24), "mix": 0.9, "sway": 0.5, "crown_frac": 0.7, "leaf": Color(0.14, 0.32, 0.08)}},
	{"glb": "buttress_tree_c", "w": [0.0, 0.5, 0.0, 1.0, 0.0, 0.2], "dens": 0.22, "size": [20.0, 30.0], "slope": [0, 30], "alt": [1, 300], "fade": 800.0, "sink": 0.0, "align": 0.0, "tint": Color(1, 1, 1), "mat": {"layer": 1, "tile": 3.0, "tint": Color(0.42, 0.32, 0.24), "mix": 0.9, "sway": 0.5, "crown_frac": 0.7, "leaf": Color(0.14, 0.32, 0.08)}},
]

const PROP_SHADER := preload("res://reborn/shaders/reborn_prop.gdshader")

var _scan_albedo: TextureLayered = load("res://reborn/textures/terrain_albedo.jpg")
var _scan_normal: TextureLayered = load("res://reborn/textures/terrain_normal.jpg")
var streamer: TerrainStreamer
## Returns the liquid at a world point: x = kind (3 dry, 2 lava, 1 water). Optional; unset means all land.
var liquid_fn: Callable
var enabled := true
var quality := 1.0                      ## 0..1 scales every density (the adaptive-quality hook)
var seed_base := 20261217

var _meshes: Array = []                 ## per kind: {mesh, longest, base_y, height} or null
var _live: Dictionary = {}              ## "x,z,k" -> MultiMeshInstance3D (null while a built sector held nothing)
var _queue: Array = []                  ## [key, kind] jobs, nearest first
var _instances := 0
var _clock := 0.0


func _ready() -> void:
	for k in KINDS:
		var m: Variant = _load_kind(k["glb"])
		if m != null and k.has("mat"):
			var spec: Dictionary = (k["mat"] as Dictionary).duplicate()
			if spec.has("crown_frac"):
				spec["crown"] = float(m["height"]) * float(spec["crown_frac"])
			m["mat"] = _prop_material(spec)
		_meshes.append(m)


## Number of instances currently resident (all kinds).
func instance_count() -> int:
	return _instances


## Sector builds still queued (a render harness waits for zero before it captures).
func pending() -> int:
	return _queue.size()


## Build everything wanted around the focus at once (tests and cutscene loads; the game spreads the work over frames).
func flush() -> void:
	_refresh()
	while not _queue.is_empty():
		_step()


func attach(s: TerrainStreamer) -> void:
	streamer = s


func _load_kind(glb: String) -> Variant:
	var ps := load("res://reborn/props/%s.glb" % glb) as PackedScene
	if ps == null:
		push_warning("scatter: missing prop " + glb)
		return null
	var root := ps.instantiate()
	var mi := _first_mesh(root)
	if mi == null:
		root.free()
		return null
	var mesh: Mesh = mi.mesh
	var bb := mesh.get_aabb()
	var longest := maxf(bb.size.x, maxf(bb.size.y, bb.size.z))
	var res := {"mesh": mesh, "longest": maxf(longest, 0.001), "base_y": bb.position.y, "height": bb.size.y, "mat": null}
	root.free()
	return res


func _prop_material(spec: Dictionary) -> ShaderMaterial:
	var m := ShaderMaterial.new()
	m.shader = PROP_SHADER
	m.set_shader_parameter("tex_albedo", _scan_albedo)
	m.set_shader_parameter("tex_normal", _scan_normal)
	m.set_shader_parameter("rock_layer", float(spec["layer"]))
	m.set_shader_parameter("tile_m", float(spec["tile"]))
	m.set_shader_parameter("tint", spec["tint"])
	m.set_shader_parameter("tint_mix", float(spec["mix"]))
	m.set_shader_parameter("sway", float(spec.get("sway", 0.0)))
	m.set_shader_parameter("leaf_tint", spec.get("leaf", Color(0.16, 0.34, 0.09)))
	m.set_shader_parameter("crown_y", float(spec.get("crown", -1.0)))
	return m


func _first_mesh(n: Node) -> MeshInstance3D:
	if n is MeshInstance3D and (n as MeshInstance3D).mesh != null:
		return n as MeshInstance3D
	for c in n.get_children():
		var r := _first_mesh(c)
		if r:
			return r
	return null


func _id(key: Vector2i, ki: int) -> String:
	return "%d,%d,%d" % [key.x, key.y, ki]


## Which (sector, kind) pairs should exist for the current focus: a kind only lives within its own fade distance.
func _refresh() -> void:
	if streamer == null or not enabled:
		return
	var sm := streamer.sector_m
	var f := streamer.focus
	var want: Dictionary = {}
	var jobs: Array = []
	for ki in KINDS.size():
		var reach: float = float(KINDS[ki]["fade"]) + sm * 0.75
		var r_sec := int(ceil(reach / sm))
		var c := streamer._key_at(f.x, f.z)
		for dz in range(-r_sec, r_sec + 1):
			for dx in range(-r_sec, r_sec + 1):
				var key := Vector2i(c.x + dx, c.y + dz)
				if key.x < 0 or key.y < 0 or key.x >= streamer.grid.x or key.y >= streamer.grid.y:
					continue
				if not streamer._resident.has(key):
					continue
				var ctr := streamer._center(key)
				var d := Vector2(ctr.x - f.x, ctr.z - f.z).length()
				if d > reach:
					continue
				var id := _id(key, ki)
				want[id] = true
				if not _live.has(id):
					jobs.append([d, key, ki])
	# free what fell out of range (with a margin so a kind does not flicker at its edge)
	for id in _live.keys():
		if want.has(id):
			continue
		var p: PackedStringArray = (id as String).split(",")
		var key2 := Vector2i(int(p[0]), int(p[1]))
		var ki2 := int(p[2])
		var ctr2 := streamer._center(key2)
		var d2 := Vector2(ctr2.x - f.x, ctr2.z - f.z).length()
		var reach2: float = float(KINDS[ki2]["fade"]) + sm * 0.75 + 90.0
		if d2 > reach2 or not streamer._resident.has(key2):
			_free_id(id)
	jobs.sort_custom(func(a, b): return a[0] < b[0])
	_queue.clear()
	for j in jobs:
		_queue.append([j[1], j[2]])


func _free_id(id: String) -> void:
	var m: Variant = _live.get(id)
	if m != null and is_instance_valid(m):
		_instances -= (m as MultiMeshInstance3D).multimesh.instance_count
		(m as MultiMeshInstance3D).queue_free()
	_live.erase(id)


func _process(delta: float) -> void:
	_clock += delta
	if _clock > 0.6:
		_clock = 0.0
		_refresh()
	_step()


func _step() -> void:
	if _queue.is_empty() or streamer == null:
		return
	var job: Array = _queue.pop_front()
	var key: Vector2i = job[0]
	var ki: int = job[1]
	var id := _id(key, ki)
	if _live.has(id) or not streamer._resident.has(key):
		return
	_live[id] = _build(key, ki)


func _build(key: Vector2i, ki: int) -> MultiMeshInstance3D:
	var kd: Dictionary = KINDS[ki]
	var m: Variant = _meshes[ki]
	if m == null:
		return null
	var sm := streamer.sector_m
	var x0 := streamer.origin.x + key.x * sm
	var z0 := streamer.origin.y + key.y * sm
	var rng := RandomNumberGenerator.new()
	rng.seed = hash(Vector3i(key.x, key.y, ki)) ^ seed_base
	var want := float(kd["dens"]) * (sm * sm / 1000.0) * quality
	var tries := int(want * 3.0) + 4
	var xf: Array[Transform3D] = []
	var cols: Array[Color] = []
	var wts: Array = kd["w"]
	var slo: Array = kd["slope"]
	var alt: Array = kd["alt"]
	var sz: Array = kd["size"]
	for i in tries:
		if xf.size() >= int(want) + (1 if rng.randf() < fmod(want, 1.0) else 0):
			break
		var x := x0 + rng.randf() * sm
		var z := z0 + rng.randf() * sm
		var h := streamer.height_at(x, z)
		if is_nan(h) or h < float(alt[0]) or h > float(alt[1]):
			continue
		if liquid_fn.is_valid():
			var lq: Vector2 = liquid_fn.call(Vector3(x, h, z))
			if int(lq.x) != 3 and h < lq.y + 0.6:
				continue
		var n := streamer.normal_at(x, z)
		var slope := rad_to_deg(acos(clampf(n.y, -1.0, 1.0)))
		if slope < float(slo[0]) or slope > float(slo[1]):
			continue
		var reg := streamer.region_at(x, z)
		var p := 0.0
		for r in 6:
			p += reg[r] * float(wts[r])
		if rng.randf() > p:
			continue
		var size := lerpf(float(sz[0]), float(sz[1]), pow(rng.randf(), 1.6))
		var s := size / float(m["longest"])
		var yaw := rng.randf() * TAU
		var up := Vector3.UP.lerp(n, float(kd["align"])).normalized()
		var basis := Basis(Quaternion(Vector3.UP, up)) * Basis(Vector3.UP, yaw)
		var squash := rng.randf_range(0.85, 1.2)
		basis = basis.scaled(Vector3(s * rng.randf_range(0.9, 1.1), s * squash, s * rng.randf_range(0.9, 1.1)))
		var sink := float(kd["sink"]) * float(m["height"]) * s
		xf.append(Transform3D(basis, Vector3(x, h - sink, z)))
		var tint: Color = kd["tint"]
		var v := rng.randf_range(0.85, 1.12)
		cols.append(Color(tint.r * v, tint.g * v, tint.b * v, 1.0))
	if xf.is_empty():
		return null
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.use_colors = true
	mm.mesh = m["mesh"]
	mm.instance_count = xf.size()
	for i in xf.size():
		mm.set_instance_transform(i, xf[i])
		mm.set_instance_color(i, cols[i])
	var mmi := MultiMeshInstance3D.new()
	mmi.multimesh = mm
	if m["mat"] != null:
		mmi.material_override = m["mat"]
	mmi.visibility_range_end = float(kd["fade"])
	mmi.visibility_range_end_margin = 20.0
	mmi.visibility_range_fade_mode = GeometryInstance3D.VISIBILITY_RANGE_FADE_DISABLED
	mmi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	mmi.custom_aabb = AABB(Vector3(x0, -50.0, z0), Vector3(sm, 1400.0, sm))
	add_child(mmi)
	_instances += xf.size()
	return mmi
