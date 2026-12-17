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
	{"glb": "fern_02", "w": [0.0, 0.5, 0.0, 1.0, 0.0, 0.3], "dens": 9.0, "size": [0.9, 2.0], "slope": [0, 40], "alt": [1, 400], "fade": 90.0, "sink": 0.0, "align": 0.7, "tint": Color(0.75, 0.95, 0.7)},
	{"glb": "anthurium", "w": [0.0, 0.3, 0.0, 1.0, 0.0, 0.0], "dens": 5.0, "size": [1.2, 2.4], "slope": [0, 35], "alt": [1, 400], "fade": 90.0, "sink": 0.0, "align": 0.6, "tint": Color(0.7, 0.95, 0.7)},
	{"glb": "shrub_03", "w": [0.0, 0.7, 0.1, 0.4, 0.0, 0.3], "dens": 3.5, "size": [1.0, 2.2], "slope": [0, 35], "alt": [1, 400], "fade": 110.0, "sink": 0.0, "align": 0.5, "tint": Color(0.85, 1.0, 0.8)},
	{"glb": "root_cluster", "w": [0.0, 0.0, 0.0, 1.0, 0.0, 0.0], "dens": 0.35, "size": [3.5, 7.0], "slope": [0, 30], "alt": [1, 400], "fade": 240.0, "sink": 0.1, "align": 0.0, "tint": Color(0.8, 0.75, 0.7)},
	{"glb": "pachira", "w": [0.0, 0.6, 0.0, 0.8, 0.0, 0.0], "dens": 0.5, "size": [7.0, 15.0], "slope": [0, 28], "alt": [1, 350], "fade": 520.0, "sink": 0.0, "align": 0.0, "tint": Color(0.85, 1.0, 0.85), "imp": {"shape": 0, "start": 0.45, "wf": 0.7, "end": 1500.0, "col": Color(0.12, 0.28, 0.08)}},
	{"glb": "pine_small", "w": [0.0, 0.0, 0.0, 0.0, 1.0, 0.0], "dens": 1.3, "size": [5.0, 11.0], "slope": [0, 40], "alt": [30, 480], "fade": 480.0, "sink": 0.0, "align": 0.0, "tint": Color(0.7, 0.85, 0.72), "imp": {"shape": 1, "wf": 0.45, "end": 1700.0, "col": Color(0.07, 0.20, 0.10)}},
	{"glb": "quiver_tree", "w": [0.0, 0.0, 0.6, 0.0, 0.0, 0.0], "dens": 0.18, "size": [3.0, 6.5], "slope": [0, 30], "alt": [3, 500], "fade": 300.0, "sink": 0.0, "align": 0.0, "tint": Color(1.0, 0.95, 0.85), "imp": {"shape": 0, "start": 0.5, "wf": 0.7, "end": 1300.0, "col": Color(0.25, 0.32, 0.12)}},
	# authored geology and giant trees (tools/reborn/props/author_geology.py), drawn with reborn_prop.gdshader
	{"glb": "basalt_a", "w": [1.0, 0.1, 0.0, 0.0, 0.0, 0.0], "dens": 0.28, "size": [3.5, 7.0], "slope": [0, 55], "alt": [0.5, 400], "fade": 380.0, "sink": 0.12, "align": 0.2, "tint": Color(1, 1, 1), "mat": {"layer": 0, "tile": 3.0, "tint": Color(0.55, 0.55, 0.6), "mix": 0.5}},
	{"glb": "basalt_b", "w": [1.0, 0.1, 0.0, 0.0, 0.0, 0.0], "dens": 0.14, "size": [8.0, 14.0], "slope": [0, 60], "alt": [0.5, 400], "fade": 520.0, "sink": 0.12, "align": 0.3, "tint": Color(1, 1, 1), "mat": {"layer": 0, "tile": 3.5, "tint": Color(0.55, 0.55, 0.6), "mix": 0.5}},
	{"glb": "basalt_c", "w": [1.0, 0.0, 0.0, 0.0, 0.0, 0.0], "dens": 0.05, "size": [14.0, 24.0], "slope": [0, 60], "alt": [0.5, 300], "fade": 800.0, "sink": 0.1, "align": 0.3, "tint": Color(1, 1, 1), "mat": {"layer": 0, "tile": 4.0, "tint": Color(0.55, 0.55, 0.6), "mix": 0.5}},
	{"glb": "sea_stack", "w": [0.2, 0.7, 0.0, 0.0, 0.0, 0.8], "dens": 0.10, "size": [10.0, 22.0], "slope": [0, 40], "alt": [-3, 6], "fade": 700.0, "sink": 0.12, "align": 0.0, "tint": Color(1, 1, 1), "mat": {"layer": 1, "tile": 5.0, "tint": Color(0.8, 0.78, 0.7), "mix": 0.55}, "shore": true},
	{"glb": "sandstone_arch", "w": [0.0, 0.0, 1.0, 0.0, 0.0, 0.0], "dens": 0.022, "size": [16.0, 30.0], "slope": [0, 35], "alt": [2, 400], "fade": 900.0, "sink": 0.06, "align": 0.0, "tint": Color(1, 1, 1), "mat": {"layer": 2, "tile": 4.5, "tint": Color(0.88, 0.52, 0.32), "mix": 0.85}},
	{"glb": "hoodoo", "w": [0.0, 0.0, 1.0, 0.0, 0.0, 0.0], "dens": 0.32, "size": [7.0, 14.0], "slope": [0, 35], "alt": [2, 400], "fade": 520.0, "sink": 0.08, "align": 0.0, "tint": Color(1, 1, 1), "mat": {"layer": 2, "tile": 3.5, "tint": Color(0.88, 0.52, 0.32), "mix": 0.85}},
	{"glb": "mesa_block", "w": [0.0, 0.0, 1.0, 0.0, 0.0, 0.0], "dens": 0.03, "size": [30.0, 70.0], "slope": [0, 40], "alt": [2, 400], "fade": 1100.0, "sink": 0.1, "align": 0.0, "tint": Color(1, 1, 1), "mat": {"layer": 2, "tile": 6.0, "tint": Color(0.88, 0.52, 0.32), "mix": 0.85}},
	{"glb": "buttress_tree_a", "w": [0.0, 0.2, 0.0, 1.0, 0.0, 0.0], "dens": 0.16, "size": [30.0, 44.0], "slope": [0, 26], "alt": [1, 300], "fade": 900.0, "sink": 0.0, "align": 0.0, "tint": Color(1, 1, 1), "mat": {"layer": 1, "tile": 3.0, "tint": Color(0.42, 0.32, 0.24), "mix": 0.9, "sway": 0.5, "crown_frac": 0.7, "leaf": Color(0.14, 0.32, 0.08)}, "imp": {"shape": 0, "start": 0.55, "wf": 0.8, "end": 1750.0, "col": Color(0.10, 0.25, 0.07)}},
	{"glb": "buttress_tree_b", "w": [0.0, 0.1, 0.0, 1.0, 0.0, 0.0], "dens": 0.07, "size": [38.0, 58.0], "slope": [0, 26], "alt": [1, 300], "fade": 1100.0, "sink": 0.0, "align": 0.0, "tint": Color(1, 1, 1), "mat": {"layer": 1, "tile": 3.0, "tint": Color(0.42, 0.32, 0.24), "mix": 0.9, "sway": 0.5, "crown_frac": 0.7, "leaf": Color(0.14, 0.32, 0.08)}, "imp": {"shape": 0, "start": 0.55, "wf": 0.8, "end": 1750.0, "col": Color(0.10, 0.25, 0.07)}},
	{"glb": "buttress_tree_c", "w": [0.0, 0.5, 0.0, 1.0, 0.0, 0.2], "dens": 0.22, "size": [20.0, 30.0], "slope": [0, 30], "alt": [1, 300], "fade": 800.0, "sink": 0.0, "align": 0.0, "tint": Color(1, 1, 1), "mat": {"layer": 1, "tile": 3.0, "tint": Color(0.42, 0.32, 0.24), "mix": 0.9, "sway": 0.5, "crown_frac": 0.7, "leaf": Color(0.14, 0.32, 0.08)}, "imp": {"shape": 0, "start": 0.5, "wf": 0.75, "end": 1700.0, "col": Color(0.11, 0.27, 0.08)}},
	# --- cliff kit (vinish.dev, CC BY 4.0, decimated in Blender): lies on steep slopes with its front along the surface normal
	{"glb": "cliff_granite_wall", "w": [0.0, 0.5, 0.0, 0.5, 1.0, 0.9], "dens": 0.10, "size": [16.0, 34.0], "slope": [46, 88], "alt": [2, 1100], "fade": 800.0, "sink": 0.12, "back": 0.5, "face": true, "align": 0.0, "tint": Color(1, 1, 1), "mat": {"layer": 1, "tile": 6.0, "tint": Color(0.7, 0.68, 0.64), "mix": 0.3}},
	{"glb": "cliff_granite_ledge", "w": [0.0, 0.5, 0.0, 0.4, 1.0, 0.9], "dens": 0.07, "size": [16.0, 32.0], "slope": [46, 88], "alt": [2, 1100], "fade": 800.0, "sink": 0.12, "back": 0.5, "face": true, "align": 0.0, "tint": Color(1, 1, 1), "mat": {"layer": 1, "tile": 6.0, "tint": Color(0.7, 0.68, 0.64), "mix": 0.3}},
	{"glb": "cliff_granite_overhang", "w": [0.0, 0.3, 0.0, 0.2, 1.0, 0.8], "dens": 0.05, "size": [16.0, 30.0], "slope": [45, 88], "alt": [2, 1100], "fade": 800.0, "sink": 0.1, "back": 0.5, "face": true, "align": 0.0, "tint": Color(1, 1, 1), "mat": {"layer": 3, "tile": 6.0, "tint": Color(0.7, 0.68, 0.64), "mix": 0.3}},
	{"glb": "cliff_granite_tall", "w": [0.0, 0.2, 0.0, 0.2, 1.0, 0.7], "dens": 0.04, "size": [24.0, 44.0], "slope": [45, 88], "alt": [2, 1100], "fade": 900.0, "sink": 0.1, "back": 0.5, "face": true, "align": 0.0, "tint": Color(1, 1, 1), "mat": {"layer": 3, "tile": 7.0, "tint": Color(0.7, 0.68, 0.64), "mix": 0.3}},
	{"glb": "cliff_basalt_wall", "w": [1.0, 0.25, 0.0, 0.0, 0.0, 0.0], "dens": 0.16, "size": [14.0, 30.0], "slope": [38, 88], "alt": [1, 800], "fade": 800.0, "sink": 0.12, "back": 0.5, "face": true, "align": 0.0, "tint": Color(1, 1, 1), "mat": {"layer": 0, "tile": 4.0, "tint": Color(0.5, 0.5, 0.54), "mix": 0.55}},
	{"glb": "cliff_sandstone_wall", "w": [0.0, 0.0, 1.0, 0.0, 0.0, 0.3], "dens": 0.20, "size": [16.0, 36.0], "slope": [46, 88], "alt": [2, 700], "fade": 900.0, "sink": 0.12, "back": 0.5, "face": true, "align": 0.0, "tint": Color(1, 1, 1), "mat": {"layer": 2, "tile": 6.0, "tint": Color(0.86, 0.48, 0.28), "mix": 0.85}},
	{"glb": "cliff_sea", "w": [0.3, 0.9, 0.0, 0.0, 0.0, 0.9], "dens": 0.12, "size": [14.0, 28.0], "slope": [34, 88], "alt": [0.5, 60], "fade": 700.0, "sink": 0.12, "back": 0.5, "face": true, "align": 0.0, "tint": Color(1, 1, 1), "mat": {"layer": 1, "tile": 5.0, "tint": Color(0.78, 0.76, 0.7), "mix": 0.4}},
]

