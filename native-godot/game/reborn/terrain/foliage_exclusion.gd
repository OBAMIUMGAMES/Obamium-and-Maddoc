class_name FoliageExclusion
extends RefCounted
## Where the scatter must not plant: reserved settlement footprints, route corridors and the riverbank buffer.
##
## Data: the village placement registry's machine-readable twin (res://reborn/data/village-sites.json, schema in
## design/mata-nui-reborn/VILLAGE-PLACEMENT-REGISTRY.md: world_xz_m, long_axis, reserved_footprint_m per site) and, for corridors, a routes
## document. The shipped registry lists only route NAMES and distances, not their geometry; the geometry lives in the blueprint
## (design/mata-nui-reborn/blueprint/blueprint.json, "routes": {id: {path_m: [[x, z], ...]}}). [method load_registry] therefore looks for
## res://reborn/data/routes.json (same shape, optional [code]"width_m"[/code] per route) and, in a desktop checkout only, falls back to the
## blueprint next to the project. With neither, corridors are simply absent and [member problems] says so; sites still work.
## No village is built yet: these are developer reservations, the caller decides whether to honour them (feature flag).
##
## Query cost (desktop CPU, printed by tests/reborn/foliage_bake_test.gd): a point outside the registry's bounds is two comparisons; a point
## inside the bounds costs one integer-keyed dictionary lookup plus, near a shape, a rotated-rectangle or segment test per candidate shape
## (a few microseconds in GDScript). No allocation per query. Safe to call per scatter candidate.
## [codeblock]
## var ex := FoliageExclusion.load_registry()
## if ex.is_excluded(x, z, 12.0):                         # inside a reserved footprint or a route corridor, plus a 12 m margin
##     continue
## var w := ex.exclusion_weight(x, z, 30.0)               # 0 inside, 1 beyond 30 m, smooth between: multiply the density by it
## if FoliageExclusion.near_water(liquid_fn, x, z, h, 10.0, streamer):   # 10 m riverbank buffer
##     continue
## [/codeblock]

## This script by path: the class_name is only registered once the editor has scanned the project, a headless --script run may not know it yet.
const SELF := preload("foliage_exclusion.gd")

## Query masks for [method is_excluded] and friends.
const SITES := 1
const CORRIDORS := 2
const ALL := 3

const SITES_PATH := "res://reborn/data/village-sites.json"
const ROUTES_PATH := "res://reborn/data/routes.json"
## Blueprint location relative to the project folder (res://), used only when the file system outside res:// is readable (desktop checkout).
const BLUEPRINT_REL := "../../design/mata-nui-reborn/blueprint/blueprint.json"
const CELL_M := 64.0
## Corridor width when a route carries none (metres): a foot trail, not a road.
const DEFAULT_TRAIL_WIDTH_M := 6.0
## Spatial hash cells hold every shape within this many metres, so queries with margin + feather up to it touch one cell.
const PAD_M := 48.0
## Shore distance range stored in the water map's G channel (metres).
const SHORE_RANGE_M := 32.0

## Per site 8 floats: centre x, z, long axis x, z, half extent along, across, clearance_m, 0.
var _sites := PackedFloat32Array()
## Per corridor segment 5 floats: ax, az, bx, bz, half width.
var _segs := PackedFloat32Array()
var _site_ids := PackedStringArray()
var _route_ids := PackedStringArray()
var _seg_route := PackedInt32Array()
var _site_cells: Dictionary = {}       ## int cell key -> PackedInt32Array of site indices
var _seg_cells: Dictionary = {}        ## int cell key -> PackedInt32Array of segment indices
var _bounds := Rect2()                 ## everything the registry can exclude, padded by PAD_M
var _has_bounds := false
## Human readable list of what could not be loaded (missing file, no routes geometry, bad entries). Never aborts.
var problems := PackedStringArray()


