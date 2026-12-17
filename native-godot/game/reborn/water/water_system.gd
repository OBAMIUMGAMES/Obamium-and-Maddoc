class_name RebornWater
extends Node3D
## Water, lava and waterfalls for the Reborn island, built from the baked data (tools/reborn/water/bake_water.py):
##   water_info.bin   island-wide depth / shore-distance / lava-depth map (see MNRW in the bake script)
##   hydrology.json   river and lava centre lines with carved levels, lakes, marsh films, waterfall geometry
## Everything is geometry plus shaders. The sea is a set of rings that follow `focus`; lakes, marsh films, rivers, falls
## and the Lake of Fire are built once. Fall mist is a few pooled GPU particle emitters, lava light a few pooled OmniLights
## that switch on only near the camera.

const INFO_PATH := "res://reborn/data/water/water_info.bin"
const HYD_PATH := "res://reborn/data/water/hydrology.json"
const SHADER_SURFACE := preload("res://reborn/shaders/water_surface.gdshader")
const SHADER_RIVER := preload("res://reborn/shaders/water_river.gdshader")
const SHADER_FALL := preload("res://reborn/shaders/water_fall.gdshader")
const SHADER_FOAM := preload("res://reborn/shaders/water_foam.gdshader")
const SHADER_LAVA := preload("res://reborn/shaders/lava.gdshader")

## Where the viewer is: the sea rings follow it and the lights and mist wake up near it.
var focus := Vector3.ZERO
## Ring cells (m) and half extents (m); each ring leaves a hole for the finer one inside it.
var ring_cells := PackedFloat32Array([5.0, 15.0, 45.0, 135.0, 405.0, 1350.0, 2700.0])
var ring_halves := PackedFloat32Array([120.0, 360.0, 1080.0, 3240.0, 9720.0, 32400.0, 220000.0])

var _info_tex: ImageTexture
var _info_img: Image
## Terrain height lookup (x, z) -> metres; set by the game so liquid() can turn baked depths into surface levels.
var height_fn: Callable
var _info_origin := Vector2.ZERO
var _info_size := Vector2.ONE
var _hyd: Dictionary = {}
var _normals: ImageTexture
var _rings: Array[MeshInstance3D] = []
var _sea_mat: ShaderMaterial
var _calm_mat: ShaderMaterial
var _river_mat: ShaderMaterial
var _fall_mat: ShaderMaterial
var _foam_mat: ShaderMaterial
var _lava_mat: Dictionary = {}
var _lights: Array[OmniLight3D] = []
var _mists: Array[GPUParticles3D] = []
var _tri_count := 0
## Diagnostics (all false in play): hide the omni lights / mist particles, see set_diag_visible() for the surfaces.
var diag_lights_off := false
var diag_mists_off := false
var _meshes: Array[MeshInstance3D] = []   ## every water/lava mesh instance, for view_stats() and the diagnostic switches


func _ready() -> void:
	if not _load_data():
		push_error("RebornWater: water data missing; run tools/reborn/water/bake_water.py")
		return
	_make_materials()
	_build_sea()
	_build_lakes_and_marsh()
	_build_rivers_and_lava()
	_build_falls()
	_build_lava_pool()
	_build_lights()


## Gameplay query shared with the prototype fighters: Vector2(kind, surface level m).
## kind 3 = dry, 2 = lava, 1 = water. Water levels come from the baked depth above the terrain (sea = 0).
func liquid(at: Vector3) -> Vector2:
	if _info_img == null:
		return Vector2(3, 0)
	var ix := int(floorf((at.x - _info_origin.x) / (_info_size.x / _info_img.get_width())))
	var iz := int(floorf((at.z - _info_origin.y) / (_info_size.y / _info_img.get_height())))
	if ix < 0 or iz < 0 or ix >= _info_img.get_width() or iz >= _info_img.get_height():
		return Vector2(1, 0) if at.y < 2.0 else Vector2(3, 0)
	var px := _info_img.get_pixel(ix, iz)
	var ground: float = float(height_fn.call(at.x, at.z)) if height_fn.is_valid() else 0.0
	if is_nan(ground):
		ground = 0.0
	if px.b > 0.0:
		return Vector2(2, ground + px.b * px.b * 20.0)
	var depth := px.r * px.r * 40.0
	if depth <= 0.02:
		return Vector2(3, 0)
	return Vector2(1, 0.0 if px.a < 0.5 else ground + depth)