const PROP_SHADER := preload("res://reborn/shaders/reborn_prop.gdshader")
const IMPOSTOR_SHADER := preload("res://reborn/shaders/reborn_impostor.gdshader")

var _scan_albedo: TextureLayered = load("res://reborn/textures/terrain_albedo.jpg")
var _scan_normal: TextureLayered = load("res://reborn/textures/terrain_normal.jpg")
var streamer: TerrainStreamer
## Water query, Callable(Vector3) -> Vector2 (kind, level), as RebornWater.liquid.
var liquid_fn: Callable
var enabled := true
var quality := 1.0                      ## 0..1 scales every density (the adaptive-quality hook)
var seed_base := 20261217

var _meshes: Array = []                 ## per kind: {tiers, longest, base_y, height, depth, imp} or null
var _live: Dictionary = {}              ## "x,z,k" -> Node3D holding that (sector, kind)'s chunks (null while it held nothing)
var _queue: Array = []                  ## [key, kind] jobs, nearest first
var _instances := 0
var _chunks := 0
var _clock := 0.0
var _imp_quad: ArrayMesh
var _setpieces: Dictionary = {}         ## glb -> Array of hand-composed pieces ({x, z, yaw_deg, size}), see tools/reborn/setpieces.py


func _ready() -> void:
	_load_setpieces()
	_imp_quad = _make_quad()
	for kd: Dictionary in KINDS:
		_meshes.append(_load_kind(kd))


