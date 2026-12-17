class_name TerrainStreamer
extends Node3D
## Streams the Mata Nui Reborn terrain: 256 m sectors decoded on worker threads, LOD by distance, height-map
## collision near the focus, and an island-wide far layer that is cut out wherever a sector is resident.
##
## Data comes from res://reborn/data/terrain/ (see tools/reborn/terrain/export_sectors.py). The streamer never
## holds the whole island at detail: only sectors within [member load_radius] of [member focus] are resident.
## Gameplay reads terrain through [method height_at] / [method normal_at] / [method is_ready_near] and does not
## depend on how the surface is drawn.

signal sector_loaded(key: Vector2i)
signal sector_unloaded(key: Vector2i)

const DATA := "res://reborn/data/terrain/"
const SHADER := preload("res://reborn/shaders/reborn_terrain.gdshader")
## Diagnostic stand-in with the same vertex stage and a trivial fragment (see set_diag_flat); never used unless a switch asks for it.
const FLAT_SHADER := preload("res://reborn/perf/diag_flat_terrain.gdshader")
const FLAT_PARAMS := ["hmap", "nmap", "tex_size", "island_origin", "sector_grid", "sector_m", "skirt_m", "is_far", "far_drop", "loaded_mask"]
## Scanned ground and rock layers (Poly Haven, CC0), packed into two texture arrays by tools/reborn/terrain/build_layers.py.
var _scan_albedo: TextureLayered = load("res://reborn/textures/terrain_albedo.jpg")
var _scan_normal: TextureLayered = load("res://reborn/textures/terrain_normal.jpg")

## World position the stream is centred on (the hero, or the camera in free-fly tests).
var focus := Vector3.ZERO
## Sectors closer than this (m) are resident.
var load_radius := 1500.0
## Sectors closer than this (m) carry height-map collision.
var collide_radius := 360.0
## Distance (m) at which each LOD level ends; LOD k uses mesh stride [member lod_strides][k] samples.
var lod_ends := PackedFloat32Array([150.0, 330.0, 750.0, 1400.0, 1e9])
var lod_strides := PackedInt32Array([1, 2, 4, 8, 16])
## Layer for the collision bodies.
var collision_layer_bits := 1

var manifest: Dictionary = {}
var sector_m := 256.0
var per := 128                          ## cells per sector side
var origin := Vector2(-1536.0, -2352.0)
var grid := Vector2i(12, 19)
var cell := 2.0

var _resident: Dictionary = {}          ## Vector2i -> Sector
var _pending: Dictionary = {}           ## Vector2i -> true
var _results: Array = []
var _mutex := Mutex.new()
var _lod_meshes: Array[ArrayMesh] = []
var _far_node: MeshInstance3D
var _far_block: TerrainBlock
var _loaded_img: Image
var _loaded_tex: ImageTexture
var _region_a: ImageTexture
var _region_b: ImageTexture
var _reg_img_a: Image
var _reg_img_b: Image
var _tick := 0.0
var _enabled_collision := true
var _diag_flat := false
var _far_mat: ShaderMaterial
var _far_flat: ShaderMaterial

class Sector:
	var key: Vector2i
	var block: TerrainBlock
	var node: MeshInstance3D
	var body: StaticBody3D
	var mat: ShaderMaterial
	var flat: ShaderMaterial   ## diagnostic flat material, built on demand
	var lod := -1


func _ready() -> void:
	manifest = JSON.parse_string(FileAccess.get_file_as_string(DATA + "manifest.json"))
	sector_m = manifest["sector_m"]
	cell = manifest["cell_m"]
	per = int(round(sector_m / cell))
	origin = Vector2(manifest["origin_m"][0], manifest["origin_m"][1])
	grid = Vector2i(manifest["sectors_x"], manifest["sectors_z"])
	_loaded_img = Image.create(grid.x, grid.y, false, Image.FORMAT_R8)
	_loaded_tex = ImageTexture.create_from_image(_loaded_img)
	_far_block = TerrainBlock.parse(FileAccess.get_file_as_bytes(DATA + manifest["far"]["file"]))
	_build_lod_meshes()
	_build_regions()
	_build_far()