## The baked island water map (RGBA8, 4 m cells; G = signed shore distance, see bake_water.py), or null before it loaded.
func info_texture() -> Texture2D:
	return _info_tex


## World rectangle the water map covers: origin x, z and size x, z (metres).
func info_rect() -> Vector4:
	return Vector4(_info_origin.x, _info_origin.y, _info_size.x, _info_size.y)


## Diagnostics: show or hide one family of surfaces. [param cat] is "sea" (sea rings, lakes, marsh), "flow" (rivers, falls, foam)
## or "lava" (flow, falls, Lake of Fire). Lights and mists have their own flags above.
func set_diag_visible(cat: String, on: bool) -> void:
	for mi in _meshes:
		if _category(mi) == cat:
			mi.visible = on


func _category(mi: MeshInstance3D) -> String:
	var m := mi.material_override
	if m == _sea_mat or m == _calm_mat:
		return "sea"
	if m == _river_mat or m == _fall_mat or m == _foam_mat:
		return "flow"
	return "lava"


## Approximate triangle count of everything this node draws (rings, lakes, ribbons, sheets). This is what is RESIDENT, not what is
## rendered: it does not change with the view (it read ~82k in every biome).
func triangle_count() -> int:
	return _tri_count


## Water meshes loaded vs inside the camera frustum, with the triangles of each. Frustum test on the mesh boxes only (no occlusion);
## the sea rings always contain the camera, so they always count. Keys: meshes, visible, tris_loaded, tris_visible, lights_on, mists_on.
func view_stats(cam: Camera3D) -> Dictionary:
	var planes: Array[Plane] = cam.get_frustum() if cam else []
	var visible := 0
	var tris_loaded := 0
	var tris_visible := 0
	for mi in _meshes:
		if not mi.has_meta("tris"):
			mi.set_meta("tris", _mesh_triangles(mi.mesh))
		var t: int = mi.get_meta("tris")
		tris_loaded += t
		var box := mi.global_transform * mi.get_aabb()
		if mi.visible and (planes.is_empty() or TerrainStreamer.box_in_frustum(box, planes)):
			visible += 1
			tris_visible += t
	var lights_on := 0
	for l in _lights:
		if l.visible:
			lights_on += 1
	var mists_on := 0
	for m in _mists:
		if m.emitting:
			mists_on += 1
	return {"meshes": _meshes.size(), "visible": visible, "tris_loaded": tris_loaded, "tris_visible": tris_visible,
		"lights": _lights.size(), "lights_on": lights_on, "mists": _mists.size(), "mists_on": mists_on}


## Triangles of any mesh: the index length for an ArrayMesh, the generated faces for a primitive (PlaneMesh ...).
static func _mesh_triangles(mesh: Mesh) -> int:
	if mesh is ArrayMesh:
		var t := 0
		for surf in mesh.get_surface_count():
			t += mesh.surface_get_array_index_len(surf) / 3
		return t
	return mesh.get_faces().size() / 3


func _process(_delta: float) -> void:
	for i in _rings.size():
		var cell := ring_cells[i]
		_rings[i].position = Vector3(snappedf(focus.x, cell), 0.0, snappedf(focus.z, cell))
	var cam := get_viewport().get_camera_3d()
	var vp := cam.global_position if cam else focus
	for l in _lights:
		l.visible = not diag_lights_off and l.global_position.distance_to(vp) < 900.0
	for m in _mists:
		m.emitting = not diag_mists_off and m.global_position.distance_to(vp) < 1200.0


# ------------------------------------------------------------------------------------------------ data