## Number of live instances (one per placed prop, however many LOD tiers draw it).
func instance_count() -> int:
	return _instances


## Number of live chunk nodes (each holds one MultiMesh per LOD tier).
func chunk_count() -> int:
	return _chunks


## Jobs still waiting to build.
func pending() -> int:
	return _queue.size()


## Build everything in range now. For tests and teleports.
func flush() -> void:
	_refresh()
	while not _queue.is_empty():
		_step()


## Start following a terrain streamer.
func attach(s: TerrainStreamer) -> void:
	streamer = s


## Hand-composed natural set-pieces (rock enclosures around reserved village sites); each is dropped when its sector streams in.
func _load_setpieces() -> void:
	var path := "res://reborn/data/setpieces.json"
	if not FileAccess.file_exists(path):
		return
	var parsed: Variant = JSON.parse_string(FileAccess.get_file_as_string(path))
	if parsed is Array:
		for p: Dictionary in parsed:
			var glb := String(p["glb"])
			if not _setpieces.has(glb):
				_setpieces[glb] = []
			(_setpieces[glb] as Array).append(p)


func _make_quad() -> ArrayMesh:
	var arrays: Array = []
	arrays.resize(Mesh.ARRAY_MAX)
	arrays[Mesh.ARRAY_VERTEX] = PackedVector3Array([Vector3(-0.5, 0, 0), Vector3(0.5, 0, 0), Vector3(0.5, 1, 0), Vector3(-0.5, 1, 0)])
	arrays[Mesh.ARRAY_NORMAL] = PackedVector3Array([Vector3.BACK, Vector3.BACK, Vector3.BACK, Vector3.BACK])
	arrays[Mesh.ARRAY_INDEX] = PackedInt32Array([0, 1, 2, 0, 2, 3])
	var m := ArrayMesh.new()
	m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrays)
	m.custom_aabb = AABB(Vector3(-100, 0, -100), Vector3(200, 200, 200))
	return m