## Bilinear terrain height (m) at world (x, z) from resident detail, else from the far layer; NAN off the map.
func height_at(x: float, z: float) -> float:
	var key := _key_at(x, z)
	if _resident.has(key):
		var h: float = (_resident[key] as Sector).block.height_at(x, z)
		if not is_nan(h):
			return h
	if _far_block:
		return _far_block.height_at(x, z)
	return NAN


## Biome weights at world (x, z), order: ta, ga, po, le, ko, onu (each 0..1, normalised to sum 1).
func region_at(x: float, z: float) -> PackedFloat32Array:
	var out := PackedFloat32Array([0, 0, 0, 0, 0, 0])
	if _reg_img_a == null:
		return out
	var u := clampi(int((x - origin.x) / _island_size().x * _reg_img_a.get_width()), 0, _reg_img_a.get_width() - 1)
	var v := clampi(int((z - origin.y) / _island_size().y * _reg_img_a.get_height()), 0, _reg_img_a.get_height() - 1)
	var a := _reg_img_a.get_pixel(u, v)
	var b := _reg_img_b.get_pixel(u, v)
	out[0] = a.r
	out[1] = a.g
	out[2] = a.b
	out[3] = a.a
	out[4] = b.r
	out[5] = b.g
	var sum := out[0] + out[1] + out[2] + out[3] + out[4] + out[5]
	if sum > 0.001:
		for i in 6:
			out[i] /= sum
	return out


## Terrain normal at world (x, z); the far layer answers where no sector is resident.
func normal_at(x: float, z: float) -> Vector3:
	var key := _key_at(x, z)
	if _resident.has(key):
		return (_resident[key] as Sector).block.normal_at(x, z)
	if _far_block:
		return _far_block.normal_at(x, z)
	return Vector3.UP


## Terrain mask at world (x, z): r slope, g moisture, b sediment, a cliff (0..1). Zero where no sector is resident.
func mask_at(x: float, z: float) -> Color:
	var key := _key_at(x, z)
	if _resident.has(key):
		return (_resident[key] as Sector).block.mask_at(x, z)
	if _far_block:
		return _far_block.mask_at(x, z)
	return Color(0, 0, 0, 0)


## True once every sector within [param radius] of [param pos] is resident and, when collision is on, solid.
func is_ready_near(pos: Vector3, radius: float) -> bool:
	for key in _wanted(pos, radius):
		if not _resident.has(key):
			return false
		if _enabled_collision and (_resident[key] as Sector).body == null and _dist_to(key, pos) < collide_radius:
			return false
	return true


func resident_count() -> int:
	return _resident.size()


func pending_count() -> int:
	return _pending.size()


## Triangles of the resident terrain meshes (the far layer is added), for the diagnostics overlay.
func triangle_count() -> int:
	var t := 0
	for k in _resident:
		var s := _resident[k] as Sector
		if s.lod >= 0:
			t += _lod_meshes[s.lod].surface_get_array_index_len(0) / 3
	return t


## Loaded vs in-view terrain for the diagnostics overlay and the benchmark: sectors resident, sectors whose box intersects the
## camera frustum, triangles of each at their current LOD, sectors per LOD level, active collision bodies and queued loads.
## "In view" is a frustum test on the sector boxes (no occlusion), so it is an upper bound on what is rasterised. The far layer
## (one island-wide mesh) is not included. Keys: loaded, visible, tris_loaded, tris_visible, lods (Array[int]), bodies, pending.
func view_stats(cam: Camera3D) -> Dictionary:
	var planes: Array[Plane] = cam.get_frustum() if cam else []
	var lods: Array[int] = []
	lods.resize(lod_strides.size())
	lods.fill(0)
	var visible := 0
	var tris_loaded := 0
	var tris_visible := 0
	var bodies := 0
	for k in _resident:
		var s := _resident[k] as Sector
		var t := 0
		if s.lod >= 0:
			t = _lod_meshes[s.lod].surface_get_array_index_len(0) / 3
			lods[s.lod] += 1
		tris_loaded += t
		if s.body:
			bodies += 1
		if planes.is_empty() or box_in_frustum(AABB(s.node.position + s.node.custom_aabb.position, s.node.custom_aabb.size), planes):
			visible += 1
			tris_visible += t
	return {"loaded": _resident.size(), "visible": visible, "tris_loaded": tris_loaded, "tris_visible": tris_visible,
		"lods": lods, "bodies": bodies, "pending": _pending.size()}