func _load_data() -> bool:
	var f := FileAccess.open(INFO_PATH, FileAccess.READ)
	var jf := FileAccess.open(HYD_PATH, FileAccess.READ)
	if f == null or jf == null:
		return false
	var magic := f.get_buffer(4).get_string_from_ascii()
	if magic != "MNRW":
		return false
	f.get_32()
	var nx := f.get_32()
	var nz := f.get_32()
	var cell := f.get_float()
	var x0 := f.get_float()
	var z0 := f.get_float()
	var bytes := f.get_buffer(nx * nz * 4)
	var img := Image.create_from_data(nx, nz, false, Image.FORMAT_RGBA8, bytes)
	_info_img = img
	_info_tex = ImageTexture.create_from_image(img)
	_info_origin = Vector2(x0 - cell * 0.5, z0 - cell * 0.5)
	_info_size = Vector2(nx * cell, nz * cell)
	_hyd = JSON.parse_string(jf.get_as_text())
	return _hyd is Dictionary and not _hyd.is_empty()


func _make_normals() -> ImageTexture:
	var n := FastNoiseLite.new()
	n.noise_type = FastNoiseLite.TYPE_SIMPLEX_SMOOTH
	n.frequency = 0.035
	n.fractal_octaves = 4
	n.seed = 20261217
	var img := n.get_seamless_image(256, 256, false, false, 0.1)
	img.bump_map_to_normal_map(5.0)
	img.generate_mipmaps()
	return ImageTexture.create_from_image(img)


func _make_materials() -> void:
	_normals = _make_normals()
	_sea_mat = _surface_material(0, Color(0.09, 0.58, 0.57), Color(0.012, 0.11, 0.27))
	_calm_mat = _surface_material(1, Color(0.16, 0.26, 0.18), Color(0.025, 0.07, 0.06))   # inland water: tannin olive, dark pools; turquoise stays at sea (art review 1, L7)
	_river_mat = ShaderMaterial.new()
	_river_mat.shader = SHADER_RIVER
	_river_mat.set_shader_parameter("wnrm", _normals)
	_fall_mat = ShaderMaterial.new()
	_fall_mat.shader = SHADER_FALL
	_foam_mat = ShaderMaterial.new()
	_foam_mat.shader = SHADER_FOAM
	for m in [0, 1, 2]:
		var lm := ShaderMaterial.new()
		lm.shader = SHADER_LAVA
		lm.set_shader_parameter("mode", m)
		lm.set_shader_parameter("winfo", _info_tex)
		lm.set_shader_parameter("info_origin", _info_origin)
		lm.set_shader_parameter("info_size", _info_size)
		_lava_mat[m] = lm


func _surface_material(body: int, shallow: Color, deep: Color) -> ShaderMaterial:
	var m := ShaderMaterial.new()
	m.shader = SHADER_SURFACE
	m.set_shader_parameter("winfo", _info_tex)
	m.set_shader_parameter("wnrm", _normals)
	m.set_shader_parameter("info_origin", _info_origin)
	m.set_shader_parameter("info_size", _info_size)
	m.set_shader_parameter("body", body)
	m.set_shader_parameter("shallow_col", shallow)
	m.set_shader_parameter("deep_col", deep)
	return m


func _add(mesh: Mesh, mat: Material, pos := Vector3.ZERO) -> MeshInstance3D:
	var mi := MeshInstance3D.new()
	mi.mesh = mesh
	mi.material_override = mat
	mi.position = pos
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(mi)
	_meshes.append(mi)
	return mi


# ------------------------------------------------------------------------------------------------ sea

func _build_sea() -> void:
	for i in ring_cells.size():
		var cell := ring_cells[i]
		var half := ring_halves[i]
		var hole := ring_halves[i - 1] - cell * 2.0 if i > 0 else 0.0
		var mesh := _grid_ring(half, cell, hole)
		_rings.append(_add(mesh, _sea_mat))
		_tri_count += int(mesh.surface_get_array_index_len(0) / 3.0)