func _load_mesh(glb: String) -> Mesh:
	var ps := load("res://reborn/props/%s.glb" % glb) as PackedScene
	if ps == null:
		return null
	var root := ps.instantiate()
	var mi := _first_mesh(root)
	var mesh: Mesh = mi.mesh if mi != null else null
	root.free()
	return mesh


func _load_kind(kd: Dictionary) -> Variant:
	var glb: String = kd["glb"]
	var m0 := _load_mesh(glb)
	if m0 == null:
		push_warning("scatter: missing prop " + glb)
		return null
	var bb := m0.get_aabb()
	var longest := maxf(bb.size.x, maxf(bb.size.y, bb.size.z))
	var mat: Material = null
	if kd.has("mat"):
		var spec: Dictionary = (kd["mat"] as Dictionary).duplicate()
		if spec.has("crown_frac"):
			spec["crown"] = bb.size.y * float(spec["crown_frac"])
		mat = _prop_material(spec)
	elif m0.get_surface_count() > 0:
		mat = m0.surface_get_material(0)
	var fade: float = kd["fade"]
	var meshes: Array = [m0]
	for lvl in [1, 2]:
		var ml := _load_mesh("%s__%d" % [glb, lvl])
		if ml != null:
			meshes.append(ml)
	# distance each tier stops: LOD0 20 %, LOD1 50 %, the last one at the fade distance
	var cuts: Array = [0.2, 0.5]
	var tiers: Array = []
	for i in meshes.size():
		var e := fade if i == meshes.size() - 1 else fade * float(cuts[i])
		tiers.append({"mesh": meshes[i], "mat": mat, "begin": 0.0 if i == 0 else float(tiers[i - 1]["end"]), "end": e})
	var imp: Variant = null
	if kd.has("imp"):
		var ik: Dictionary = kd["imp"]
		var im := ShaderMaterial.new()
		im.shader = IMPOSTOR_SHADER
		im.set_shader_parameter("shape", int(ik["shape"]))
		im.set_shader_parameter("crown_start", float(ik.get("start", 0.45)))
		im.set_shader_parameter("crown_col", ik["col"])
		im.set_shader_parameter("trunk_col", ik.get("trunk", Color(0.24, 0.17, 0.12)))
		imp = {"mat": im, "begin": fade, "end": float(ik["end"]), "wf": float(ik["wf"])}
	return {"tiers": tiers, "longest": maxf(longest, 0.001), "base_y": bb.position.y, "height": bb.size.y, "depth": bb.size.z, "imp": imp}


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