## True unless [param box] lies entirely outside one of the camera's (outward-facing) frustum planes.
static func box_in_frustum(box: AABB, planes: Array[Plane]) -> bool:
	for p in planes:
		if p.is_point_over(box.get_support(-p.normal)):
			return false
	return true


func set_collision_enabled(on: bool) -> void:
	_enabled_collision = on


## Diagnostics: draw every sector and the far layer with the flat stand-in shader (same vertices, trivial fragment) instead of the
## real terrain material. Sectors that stream in later follow the setting. Off restores the real materials untouched.
func set_diag_flat(on: bool) -> void:
	_diag_flat = on
	for k in _resident:
		_use_material(_resident[k] as Sector)
	if _far_node and _far_mat:
		if on and _far_flat == null:
			_far_flat = _flat_from(_far_mat)
		_far_node.material_override = _far_flat if on else _far_mat


## Diagnostics: show or hide the island-wide far layer alone.
func set_far_visible(on: bool) -> void:
	if _far_node:
		_far_node.visible = on


## Sectors waiting to be built plus the ones requested; the benchmark waits for 0 before it measures.
func busy() -> bool:
	return not _pending.is_empty() or not _results.is_empty()


func _flat_from(src: ShaderMaterial) -> ShaderMaterial:
	var f := ShaderMaterial.new()
	f.shader = FLAT_SHADER
	for u: String in FLAT_PARAMS:
		var v: Variant = src.get_shader_parameter(u)
		if v != null:
			f.set_shader_parameter(u, v)
	return f


func _use_material(s: Sector) -> void:
	if _diag_flat:
		if s.flat == null:
			s.flat = _flat_from(s.mat)
		s.node.material_override = s.flat
	else:
		s.node.material_override = s.mat


## Load everything within [param radius] of [param pos] synchronously. For tests and teleports.
func load_now(pos: Vector3, radius: float) -> void:
	focus = pos
	for key in _wanted(pos, radius):
		if _resident.has(key):
			continue
		var blk := TerrainBlock.parse(FileAccess.get_file_as_bytes(DATA + manifest["sectors"]["%d,%d" % [key.x, key.y]]["file"]))
		_instantiate(key, blk)
	_refresh_lod_and_collision()


func _process(delta: float) -> void:
	_tick += delta
	_drain(2)
	if _tick < 0.2:
		return
	_tick = 0.0
	_request_missing()
	_unload_far()
	_refresh_lod_and_collision()


# -------------------------------------------------------------------------------------------------- streaming
func _key_at(x: float, z: float) -> Vector2i:
	return Vector2i(floori((x - origin.x) / sector_m), floori((z - origin.y) / sector_m))


func _center(key: Vector2i) -> Vector3:
	return Vector3(origin.x + (key.x + 0.5) * sector_m, 0.0, origin.y + (key.y + 0.5) * sector_m)


func _dist_to(key: Vector2i, pos: Vector3) -> float:
	var c := _center(key)
	var dx := maxf(absf(pos.x - c.x) - sector_m * 0.5, 0.0)
	var dz := maxf(absf(pos.z - c.z) - sector_m * 0.5, 0.0)
	return sqrt(dx * dx + dz * dz)


func _wanted(pos: Vector3, radius: float) -> Array[Vector2i]:
	var out: Array[Vector2i] = []
	var k0 := _key_at(pos.x - radius, pos.z - radius)
	var k1 := _key_at(pos.x + radius, pos.z + radius)
	for iz in range(maxi(k0.y, 0), mini(k1.y, grid.y - 1) + 1):
		for ix in range(maxi(k0.x, 0), mini(k1.x, grid.x - 1) + 1):
			var key := Vector2i(ix, iz)
			if manifest["sectors"].has("%d,%d" % [ix, iz]) and _dist_to(key, pos) <= radius:
				out.append(key)
	out.sort_custom(func(a: Vector2i, b: Vector2i) -> bool: return _dist_to(a, focus) < _dist_to(b, focus))
	return out