## Read the registry. [param sites_path] defaults to [constant SITES_PATH]; [param routes_path] "" tries [constant ROUTES_PATH], then the
## blueprint. [param include_underground] false (default) skips sites flagged underground (Onu-Koro: only tunnel mouths surface).
## [codeblock]
## var ex := FoliageExclusion.load_registry()
## print(ex.describe())   # "8 sites (7 active), 20 routes (97 segments)"
## [/codeblock]
static func load_registry(sites_path: String = SITES_PATH, routes_path: String = "", include_underground: bool = false) -> SELF:
	var ex := SELF.new()
	var sites_doc: Variant = _read_json(sites_path)
	if sites_doc is Dictionary:
		ex.add_sites_document(sites_doc as Dictionary, include_underground)
	else:
		ex.problems.append("settlement registry missing or unreadable: " + sites_path)
	var routes_doc: Variant = null
	var tried: Array[String] = []
	if routes_path != "":
		tried.append(routes_path)
	else:
		tried.append(ROUTES_PATH)
		tried.append(ProjectSettings.globalize_path("res://").path_join(BLUEPRINT_REL).simplify_path())
	for p: String in tried:
		routes_doc = _read_json(p)
		if routes_doc is Dictionary:
			break
	if routes_doc is Dictionary:
		ex.add_routes_document(routes_doc as Dictionary)
	else:
		ex.problems.append("route geometry not found (%s): corridors are not excluded; copy blueprint routes to %s" % [", ".join(tried), ROUTES_PATH])
	ex.build()
	return ex


## Add the sites of a registry document ({"sites": {id: {...}}}). Call [method build] after the last add.
func add_sites_document(doc: Dictionary, include_underground: bool = false) -> void:
	var sites: Dictionary = doc.get("sites", {})
	for id: String in sites:
		var s: Dictionary = sites[id]
		var tc: Dictionary = s.get("terrain_constraint", {})
		if bool(tc.get("underground", false)) and not include_underground:
			continue
		var at: Array = s.get("world_xz_m", [])
		var foot: Array = s.get("reserved_footprint_m", [])
		if at.size() < 2 or foot.size() < 2:
			problems.append("site %s lacks world_xz_m / reserved_footprint_m" % id)
			continue
		var ax := Vector2(1.0, 0.0)
		var la: Array = s.get("long_axis", [])
		if la.size() >= 2 and Vector2(float(la[0]), float(la[1])).length() > 0.01:
			ax = Vector2(float(la[0]), float(la[1])).normalized()
		elif s.has("yaw_deg_from_east_toward_south"):
			var yaw := deg_to_rad(float(s["yaw_deg_from_east_toward_south"]))
			ax = Vector2(cos(yaw), sin(yaw))
		add_site(id, Vector2(float(at[0]), float(at[1])), ax, Vector2(float(foot[0]), float(foot[1])), float(s.get("clearance_m", 0.0)))


## Add one rotated-rectangle footprint: centre (x, z), unit long axis, full size (along, across) in metres.
func add_site(id: String, centre: Vector2, long_axis: Vector2, size_m: Vector2, clearance_m: float = 0.0) -> void:
	_site_ids.append(id)
	_sites.append_array(PackedFloat32Array([centre.x, centre.y, long_axis.x, long_axis.y, size_m.x * 0.5, size_m.y * 0.5, clearance_m, 0.0]))


## Add the routes of a document ({"routes": {id: {path_m: [[x, z], ...], width_m?}}} or that inner dictionary itself).
func add_routes_document(doc: Dictionary) -> void:
	var routes: Dictionary = doc.get("routes", doc)
	for id: String in routes:
		var r: Variant = routes[id]
		if not (r is Dictionary) or not (r as Dictionary).has("path_m"):
			continue
		var pts: Array = (r as Dictionary)["path_m"]
		var poly := PackedVector2Array()
		for p: Array in pts:
			poly.append(Vector2(float(p[0]), float(p[1])))
		add_corridor(id, poly, float((r as Dictionary).get("width_m", DEFAULT_TRAIL_WIDTH_M)))


## Add one corridor: a polyline (world x, z) of [param width_m] total width.
func add_corridor(id: String, polyline: PackedVector2Array, width_m: float = DEFAULT_TRAIL_WIDTH_M) -> void:
	if polyline.size() < 2:
		return
	_route_ids.append(id)
	for i in polyline.size() - 1:
		_segs.append_array(PackedFloat32Array([polyline[i].x, polyline[i].y, polyline[i + 1].x, polyline[i + 1].y, width_m * 0.5]))
		_seg_route.append(_route_ids.size() - 1)