## Furthest distance a kind can be seen: its last mesh tier, or its impostor.
func _reach_of(ki: int) -> float:
	var kd: Dictionary = KINDS[ki]
	return float((kd["imp"] as Dictionary)["end"]) if kd.has("imp") else float(kd["fade"])


## Chunk edge for a kind: small for near clutter so a cut-off distance is accurate, larger for far landmarks.
func _chunk_of(ki: int) -> float:
	var fade: float = KINDS[ki]["fade"]
	if fade <= 300.0:
		return 64.0
	if fade <= 700.0:
		return 128.0
	return 256.0


## Which (sector, kind) pairs should exist for the current focus: a kind only lives within its own reach.
func _refresh() -> void:
	if streamer == null or not enabled:
		return
	var sm := streamer.sector_m
	var f := streamer.focus
	var want: Dictionary = {}
	var jobs: Array = []
	var c := streamer._key_at(f.x, f.z)
	for ki in KINDS.size():
		if _meshes[ki] == null:
			continue
		var reach: float = _reach_of(ki) + sm * 0.75
		var r_sec := int(ceil(reach / sm))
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
	# free what fell out of range, with a margin so a kind does not flicker at its edge
	for id in _live.keys():
		if want.has(id):
			continue
		var p: PackedStringArray = (id as String).split(",")
		var key2 := Vector2i(int(p[0]), int(p[1]))
		var ki2 := int(p[2])
		var ctr2 := streamer._center(key2)
		var d2 := Vector2(ctr2.x - f.x, ctr2.z - f.z).length()
		if d2 > _reach_of(ki2) + sm * 0.75 + 120.0 or not streamer._resident.has(key2):
			_free_id(id)
	jobs.sort_custom(func(a: Array, b: Array) -> bool: return a[0] < b[0])
	_queue.clear()
	for j: Array in jobs:
		_queue.append([j[1], j[2]])


func _free_id(id: String) -> void:
	var node: Variant = _live.get(id)
	if node != null and is_instance_valid(node):
		var n3 := node as Node3D
		_instances -= int(n3.get_meta("count", 0))
		_chunks -= n3.get_child_count()
		n3.queue_free()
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


## Local transform of one instance: upright with yaw, or (face kinds) lying on the slope with its front along the surface normal.
func _place(kd: Dictionary, m: Dictionary, n: Vector3, pos: Vector3, rng: RandomNumberGenerator, s: float) -> Transform3D:
	var squash := rng.randf_range(0.85, 1.2)
	var jx := rng.randf_range(0.9, 1.1)
	var jz := rng.randf_range(0.9, 1.1)
	if kd.get("face", false):
		var zax := n
		var yax := (Vector3.UP - n * n.dot(Vector3.UP))
		if yax.length() < 0.05:
			yax = Vector3.FORWARD
		yax = yax.normalized()
		var xax := yax.cross(zax).normalized()
		var b := Basis(xax, yax, zax)
		b = b * Basis(Vector3.BACK, rng.randf_range(-0.35, 0.35))
		b = b.scaled_local(Vector3(s * jx, s * squash, s * jz))
		var back := float(kd.get("back", 0.5)) * float(m["depth"]) * s
		var drop := float(kd["sink"]) * float(m["height"]) * s
		return Transform3D(b, pos - n * back - yax * drop)
	var yaw := rng.randf() * TAU
	var up := Vector3.UP.lerp(n, float(kd["align"])).normalized()
	var basis := Basis(Quaternion(Vector3.UP, up)) * Basis(Vector3.UP, yaw)
	basis = basis.scaled(Vector3(s * jx, s * squash, s * jz))
	return Transform3D(basis, pos - Vector3(0, float(kd["sink"]) * float(m["height"]) * s, 0))