func _request_missing() -> void:
	for key in _wanted(focus, load_radius):
		if _resident.has(key) or _pending.has(key):
			continue
		if _pending.size() >= 4:
			return
		_pending[key] = true
		var file: String = manifest["sectors"]["%d,%d" % [key.x, key.y]]["file"]
		WorkerThreadPool.add_task(_decode.bind(key, file))


func _decode(key: Vector2i, file: String) -> void:
	var blk := TerrainBlock.parse(FileAccess.get_file_as_bytes(DATA + file))
	_mutex.lock()
	_results.append([key, blk])
	_mutex.unlock()


func _drain(budget: int) -> void:
	for _i in budget:
		_mutex.lock()
		var item: Array = _results.pop_front() if not _results.is_empty() else []
		_mutex.unlock()
		if item.is_empty():
			return
		var key: Vector2i = item[0]
		_pending.erase(key)
		if (item[1] as TerrainBlock).valid and _dist_to(key, focus) <= load_radius + 256.0:
			_instantiate(key, item[1])


func _unload_far() -> void:
	var gone: Array[Vector2i] = []
	for key in _resident:
		if _dist_to(key, focus) > load_radius + 256.0:
			gone.append(key)
	for key in gone:
		var s := _resident[key] as Sector
		s.node.queue_free()
		if s.body:
			s.body.queue_free()
		_resident.erase(key)
		_set_loaded(key, false)
		sector_unloaded.emit(key)


func _instantiate(key: Vector2i, blk: TerrainBlock) -> void:
	var s := Sector.new()
	s.key = key
	s.block = blk
	s.mat = ShaderMaterial.new()
	s.mat.shader = SHADER
	s.mat.set_shader_parameter("hmap", blk.make_height_texture())
	s.mat.set_shader_parameter("nmap", blk.make_normal_texture())
	s.mat.set_shader_parameter("mmap", blk.make_mask_texture())
	s.mat.set_shader_parameter("tex_size", Vector2(blk.n, blk.nz))
	s.mat.set_shader_parameter("region_a", _region_a)
	s.mat.set_shader_parameter("region_b", _region_b)
	s.mat.set_shader_parameter("island_origin", origin)
	s.mat.set_shader_parameter("island_size", _island_size())
	s.mat.set_shader_parameter("tex_albedo", _scan_albedo)
	s.mat.set_shader_parameter("tex_normal", _scan_normal)
	s.node = MeshInstance3D.new()
	s.node.material_override = s.mat
	s.node.position = Vector3(blk.x0, 0.0, blk.z0)
	# The vertex shader moves vertices by the height texture, so the cull box must be told the real extent.
	s.node.custom_aabb = AABB(Vector3(0.0, blk.hmin - 8.0, 0.0), Vector3(sector_m, blk.hmax - blk.hmin + 16.0, sector_m))
	s.node.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(s.node)
	_resident[key] = s
	if _diag_flat:
		_use_material(s)
	_set_loaded(key, true)
	_apply_lod(s)
	sector_loaded.emit(key)


func _set_loaded(key: Vector2i, on: bool) -> void:
	_loaded_img.set_pixel(key.x, key.y, Color(1, 1, 1) if on else Color(0, 0, 0))
	_loaded_tex.update(_loaded_img)


func _refresh_lod_and_collision() -> void:
	for key in _resident:
		var s := _resident[key] as Sector
		_apply_lod(s)
		var d := _dist_to(key, focus)
		if _enabled_collision and d < collide_radius and s.body == null:
			_make_body(s)
		elif s.body and (d > collide_radius + 128.0 or not _enabled_collision):
			s.body.queue_free()
			s.body = null