## Build the spatial hash. Required after the last add (load_registry does it).
func build() -> void:
	_site_cells.clear()
	_seg_cells.clear()
	_has_bounds = false
	for i in _site_ids.size():
		var o := i * 8
		var ext := absf(_sites[o + 2]) * _sites[o + 4] + absf(_sites[o + 3]) * _sites[o + 5]
		var ext2 := absf(_sites[o + 3]) * _sites[o + 4] + absf(_sites[o + 2]) * _sites[o + 5]
		_register(_site_cells, i, Rect2(_sites[o] - ext, _sites[o + 1] - ext2, ext * 2.0, ext2 * 2.0))
	for i in _segs.size() / 5:
		var o := i * 5
		var lo := Vector2(minf(_segs[o], _segs[o + 2]), minf(_segs[o + 1], _segs[o + 3])) - Vector2(_segs[o + 4], _segs[o + 4])
		var hi := Vector2(maxf(_segs[o], _segs[o + 2]), maxf(_segs[o + 1], _segs[o + 3])) + Vector2(_segs[o + 4], _segs[o + 4])
		_register(_seg_cells, i, Rect2(lo, hi - lo))


## "8 sites, 20 routes (97 segments)" for logs.
func describe() -> String:
	return "%d sites, %d routes (%d segments)" % [_site_ids.size(), _route_ids.size(), _segs.size() / 5]


## Number of site footprints / corridor segments loaded.
func site_count() -> int:
	return _site_ids.size()


func segment_count() -> int:
	return _segs.size() / 5


## True when (x, z) lies within [param margin_m] of a reserved footprint or route corridor ([param mask] picks [constant SITES],
## [constant CORRIDORS] or [constant ALL]). A negative margin shrinks the exclusion (interior only).
func is_excluded(x: float, z: float, margin_m: float = 0.0, mask: int = ALL) -> bool:
	return distance_to_nearest(x, z, margin_m + 1.0, mask) < margin_m


## 0 inside the exclusion (plus [param margin_m]), 1 farther than [param feather_m] outside it, smoothstep between: a density multiplier
## that thins the vegetation towards a clearing instead of cutting it.
func exclusion_weight(x: float, z: float, feather_m: float, margin_m: float = 0.0, mask: int = ALL) -> float:
	var d := distance_to_nearest(x, z, margin_m + feather_m, mask) - margin_m
	return smoothstep(0.0, maxf(feather_m, 0.001), d)


## Signed distance in metres to the nearest footprint edge or corridor edge (negative inside). Shapes farther than [param limit_m]
## may be skipped, in which case a value >= limit_m (or 1e9 when nothing is near) is returned.
func distance_to_nearest(x: float, z: float, limit_m: float = PAD_M, mask: int = ALL) -> float:
	if not _has_bounds:
		return 1e9
	var extra := maxf(limit_m - PAD_M, 0.0)
	if x < _bounds.position.x - extra or z < _bounds.position.y - extra or x > _bounds.end.x + extra or z > _bounds.end.y + extra:
		return 1e9
	var best := 1e9
	var c0x := floori((x - limit_m) / CELL_M)
	var c1x := floori((x + limit_m) / CELL_M)
	var c0z := floori((z - limit_m) / CELL_M)
	var c1z := floori((z + limit_m) / CELL_M)
	if limit_m <= PAD_M:
		c0x = floori(x / CELL_M)
		c1x = c0x
		c0z = floori(z / CELL_M)
		c1z = c0z
	for cz in range(c0z, c1z + 1):
		for cx in range(c0x, c1x + 1):
			var key := cx * 100003 + cz
			if mask & SITES != 0 and _site_cells.has(key):
				for si: int in (_site_cells[key] as PackedInt32Array):
					best = minf(best, _site_distance(si, x, z))
			if mask & CORRIDORS != 0 and _seg_cells.has(key):
				for gi: int in (_seg_cells[key] as PackedInt32Array):
					best = minf(best, _segment_distance(gi, x, z))
	return best


## Id of the footprint that contains (x, z) within [param margin_m], or "" (diagnostics and tests).
func site_at(x: float, z: float, margin_m: float = 0.0) -> String:
	for i in _site_ids.size():
		if _site_distance(i, x, z) < margin_m:
			return _site_ids[i]
	return ""