func _build(key: Vector2i, ki: int) -> Node3D:
	var kd: Dictionary = KINDS[ki]
	var m: Dictionary = _meshes[ki]
	var sm := streamer.sector_m
	var x0 := streamer.origin.x + key.x * sm
	var z0 := streamer.origin.y + key.y * sm
	var rng := RandomNumberGenerator.new()
	rng.seed = hash(Vector3i(key.x, key.y, ki)) ^ seed_base
	var want := float(kd["dens"]) * (sm * sm / 1000.0) * quality
	var tries := int(want * 3.0) + 4
	var wts: Array = kd["w"]
	var slo: Array = kd["slope"]
	var alt: Array = kd["alt"]
	var sz: Array = kd["size"]
	var chunk := _chunk_of(ki)
	var per := int(round(sm / chunk))
	var groups: Dictionary = {}           ## chunk index -> {xf: Array[Transform3D], col: Array[Color], imp: Array[Transform3D], lo, hi}
	var placed := 0
	for i in tries:
		if placed >= int(want) + (1 if rng.randf() < fmod(want, 1.0) else 0):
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
		var t := _place(kd, m, n, Vector3(x, h, z), rng, s)
		var tint: Color = kd["tint"]
		var v := rng.randf_range(0.85, 1.12)
		var ci := clampi(int((x - x0) / chunk), 0, per - 1) + clampi(int((z - z0) / chunk), 0, per - 1) * per
		if not groups.has(ci):
			groups[ci] = {"xf": [] as Array[Transform3D], "col": [] as Array[Color], "imp": [] as Array[Transform3D], "lo": 1e9, "hi": -1e9}
		var g: Dictionary = groups[ci]
		(g["xf"] as Array[Transform3D]).append(t)
		(g["col"] as Array[Color]).append(Color(tint.r * v, tint.g * v, tint.b * v, 1.0))
		g["lo"] = minf(float(g["lo"]), t.origin.y)
		g["hi"] = maxf(float(g["hi"]), t.origin.y + float(m["height"]) * s * 1.3)
		if m["imp"] != null:
			var w := float(m["height"]) * s * float((m["imp"] as Dictionary)["wf"])
			var hh := float(m["height"]) * s
			(g["imp"] as Array[Transform3D]).append(Transform3D(Basis.from_scale(Vector3(w, hh, 1.0)), t.origin))
		placed += 1
	for p: Dictionary in _setpieces.get(String(kd["glb"]), []):
		var px := float(p["x"])
		var pz := float(p["z"])
		if px < x0 or px >= x0 + sm or pz < z0 or pz >= z0 + sm:
			continue
		var ph := streamer.height_at(px, pz)
		if is_nan(ph):
			continue
		var ps := float(p["size"]) / float(m["longest"])
		var psy := float(p.get("sy", 1.0))
		var pb := Basis(Vector3.UP, deg_to_rad(float(p["yaw_deg"]))) * Basis(Vector3.BACK, deg_to_rad(float(p.get("roll_deg", 0.0))))
		pb = pb.scaled_local(Vector3(ps * float(p.get("sx", 1.0)), ps * psy, ps))
		var pt := Transform3D(pb, Vector3(px, ph - float(kd["sink"]) * float(m["height"]) * ps * psy - float(p.get("sink_m", 0.0)), pz))
		var pci := clampi(int((px - x0) / chunk), 0, per - 1) + clampi(int((pz - z0) / chunk), 0, per - 1) * per
		if not groups.has(pci):
			groups[pci] = {"xf": [] as Array[Transform3D], "col": [] as Array[Color], "imp": [] as Array[Transform3D], "lo": 1e9, "hi": -1e9}
		var pg: Dictionary = groups[pci]
		var ptint: Color = kd["tint"]
		(pg["xf"] as Array[Transform3D]).append(pt)
		(pg["col"] as Array[Color]).append(ptint)
		pg["lo"] = minf(float(pg["lo"]), pt.origin.y)
		pg["hi"] = maxf(float(pg["hi"]), pt.origin.y + float(m["height"]) * ps * psy * 1.3)
		if m["imp"] != null:
			var pw := float(m["height"]) * ps * float((m["imp"] as Dictionary)["wf"])
			(pg["imp"] as Array[Transform3D]).append(Transform3D(Basis.from_scale(Vector3(pw, float(m["height"]) * ps, 1.0)), pt.origin))
		placed += 1
	if groups.is_empty():
		return null
	var root := Node3D.new()
	root.set_meta("count", placed)
	var margin := maxf(10.0, chunk * 0.35)
	for ci: int in groups:
		var g: Dictionary = groups[ci]
		var xf: Array[Transform3D] = g["xf"]
		var col: Array[Color] = g["col"]
		var cx := x0 + (ci % per + 0.5) * chunk
		var cz := z0 + (ci / per + 0.5) * chunk
		var org := Vector3(cx, 0.0, cz)
		var aabb := AABB(Vector3(-chunk * 0.5 - 40.0, float(g["lo"]) - 10.0, -chunk * 0.5 - 40.0), Vector3(chunk + 80.0, float(g["hi"]) - float(g["lo"]) + 20.0, chunk + 80.0))
		var buf := PackedFloat32Array()
		buf.resize(xf.size() * 16)
		for i in xf.size():
			var tl := Transform3D(xf[i].basis, xf[i].origin - org)
			_write(buf, i * 16, tl, col[i])
		for tier: Dictionary in m["tiers"]:
			_add_mmi(root, tier["mesh"], tier["mat"], buf, xf.size(), org, aabb, float(tier["begin"]), float(tier["end"]), margin)
		if m["imp"] != null:
			var imp: Dictionary = m["imp"]
			var ixf: Array[Transform3D] = g["imp"]
			var ibuf := PackedFloat32Array()
			ibuf.resize(ixf.size() * 16)
			for i in ixf.size():
				_write(ibuf, i * 16, Transform3D(ixf[i].basis, ixf[i].origin - org), col[i])
			_add_mmi(root, _imp_quad, imp["mat"], ibuf, ixf.size(), org, aabb, float(imp["begin"]), float(imp["end"]), margin)
	add_child(root)
	_instances += placed
	_chunks += root.get_child_count()
	return root