func _apply_lod(s: Sector) -> void:
	var d := _dist_to(s.key, focus)
	var lod := 0
	while lod < lod_ends.size() - 1 and d > lod_ends[lod]:
		lod += 1
	if lod != s.lod:
		s.lod = lod
		s.node.mesh = _lod_meshes[lod]
		s.mat.set_shader_parameter("skirt_m", 2.0 + float(lod_strides[lod]) * cell * 0.9)
		if s.flat:
			s.flat.set_shader_parameter("skirt_m", 2.0 + float(lod_strides[lod]) * cell * 0.9)


func _make_body(s: Sector) -> void:
	var shape := HeightMapShape3D.new()
	shape.map_width = s.block.n
	shape.map_depth = s.block.nz
	shape.map_data = s.block.heights
	var body := StaticBody3D.new()
	body.collision_layer = collision_layer_bits
	body.collision_mask = 0
	var cs := CollisionShape3D.new()
	cs.shape = shape
	body.add_child(cs)
	# A height-map shape has unit spacing and is centred on its node: scale it to the sample cell and centre it.
	body.scale = Vector3(s.block.cell, 1.0, s.block.cell)
	body.position = Vector3(s.block.x0 + (s.block.n - 1) * s.block.cell * 0.5, 0.0, s.block.z0 + (s.block.n - 1) * s.block.cell * 0.5)
	add_child(body)
	s.body = body


# ---------------------------------------------------------------------------------------------------- meshes
func _build_lod_meshes() -> void:
	_lod_meshes.clear()
	for stride in lod_strides:
		_lod_meshes.append(_grid_mesh(per / stride, float(stride) * cell, float(stride), per + 1, per + 1))


## A flat grid whose vertices are placed by the vertex shader: UV addresses the height texel under each vertex,
## COLOR.r marks the skirt ring that hides cracks between neighbouring LOD levels.
func _grid_mesh(quads_x: int, step: float, stride: float, tex_w: int, tex_h: int, quads_z: int = -1) -> ArrayMesh:
	if quads_z < 0:
		quads_z = quads_x
	var nvx := quads_x + 1
	var nvz := quads_z + 1
	var verts := PackedVector3Array()
	var uvs := PackedVector2Array()
	var cols := PackedColorArray()
	var idx := PackedInt32Array()
	for j in nvz:
		for i in nvx:
			verts.append(Vector3(i * step, 0.0, j * step))
			uvs.append(Vector2((i * stride + 0.5) / tex_w, (j * stride + 0.5) / tex_h))
			cols.append(Color(0, 0, 0, 1))
	for j in quads_z:
		for i in quads_x:
			var a := j * nvx + i
			var b := a + 1
			var c := a + nvx
			var d := c + 1
			if (i + j) % 2 == 0:
				idx.append_array([a, b, c, b, d, c])
			else:
				idx.append_array([a, b, d, a, d, c])
	# skirts: copy each border vertex, mark it, and stitch both windings (seen from either side)
	var edges: Array = []
	for i in nvx:
		edges.append(i)
		edges.append((nvz - 1) * nvx + i)
	for j in range(1, nvz - 1):
		edges.append(j * nvx)
		edges.append(j * nvx + nvx - 1)
	var skirt_of := {}
	for e in edges:
		skirt_of[e] = verts.size()
		verts.append(verts[e])
		uvs.append(uvs[e])
		cols.append(Color(1, 0, 0, 1))
	var ring: Array = []
	for i in range(nvx - 1):
		ring.append([i, i + 1])
		ring.append([(nvz - 1) * nvx + i, (nvz - 1) * nvx + i + 1])
	for j in range(nvz - 1):
		ring.append([j * nvx, (j + 1) * nvx])
		ring.append([j * nvx + nvx - 1, (j + 1) * nvx + nvx - 1])
	for r in ring:
		var p: int = r[0]
		var q: int = r[1]
		if not skirt_of.has(p):
			skirt_of[p] = verts.size(); verts.append(verts[p]); uvs.append(uvs[p]); cols.append(Color(1, 0, 0, 1))
		if not skirt_of.has(q):
			skirt_of[q] = verts.size(); verts.append(verts[q]); uvs.append(uvs[q]); cols.append(Color(1, 0, 0, 1))
		var sp: int = skirt_of[p]
		var sq: int = skirt_of[q]
		idx.append_array([p, sp, q, q, sp, sq, p, q, sp, q, sq, sp])
	var arr := []
	arr.resize(Mesh.ARRAY_MAX)
	arr[Mesh.ARRAY_VERTEX] = verts
	arr[Mesh.ARRAY_TEX_UV] = uvs
	arr[Mesh.ARRAY_COLOR] = cols
	arr[Mesh.ARRAY_INDEX] = idx
	var mesh := ArrayMesh.new()
	mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arr)
	return mesh