## A square grid of `half`*2 m with cell size `cell`, minus an inner square of half extent `hole`.
func _grid_ring(half: float, cell: float, hole: float) -> ArrayMesh:
	var n := int(round(half * 2.0 / cell))
	var verts := PackedVector3Array()
	verts.resize((n + 1) * (n + 1))
	var vi := 0
	for j in n + 1:
		for i in n + 1:
			verts[vi] = Vector3(-half + i * cell, 0.0, -half + j * cell)
			vi += 1
	var idx := PackedInt32Array()
	for j in n:
		for i in n:
			var cx := -half + (i + 0.5) * cell
			var cz := -half + (j + 0.5) * cell
			if absf(cx) < hole and absf(cz) < hole:
				continue
			var a := j * (n + 1) + i
			var b := a + 1
			var c := a + n + 1
			var d := c + 1
			idx.append_array([a, b, c, b, d, c])
	var arr := []
	arr.resize(Mesh.ARRAY_MAX)
	arr[Mesh.ARRAY_VERTEX] = verts
	arr[Mesh.ARRAY_INDEX] = idx
	var m := ArrayMesh.new()
	m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arr)
	m.custom_aabb = AABB(Vector3(-half, -2.0, -half), Vector3(half * 2.0, 4.0, half * 2.0))
	return m


# ------------------------------------------------------------------------------------------------ lakes, marsh

func _build_lakes_and_marsh() -> void:
	for lk in _hyd.get("lakes", []):
		var poly := PackedVector2Array()
		for p in lk["polygon_m"]:
			poly.append(Vector2(p[0], p[1]))
		var tri := Geometry2D.triangulate_polygon(poly)
		if tri.is_empty():
			continue
		var verts := PackedVector3Array()
		for p in poly:
			verts.append(Vector3(p.x, 0.0, p.y))
		var arr := []
		arr.resize(Mesh.ARRAY_MAX)
		arr[Mesh.ARRAY_VERTEX] = verts
		arr[Mesh.ARRAY_INDEX] = tri
		var m := ArrayMesh.new()
		m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arr)
		# the baked depth already follows the shore; the polygon only bounds the sheet, so pad it a little
		_add(m, _calm_mat, Vector3(0.0, float(lk["level_m"]), 0.0))
		_tri_count += tri.size() / 3
	for mk in _hyd.get("marshes", []):
		var r := float(mk["radius_m"])
		var disc := _disc(r, 40)
		_add(disc, _calm_mat, Vector3(mk["at"][0], float(mk["level_m"]), mk["at"][1]))
		_tri_count += 40


func _disc(r: float, segs: int) -> ArrayMesh:
	var verts := PackedVector3Array([Vector3.ZERO])
	var idx := PackedInt32Array()
	for i in segs:
		var a := TAU * i / segs
		verts.append(Vector3(cos(a) * r, 0.0, sin(a) * r))
	for i in segs:
		idx.append_array([0, 1 + (i + 1) % segs, 1 + i])
	var arr := []
	arr.resize(Mesh.ARRAY_MAX)
	arr[Mesh.ARRAY_VERTEX] = verts
	arr[Mesh.ARRAY_INDEX] = idx
	var m := ArrayMesh.new()
	m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arr)
	return m


# ------------------------------------------------------------------------------------------------ rivers and lava channels

func _build_rivers_and_lava() -> void:
	for k in _hyd.get("rivers", {}):
		var r: Dictionary = _hyd["rivers"][k]
		for seg in _split_at_falls(r["path_m"]):
			var spring: bool = (k == "hura_mafa" and seg[0] == r["path_m"][0])
			var mesh := _ribbon(seg, float(r["width_m"]) * 0.82, 34.0 if spring else 0.0)
			if mesh:
				_add(mesh, _river_mat)
	for k in _hyd.get("lava", {}):
		var r: Dictionary = _hyd["lava"][k]
		for seg in _split_at_falls(r["path_m"]):
			var mesh := _ribbon(seg, float(r["width_m"]) * 0.80, 0.0)
			if mesh:
				_add(mesh, _lava_mat[0])