func _write(buf: PackedFloat32Array, o: int, t: Transform3D, c: Color) -> void:
	var b := t.basis
	buf[o + 0] = b.x.x; buf[o + 1] = b.y.x; buf[o + 2] = b.z.x; buf[o + 3] = t.origin.x
	buf[o + 4] = b.x.y; buf[o + 5] = b.y.y; buf[o + 6] = b.z.y; buf[o + 7] = t.origin.y
	buf[o + 8] = b.x.z; buf[o + 9] = b.y.z; buf[o + 10] = b.z.z; buf[o + 11] = t.origin.z
	buf[o + 12] = c.r; buf[o + 13] = c.g; buf[o + 14] = c.b; buf[o + 15] = c.a


func _add_mmi(parent: Node3D, mesh: Mesh, mat: Material, buf: PackedFloat32Array, count: int, org: Vector3, aabb: AABB, begin: float, end: float, margin: float) -> void:
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.use_colors = true
	mm.mesh = mesh
	mm.instance_count = count
	mm.buffer = buf
	var mmi := MultiMeshInstance3D.new()
	mmi.multimesh = mm
	mmi.position = org
	if mat != null:
		mmi.material_override = mat
	# tiers overlap by the margin and dither into each other, so a tier change is not a pop
	if begin > 0.0:
		mmi.visibility_range_begin = begin
		mmi.visibility_range_begin_margin = margin
	mmi.visibility_range_end = end
	mmi.visibility_range_end_margin = margin
	mmi.visibility_range_fade_mode = GeometryInstance3D.VISIBILITY_RANGE_FADE_SELF
	mmi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	mmi.custom_aabb = aabb
	parent.add_child(mmi)