## Biome weight texture ta, ga, po, le (rgba) over the island rect.
func region_texture_a() -> ImageTexture:
	return _region_a


## Biome weight texture ko, onu (rg) over the island rect.
func region_texture_b() -> ImageTexture:
	return _region_b


## Size in metres of the mapped island, the rect the region textures cover (origin is [member origin]).
func island_extent() -> Vector2:
	return _island_size()


## Real extent of the mapped island (the far layer's span), not the padded sector grid.
func _island_size() -> Vector2:
	return Vector2((_far_block.n - 1) * _far_block.cell, (_far_block.nz - 1) * _far_block.cell)


func _build_regions() -> void:
	var b := FileAccess.get_file_as_bytes(DATA + manifest["regions"]["file"])
	var w := b.decode_u32(8)
	var h := b.decode_u32(12)
	var raw := b.slice(16)
	var a := PackedByteArray()
	var c := PackedByteArray()
	a.resize(w * h * 4)
	c.resize(w * h * 4)
	for i in w * h:
		for k in 4:
			a[i * 4 + k] = raw[i * 8 + k]
		c[i * 4] = raw[i * 8 + 4]
		c[i * 4 + 1] = raw[i * 8 + 5]
		c[i * 4 + 2] = 0
		c[i * 4 + 3] = 0
	_reg_img_a = Image.create_from_data(w, h, false, Image.FORMAT_RGBA8, a)
	_reg_img_b = Image.create_from_data(w, h, false, Image.FORMAT_RGBA8, c)
	_region_a = ImageTexture.create_from_image(_reg_img_a)
	_region_b = ImageTexture.create_from_image(_reg_img_b)


func _build_far() -> void:
	_far_block = TerrainBlock.parse(FileAccess.get_file_as_bytes(DATA + manifest["far"]["file"]))
	var stride := 2
	var fx := _far_block.n
	var fz := _far_block.nz
	var mesh := _grid_mesh((fx - 1) / stride, float(stride) * _far_block.cell, float(stride), fx, fz, (fz - 1) / stride)
	var mat := ShaderMaterial.new()
	mat.shader = SHADER
	mat.set_shader_parameter("hmap", _far_block.make_height_texture())
	mat.set_shader_parameter("nmap", _far_block.make_normal_texture())
	mat.set_shader_parameter("mmap", _far_block.make_mask_texture())
	mat.set_shader_parameter("tex_size", Vector2(fx, fz))
	mat.set_shader_parameter("region_a", _region_a)
	mat.set_shader_parameter("region_b", _region_b)
	mat.set_shader_parameter("island_origin", origin)
	mat.set_shader_parameter("island_size", _island_size())
	mat.set_shader_parameter("tex_albedo", _scan_albedo)
	mat.set_shader_parameter("tex_normal", _scan_normal)
	mat.set_shader_parameter("sector_grid", Vector2(grid.x, grid.y))
	mat.set_shader_parameter("sector_m", sector_m)
	mat.set_shader_parameter("loaded_mask", _loaded_tex)
	mat.set_shader_parameter("is_far", true)
	mat.set_shader_parameter("far_drop", 0.6)
	mat.set_shader_parameter("skirt_m", 24.0)
	_far_mat = mat
	_far_node = MeshInstance3D.new()
	_far_node.mesh = mesh
	_far_node.material_override = mat
	_far_node.position = Vector3(origin.x, 0.0, origin.y)
	_far_node.custom_aabb = AABB(Vector3(0, -120, 0), Vector3(grid.x * sector_m, 800, grid.y * sector_m))
	_far_node.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(_far_node)