## True when (x, z) is wet or within [param buffer_m] of water. [param liquid_fn] is RebornWater.liquid, Callable(Vector3) -> Vector2
## (kind, level) with kind 3 = dry, 2 = lava, 1 = water; a point is wet when its kind is not 3 and [param h] (ground height) is below the
## level + 0.6, the rule the scatter already uses. The centre is tested first, then [param samples] points on a ring of [param buffer_m]
## and on a ring of half of it. With a [param streamer] each ring point is judged by its own ground height (the same rule as the centre); without
## one any liquid kind at a ring point counts, which is slightly conservative.
## Cost: up to 1 + 2 x samples liquid_fn calls (about 17 at 8 samples) of a few microseconds each: use [method shore_distance] when a water
## map image is at hand, it is one pixel read.
static func near_water(liquid_fn: Callable, x: float, z: float, h: float, buffer_m: float, streamer: TerrainStreamer = null, samples: int = 8) -> bool:
	if not liquid_fn.is_valid():
		return false
	if _wet(liquid_fn, x, z, h):
		return true
	if buffer_m <= 0.0:
		return false
	for ring in 2:
		var rr := buffer_m * (1.0 if ring == 0 else 0.5)
		for k in samples:
			var a := TAU * float(k) / float(samples)
			var px := x + cos(a) * rr
			var pz := z + sin(a) * rr
			if streamer == null:
				# no ground height for the ring point: any liquid there counts (conservative, never misses a bank)
				if int((liquid_fn.call(Vector3(px, h, pz)) as Vector2).x) != 3:
					return true
				continue
			var ph := streamer.height_at(px, pz)
			if not is_nan(ph) and _wet(liquid_fn, px, pz, ph):
				return true
	return false


## Signed shore distance in metres from the baked water map (RGBA8, G = (sd / 32) * 0.5 + 0.5, sd > 0 in water; clamped to +-32): one pixel
## read. [param rect] is RebornWater.info_rect() (origin x, z, size x, z). NAN outside the map. Land beside a river reads negative:
## [code]shore_distance(img, rect, x, z) > -buffer_m[/code] is the riverbank test.
## [codeblock]
## var img := water.info_texture().get_image()      # once
## if FoliageExclusion.shore_distance(img, water.info_rect(), x, z) > -10.0: continue
## [/codeblock]
static func shore_distance(info: Image, rect: Vector4, x: float, z: float) -> float:
	if info == null or rect.z <= 0.0 or rect.w <= 0.0:
		return NAN
	var u := (x - rect.x) / rect.z
	var v := (z - rect.y) / rect.w
	if u < 0.0 or v < 0.0 or u >= 1.0 or v >= 1.0:
		return NAN
	return (info.get_pixel(int(u * info.get_width()), int(v * info.get_height())).g * 2.0 - 1.0) * SHORE_RANGE_M


# ------------------------------------------------------------------------------------------------ internals

static func _wet(liquid_fn: Callable, x: float, z: float, h: float) -> bool:
	var lq: Vector2 = liquid_fn.call(Vector3(x, h, z))
	return int(lq.x) != 3 and h < lq.y + 0.6


static func _read_json(path: String) -> Variant:
	if not FileAccess.file_exists(path):
		return null
	return JSON.parse_string(FileAccess.get_file_as_string(path))


func _register(cells: Dictionary, idx: int, r: Rect2) -> void:
	var grown := r.grow(PAD_M)
	_bounds = grown if not _has_bounds else _bounds.merge(grown)
	_has_bounds = true
	for cz in range(floori(grown.position.y / CELL_M), floori(grown.end.y / CELL_M) + 1):
		for cx in range(floori(grown.position.x / CELL_M), floori(grown.end.x / CELL_M) + 1):
			var key := cx * 100003 + cz
			if not cells.has(key):
				cells[key] = PackedInt32Array()
			var list: PackedInt32Array = cells[key]
			list.append(idx)
			cells[key] = list


## Signed distance to site [param i]'s rectangle (negative inside).
func _site_distance(i: int, x: float, z: float) -> float:
	var o := i * 8
	var dx := x - _sites[o]
	var dz := z - _sites[o + 1]
	var u := dx * _sites[o + 2] + dz * _sites[o + 3]
	var v := -dx * _sites[o + 3] + dz * _sites[o + 2]
	var qx := absf(u) - _sites[o + 4]
	var qz := absf(v) - _sites[o + 5]
	var ox := maxf(qx, 0.0)
	var oz := maxf(qz, 0.0)
	return sqrt(ox * ox + oz * oz) + minf(maxf(qx, qz), 0.0)


## Distance to segment [param i] minus its half width (negative inside the corridor).
func _segment_distance(i: int, x: float, z: float) -> float:
	var o := i * 5
	var ax := _segs[o]
	var az := _segs[o + 1]
	var bx := _segs[o + 2] - ax
	var bz := _segs[o + 3] - az
	var px := x - ax
	var pz := z - az
	var l2 := bx * bx + bz * bz
	var t := 0.0 if l2 <= 0.0001 else clampf((px * bx + pz * bz) / l2, 0.0, 1.0)
	var ex := px - bx * t
	var ez := pz - bz * t
	return sqrt(ex * ex + ez * ez) - _segs[o + 4]