## Splits a path where the carved level drops by 8 m or more between samples (a fall, built separately).
func _split_at_falls(path: Array) -> Array:
	var out := []
	var cur := [path[0]]
	for i in range(1, path.size()):
		if path[i - 1][2] - path[i][2] >= 8.0:
			out.append(cur)
			cur = [path[i]]
		else:
			cur.append(path[i])
	out.append(cur)
	return out.filter(func(s): return s.size() >= 2)


## Smooth centre line from [x, z, level] samples (Catmull-Rom on x,z; level interpolated), about 4 m between points.
func _densify(path: Array, step := 4.0) -> Array[Vector3]:
	var out: Array[Vector3] = []
	var n := path.size()
	for i in n - 1:
		var p0 := Vector2(path[maxi(i - 1, 0)][0], path[maxi(i - 1, 0)][1])
		var p1 := Vector2(path[i][0], path[i][1])
		var p2 := Vector2(path[i + 1][0], path[i + 1][1])
		var p3 := Vector2(path[mini(i + 2, n - 1)][0], path[mini(i + 2, n - 1)][1])
		var len := p1.distance_to(p2)
		var k := maxi(1, int(ceil(len / step)))
		for s in k:
			var t := float(s) / k
			var c := 0.5 * ((2.0 * p1) + (-p0 + p2) * t + (2.0 * p0 - 5.0 * p1 + 4.0 * p2 - p3) * t * t + (-p0 + 3.0 * p1 - 3.0 * p2 + p3) * t * t * t)
			out.append(Vector3(c.x, lerpf(path[i][2], path[i + 1][2], t), c.y))
	out.append(Vector3(path[n - 1][0], path[n - 1][2], path[n - 1][1]))     # points are (x, level, z)
	return out


func _ribbon(path: Array, width: float, fade_in_m: float) -> ArrayMesh:
	var pts: Array[Vector3] = []
	for p in _densify(path):
		pts.append(Vector3(p.x, p.y, p.z))
	if pts.size() < 2:
		return null
	var verts := PackedVector3Array()
	var uvs := PackedVector2Array()
	var cols := PackedColorArray()
	var norms := PackedVector3Array()
	var idx := PackedInt32Array()
	var arc := 0.0
	for i in pts.size():
		var a := pts[maxi(i - 1, 0)]
		var b := pts[mini(i + 1, pts.size() - 1)]
		var t := Vector3(b.x - a.x, 0.0, b.z - a.z).normalized()
		var side := Vector3(-t.z, 0.0, t.x)
		if i > 0:
			arc += Vector2(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z).length()
		var drop := (a.y - b.y) / maxf(Vector2(b.x - a.x, b.z - a.z).length(), 0.01)
		var spd := clampf(drop * 16.0, 0.0, 1.0)
		var fade := 1.0
		if fade_in_m > 0.0:
			fade = smoothstep(0.0, fade_in_m, arc)
		var w := width * (0.55 + 0.45 * smoothstep(0.0, 24.0, arc)) if fade_in_m > 0.0 else width
		var c := pts[i] + Vector3(0.0, 0.06, 0.0)
		verts.append(c + side * w * 0.5)
		verts.append(c - side * w * 0.5)
		uvs.append(Vector2(0.0, arc))
		uvs.append(Vector2(1.0, arc))
		cols.append(Color(spd, fade, 0.0, 1.0))
		cols.append(Color(spd, fade, 0.0, 1.0))
		norms.append(Vector3.UP)
		norms.append(Vector3.UP)
	for i in pts.size() - 1:
		var a := i * 2
		idx.append_array([a, a + 2, a + 1, a + 1, a + 2, a + 3])
	var arr := []
	arr.resize(Mesh.ARRAY_MAX)
	arr[Mesh.ARRAY_VERTEX] = verts
	arr[Mesh.ARRAY_NORMAL] = norms
	arr[Mesh.ARRAY_TEX_UV] = uvs
	arr[Mesh.ARRAY_COLOR] = cols
	arr[Mesh.ARRAY_INDEX] = idx
	var m := ArrayMesh.new()
	m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arr)
	_tri_count += idx.size() / 3
	return m


# ------------------------------------------------------------------------------------------------ waterfalls and lava falls

func _build_falls() -> void:
	for f in _hyd.get("falls", []):
		var lava: bool = f["kind"] == "lava"
		var rows: Array = f["rows"]
		var dir := Vector3(f["dir"][0], 0.0, f["dir"][1]).normalized()
		var side := Vector3(-dir.z, 0.0, dir.x)
		var w := float(f["width_m"])
		var height := float(f["top_y"]) - float(f["base_y"])
		var cols := 7
		var verts := PackedVector3Array()
		var uvs := PackedVector2Array()
		var norms := PackedVector3Array()
		var idx := PackedInt32Array()
		for j in rows.size():
			var c := Vector3(rows[j][0], rows[j][1], rows[j][2])
			var fallen := float(f["top_y"]) - c.y
			var widen := 1.0 + 0.10 * fallen / maxf(height, 1.0)
			for i in cols:
				var u := float(i) / (cols - 1)
				var bulge := 0.45 * (1.0 - pow(2.0 * u - 1.0, 2.0)) * (0.4 + 0.6 * fallen / maxf(height, 1.0))
				verts.append(c + side * (u - 0.5) * w * widen + dir * bulge)
				uvs.append(Vector2(u, fallen))
				norms.append(-dir)
		for j in rows.size() - 1:
			for i in cols - 1:
				var a := j * cols + i
				idx.append_array([a, a + 1, a + cols, a + 1, a + cols + 1, a + cols])
		var arr := []
		arr.resize(Mesh.ARRAY_MAX)
		arr[Mesh.ARRAY_VERTEX] = verts
		arr[Mesh.ARRAY_NORMAL] = norms
		arr[Mesh.ARRAY_TEX_UV] = uvs
		arr[Mesh.ARRAY_INDEX] = idx
		var m := ArrayMesh.new()
		m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arr)
		var mat: ShaderMaterial
		if lava:
			mat = _lava_mat[1].duplicate()
			mat.set_shader_parameter("fall_height", height)
		else:
			mat = _fall_mat.duplicate()
			mat.set_shader_parameter("sheet_width", w)
			mat.set_shader_parameter("fall_height", height)
		var mi := _add(m, mat)
		mi.name = "Fall_" + str(f["name"])
		_tri_count += idx.size() / 3
		var base := Vector3(rows[-1][0], rows[-1][1], rows[-1][2])
		var base_out := base + dir * 1.2
		if not lava:
			var foam_y := maxf(float(f["base_y"]), 0.0) + 0.12
			var quad := PlaneMesh.new()
			quad.size = Vector2(w * 1.7, w * 1.7)
			_add(quad, _foam_mat, Vector3(base_out.x, foam_y, base_out.z))
			_tri_count += 2
			_mists.append(_make_mist(Vector3(base_out.x, foam_y + 0.8, base_out.z), w, height, dir))
		else:
			var l := OmniLight3D.new()
			l.light_color = Color(1.0, 0.45, 0.12)
			l.light_energy = 2.2
			l.omni_range = 70.0
			l.shadow_enabled = false
			l.position = Vector3(base_out.x, base.y + 4.0, base_out.z)
			add_child(l)
			_lights.append(l)


func _make_mist(pos: Vector3, width: float, height: float, dir: Vector3) -> GPUParticles3D:
	var p := GPUParticles3D.new()
	p.position = pos
	p.amount = 36
	p.lifetime = 3.2
	p.preprocess = 3.0
	p.visibility_aabb = AABB(Vector3(-60, -10, -60), Vector3(120, 80, 120))
	var pm := ParticleProcessMaterial.new()
	pm.emission_shape = ParticleProcessMaterial.EMISSION_SHAPE_BOX
	pm.emission_box_extents = Vector3(width * 0.4, 0.4, 1.5)
	pm.direction = Vector3(dir.x * 0.6, 1.0, dir.z * 0.6)
	pm.spread = 28.0
	pm.initial_velocity_min = 1.5
	pm.initial_velocity_max = clampf(height * 0.13, 3.0, 6.0)
	pm.gravity = Vector3(0.0, -0.4, 0.0)
	pm.scale_min = 0.8
	pm.scale_max = 1.6
	pm.damping_min = 0.4
	pm.damping_max = 0.8
	var curve := Curve.new()
	curve.add_point(Vector2(0.0, 0.35))
	curve.add_point(Vector2(1.0, 1.0))
	var ct := CurveTexture.new()
	ct.curve = curve
	pm.scale_curve = ct
	var grad := Gradient.new()
	grad.set_color(0, Color(1, 1, 1, 0.0))
	grad.add_point(0.18, Color(1, 1, 1, 0.34))
	grad.set_color(grad.get_point_count() - 1, Color(1, 1, 1, 0.0))
	var gt := GradientTexture1D.new()
	gt.gradient = grad
	pm.color_ramp = gt
	p.process_material = pm
	var q := QuadMesh.new()
	q.size = Vector2(clampf(width * 0.55, 6.0, 14.0), clampf(width * 0.55, 6.0, 14.0))
	var mat := StandardMaterial3D.new()
	mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	mat.billboard_mode = BaseMaterial3D.BILLBOARD_PARTICLES
	mat.vertex_color_use_as_albedo = true
	mat.albedo_texture = _soft_dot()
	mat.billboard_keep_scale = true
	mat.disable_receive_shadows = true
	q.material = mat
	p.draw_pass_1 = q
	p.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(p)
	return p


func _soft_dot() -> Texture2D:
	var g := GradientTexture2D.new()
	g.fill = GradientTexture2D.FILL_RADIAL
	g.fill_from = Vector2(0.5, 0.5)
	g.fill_to = Vector2(1.0, 0.5)
	g.width = 64
	g.height = 64
	var gr := Gradient.new()
	gr.set_color(0, Color(1, 1, 1, 1))
	gr.set_color(1, Color(1, 1, 1, 0))
	g.gradient = gr
	return g


# ------------------------------------------------------------------------------------------------ Lake of Fire

func _build_lava_pool() -> void:
	var lp: Dictionary = _hyd.get("lava_pool", {})
	if lp.is_empty():
		return
	var size: Array = lp["size_m"]
	var ext := Vector2(float(size[0]), float(size[1])) * 0.62
	var quad := PlaneMesh.new()
	quad.size = ext * 2.0
	var mi := _add(quad, _lava_mat[2], Vector3(lp["at"][0], float(lp["level_m"]), lp["at"][1]))
	mi.name = "LakeOfFire"
	_tri_count += 2
	for off in [Vector2(0, 0), Vector2(-90, 40), Vector2(80, -50)]:
		var l := OmniLight3D.new()
		l.light_color = Color(1.0, 0.42, 0.10)
		l.light_energy = 2.0
		l.omni_range = 150.0
		l.shadow_enabled = false
		l.position = Vector3(lp["at"][0] + off.x, float(lp["level_m"]) + 12.0, lp["at"][1] + off.y)
		add_child(l)
		_lights.append(l)


func _build_lights() -> void:
	# a light along the long lava flow's upper reach so the mountainside glows at night
	var flow: Dictionary = _hyd.get("lava", {}).get("flow", {})
	if flow.is_empty():
		return
	var path: Array = flow["path_m"]
	for i in range(2, path.size(), 9):
		var l := OmniLight3D.new()
		l.light_color = Color(1.0, 0.4, 0.1)
		l.light_energy = 1.4
		l.omni_range = 60.0
		l.shadow_enabled = false
		l.position = Vector3(path[i][0], path[i][2] + 6.0, path[i][1])
		add_child(l)
		_lights.append(l)
