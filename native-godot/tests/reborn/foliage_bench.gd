extends SceneTree
## Foliage benchmark harness: a repeatable camera route through Le-Wahi, per-frame measurements, three fixed screenshots.
##
## Run (desktop, software GL; ms from a software rasteriser are NOT mobile numbers, draws/primitives/objects/instances are exact):
## [codeblock]
## xvfb-run -a -s "-screen 0 1280x720x24" godot --path native-godot/game --rendering-method gl_compatibility \
##     --resolution 1280x720 --fixed-fps 30 --script ../tests/reborn/foliage_bench.gd -- \
##     --route=le_all --frames=240 --out=fol0_base_r1 [--shots] [--foliage=cell_m=64,lod_fade=dither] [--only=zzz]
## [/codeblock]
## Arguments after [code]--[/code]:
## [br][code]--route=le_walk|le_canopy|le_aerial|le_all|none[/code] ground (1.8 m) walk, canopy (27 m) flight, aerial (220 m) arc; a comma list
## such as [code]le_walk,le_aerial[/code] runs those routes in one process (one cold load). [code]none[/code] = shots only.
## [br][code]--frames=N[/code] measured frames per route (default 240); the camera speed is route length / N, constant.
## [code]--frames-le_aerial=40[/code] overrides one route.
## [br][code]--settle=flush|natural[/code] how the scatter is filled before a route: [code]flush[/code] (default) loads the terrain synchronously,
## then times one [code]scatter.flush()[/code] (build CPU cost, deterministic); [code]natural[/code] lets the one-job-per-frame streaming run until the
## queues are empty (thousands of frames at Le-Wahi: only for a streaming-latency study).
## [br][code]--outroot=/abs/dir/[/code] write [code]<outroot>/<tag>/[/code] instead of production/qa/evidence/reborn/<tag>/ (baseline worktree runs).
## [br][code]--warm=N[/code] frames rendered after the streaming settled and before a route is measured (default 30).
## [br][code]--out=tag[/code] output folder production/qa/evidence/reborn/tag/ and screenshot suffix.
## [br][code]--foliage=k=v,k=v[/code] FoliageConfig.parse flags, applied only if res://reborn/foliage_config.gd exists.
## [br][code]--only=a,b[/code] the scatter's only_prefixes filter ([code]--only=zzz[/code] = idle scene without foliage).
## [br][code]--shots[/code] after the routes, three PNGs ground_/canopy_/aerial_ plus the draws/primitives of those still views.
## [br][code]--progress=N[/code] print a status line every N frames (default 30, 0 = quiet).
## [br][code]--load-max=N[/code] cap, in frames, on every streaming settle (default 2000).
##
## The simulated clock is fixed: [code]--fixed-fps 30[/code] makes every [code]_process(delta)[/code], the scatter's streaming timers and
## the shaders' TIME advance 1/30 s per rendered frame, and the route is indexed by frame number, never by wall time, so route, streaming
## order and animation are identical run to run whatever the real frame time. The harness records the deltas it saw ([code]clock[/code]
## in summary.json) and warns when the flag is missing. Outputs: frames.csv (one row per frame), summary.json, optional PNGs.
## For pixel-comparable stills across builds use [code]--route=none --shots[/code]: its frame sequence is fixed, so shader TIME matches.

const TerrainStreamerRef := preload("res://reborn/terrain/terrain_streamer.gd")
const RebornScatterRef := preload("res://reborn/terrain/scatter.gd")
const RebornWaterRef := preload("res://reborn/water/water_system.gd")
const CFG_PATH := "res://reborn/foliage_config.gd"
const SIM_DT := 1.0 / 30.0
const STABLE_FRAMES := 20          ## consecutive frames with every streaming queue empty = settled (> the scatter's 18-frame refresh)
const SPIKE_FACTOR := 3.0          ## a frame longer than this x the rolling median is a streaming spike
const SPIKE_WINDOW := 30
const ROUTE_NAMES: Array[String] = ["le_walk", "le_canopy", "le_aerial"]

## Ground corridor through Le-Wahi: forest floor past the Ceiba at (-207.6, 1019.4) (the le_buttress camera is the third point) to the
## lake bank at about (-193, 1002). All points are land (checked against the water map).
const WALK_CTRL := [Vector2(-258.0, 1048.0), Vector2(-240.0, 1030.0), Vector2(-221.7, 1014.3), Vector2(-212.0, 1008.0),
	Vector2(-202.0, 1005.0), Vector2(-193.0, 1002.0), Vector2(-186.0, 996.0)]
const AERIAL_CENTER := Vector2(-213.0, 1042.0)
const AERIAL_RADIUS := 560.0
const GROUND_EYE := 1.8
const CANOPY_EYE := 27.0
const AERIAL_EYE := 220.0
## Fixed still cameras: [target x, target z, bearing deg (0 = east, 90 = south), distance m, eye height above ground m, look height above target ground m]
## (the same convention as GROUND in terrain_render.gd; "ground" is its le_buttress, "aerial" its le_aerial).
const SHOT_VIEWS := {
	"ground": [-207.6, 1019.4, 200.0, 15.0, 1.8, 4.0],
	"canopy": [-207.6, 1019.4, 200.0, 30.0, 27.0, 18.0],
	"aerial": [-213.0, 1042.0, -70.0, 560.0, 230.0, 0.0],
}

class ClockProbe extends Node:
	## Records the [code]delta[/code] values the engine hands to [code]_process[/code]. Godot's timer sync needs about 7 frames to settle
	## on exactly 1/30 s under --fixed-fps, so the first 12 frames are kept apart ([member first]) and not judged.
	const SKIP := 12
	var first: Array = []
	var dmin := 1.0e9
	var dmax := 0.0
	var frames := 0
	var bad := 0
	func _process(delta: float) -> void:
		frames += 1
		if frames <= SKIP:
			first.append(snappedf(delta, 0.00001))
			return
		dmin = minf(dmin, delta)
		dmax = maxf(dmax, delta)
		if absf(delta - 1.0 / 30.0) > 1.0e-4:
			bad += 1

var _args: Dictionary = {}
var _route := "le_all"
var _route_list: Array[String] = []
var _frames := 240
var _frames_of: Dictionary = {}
var _settle_mode := "flush"
var _warm := 30
var _load_max := 2000
var _tag := "fol_bench"
var _out_dir := ""
var _want_shots := false
var _cfg_text := ""
var _cfg_note := ""

var terrain: TerrainStreamer
var water: RebornWater
var scatter: RebornScatter
var _cam: Camera3D
var _clock: ClockProbe
var _routes: Dictionary = {}
var _rows: Array[Dictionary] = []
var _stat_cols: PackedStringArray = PackedStringArray()
var _last_t := 0
var _t0 := 0
var _rss_kb := 0.0
var _rss_peak_kb := 0.0
var _load: Dictionary = {}
var _settles: Dictionary = {}
var _shots: Dictionary = {}
var _idx := 0
var _progress := 30            ## print a progress line every N frames (--progress=N, 0 = quiet)


func _init() -> void:
	_parse_args()
	_build_world()
	_make_routes()
	await process_frame
	_last_t = Time.get_ticks_usec()
	_t0 = _last_t
	if _route_list.is_empty():
		await _capture_shots()
	else:
		await _run_routes()
		if _want_shots:
			await _capture_shots()
	_write_outputs()
	quit()


# ------------------------------------------------------------------------------------------------ setup
func _parse_args() -> void:
	for a: String in OS.get_cmdline_user_args():
		if a.begins_with("--"):
			var kv: PackedStringArray = a.substr(2).split("=", true, 1)
			_args[kv[0]] = kv[1] if kv.size() > 1 else "1"
	_route = String(_args.get("route", "le_all"))
	_frames = maxi(int(_args.get("frames", 240)), 2)
	for rn: String in ROUTE_NAMES:
		_frames_of[rn] = maxi(int(_args.get("frames-" + rn, _frames)), 2)
	_settle_mode = String(_args.get("settle", "flush"))
	_warm = maxi(int(_args.get("warm", 30)), 0)
	_load_max = maxi(int(_args.get("load-max", 2000)), 60)
	_tag = String(_args.get("out", "fol_bench"))
	_progress = maxi(int(_args.get("progress", 30)), 0)
	_want_shots = _args.has("shots")
	if _args.has("outroot"):
		_out_dir = String(_args["outroot"]).path_join(_tag) + "/"
	else:
		_out_dir = ProjectSettings.globalize_path("res://").path_join("../../production/qa/evidence/reborn/" + _tag + "/").simplify_path() + "/"
	DirAccess.make_dir_recursive_absolute(_out_dir)
	if _route == "le_all":
		_route_list.append_array(ROUTE_NAMES)
	elif _route != "none":
		for part: String in _route.split(",", false):
			if not ROUTE_NAMES.has(part):
				push_error("foliage_bench: unknown route '%s' in --route=%s" % [part, _route])
				quit(2)
			else:
				_route_list.append(part)
	if _settle_mode != "flush" and _settle_mode != "natural":
		push_error("foliage_bench: --settle must be flush or natural")
		quit(2)


func _build_world() -> void:
	var env := Environment.new()
	var sky := Sky.new()
	var sm := ProceduralSkyMaterial.new()
	sm.sky_top_color = Color(0.17, 0.34, 0.66)
	sm.sky_horizon_color = Color(0.72, 0.76, 0.82)
	sm.ground_horizon_color = Color(0.70, 0.70, 0.72)
	sm.ground_bottom_color = Color(0.36, 0.30, 0.24)
	sky.sky_material = sm
	env.sky = sky
	env.background_mode = Environment.BG_SKY
	env.ambient_light_source = Environment.AMBIENT_SOURCE_SKY
	env.ambient_light_energy = 0.75
	env.tonemap_mode = Environment.TONE_MAPPER_FILMIC
	env.tonemap_exposure = 0.82
	env.fog_enabled = true
	env.fog_light_color = Color(0.72, 0.76, 0.82)
	env.fog_density = 0.0001
	env.fog_sky_affect = 0.35
	var we := WorldEnvironment.new()
	we.environment = env
	root.add_child(we)
	var sun := DirectionalLight3D.new()
	sun.rotation_degrees = Vector3(-34, -40, 0)
	sun.light_energy = 1.4
	sun.light_color = Color(1.0, 0.91, 0.78)
	root.add_child(sun)
	_clock = ClockProbe.new()
	root.add_child(_clock)

	terrain = TerrainStreamerRef.new()
	root.add_child(terrain)
	water = RebornWaterRef.new()
	root.add_child(water)
	scatter = RebornScatterRef.new()
	if _args.has("only"):
		scatter.only_prefixes = PackedStringArray(String(_args["only"]).split(",", false))
	scatter.liquid_fn = Callable(water, "liquid")
	_apply_foliage_flags()   # before the scatter enters the tree: materials and tiers read the config while they build
	root.add_child(scatter)
	scatter.attach(terrain)

	_cam = Camera3D.new()
	_cam.far = 250000.0
	_cam.near = 0.3
	_cam.fov = 60
	root.add_child(_cam)


## Applies --foliage=k=v,... when the flag system exists in this checkout; tolerates its absence (the clean baseline has none).
func _apply_foliage_flags() -> void:
	var want := String(_args.get("foliage", ""))
	if not ResourceLoader.exists(CFG_PATH):
		_cfg_text = "n/a"
		_cfg_note = "no foliage_config.gd in this checkout (flag system absent)" + ((" ; --foliage ignored: " + want) if want != "" else "")
		return
	var scr: Script = load(CFG_PATH) as Script
	if scr == null:
		_cfg_text = "n/a"
		_cfg_note = "foliage_config.gd exists but failed to load (parse error?)"
		push_warning("foliage_bench: " + _cfg_note)
		return
	var cfg: Variant = scr.call("parse", want)
	if cfg == null:
		_cfg_text = "n/a"
		_cfg_note = "FoliageConfig.parse returned null"
		return
	_cfg_text = String((cfg as Object).call("describe")) if (cfg as Object).has_method("describe") else want
	if "problems" in (cfg as Object) and not (cfg as Object).get("problems").is_empty():
		_cfg_note = "flag problems: " + ", ".join((cfg as Object).get("problems"))
	if "cfg" in scatter:
		scatter.set("cfg", cfg)
	else:
		_cfg_note += " (scatter has no cfg property: flags parsed but not applied)"


func _make_routes() -> void:
	var walk := _spline(PackedVector2Array(WALK_CTRL))
	_routes["le_walk"] = {"poly": walk, "eye": GROUND_EYE, "ahead": 14.0, "dy": 0.2}
	_routes["le_canopy"] = {"poly": walk, "eye": CANOPY_EYE, "ahead": 40.0, "dy": -8.0}
	var arc := PackedVector2Array()
	var deg := -90.0
	while deg <= -50.0 + 0.001:
		arc.append(AERIAL_CENTER + Vector2(cos(deg_to_rad(deg)), sin(deg_to_rad(deg))) * AERIAL_RADIUS)
		deg += 10.0
	_routes["le_aerial"] = {"poly": _spline(arc), "eye": AERIAL_EYE, "ahead": 0.0, "dy": 0.0, "fixed_look": AERIAL_CENTER}
	for rn: String in ROUTE_NAMES:
		var r: Dictionary = _routes[rn]
		var cum := _cumulative(r["poly"] as PackedVector2Array)
		r["cum"] = cum
		r["len"] = cum[cum.size() - 1]


## Uniform Catmull-Rom through [param ctrl], 12 samples per span (a dense polyline; the camera moves along it at constant arc-length speed).
static func _spline(ctrl: PackedVector2Array) -> PackedVector2Array:
	var out := PackedVector2Array()
	var n := ctrl.size()
	for i in n - 1:
		var p0: Vector2 = ctrl[maxi(i - 1, 0)]
		var p1: Vector2 = ctrl[i]
		var p2: Vector2 = ctrl[i + 1]
		var p3: Vector2 = ctrl[mini(i + 2, n - 1)]
		for s in 12:
			var t := float(s) / 12.0
			out.append(0.5 * ((2.0 * p1) + (p2 - p0) * t + (2.0 * p0 - 5.0 * p1 + 4.0 * p2 - p3) * t * t + (3.0 * p1 - p0 - 3.0 * p2 + p3) * t * t * t))
	out.append(ctrl[n - 1])
	return out


static func _cumulative(poly: PackedVector2Array) -> PackedFloat64Array:
	var cum := PackedFloat64Array()
	var acc := 0.0
	cum.append(0.0)
	for i in range(1, poly.size()):
		acc += poly[i].distance_to(poly[i - 1])
		cum.append(acc)
	return cum


## Point at arc length [param s] along the polyline; beyond the end it continues along the last segment.
static func _point_at(poly: PackedVector2Array, cum: PackedFloat64Array, s: float) -> Vector2:
	if s <= 0.0:
		return poly[0]
	var total: float = cum[cum.size() - 1]
	if s >= total:
		var dir := (poly[poly.size() - 1] - poly[poly.size() - 2]).normalized()
		return poly[poly.size() - 1] + dir * (s - total)
	var i := clampi(cum.bsearch(s) - 1, 0, poly.size() - 2)
	var seg: float = cum[i + 1] - cum[i]
	return poly[i].lerp(poly[i + 1], 0.0 if seg <= 0.0 else (s - cum[i]) / seg)


func _ground(x: float, z: float) -> float:
	var h := terrain.height_at(x, z)
	return 0.0 if is_nan(h) else maxf(h, 0.0)


## Camera [position, look-at] at arc length [param s] of route [param rn].
func _route_pose(rn: String, s: float) -> Array[Vector3]:
	var r: Dictionary = _routes[rn]
	var poly: PackedVector2Array = r["poly"]
	var cum: PackedFloat64Array = r["cum"]
	var p := _point_at(poly, cum, s)
	var pos := Vector3(p.x, _ground(p.x, p.y) + float(r["eye"]), p.y)
	var look := Vector3.ZERO
	if r.has("fixed_look"):
		var c: Vector2 = r["fixed_look"]
		look = Vector3(c.x, _ground(c.x, c.y), c.y)
	else:
		var q := _point_at(poly, cum, s + float(r["ahead"]))
		look = Vector3(q.x, _ground(q.x, q.y) + float(r["eye"]) + float(r["dy"]), q.y)
	var out: Array[Vector3] = [pos, look]
	return out


## Fixed still camera from a SHOT_VIEWS tuple; loads the terrain around it first (like terrain_render.gd) so heights are exact.
func _shot_pose(view: String) -> Array[Vector3]:
	var g: Array = SHOT_VIEWS[view]
	var t := Vector3(g[0], 0.0, g[1])
	var a := deg_to_rad(float(g[2]))
	terrain.load_now(t, 700.0)
	var pos := t + Vector3(cos(a), 0.0, sin(a)) * float(g[3])
	terrain.load_now(pos, 700.0)
	pos.y = _ground(pos.x, pos.z) + float(g[4])
	var look := Vector3(t.x, terrain.height_at(t.x, t.z) + float(g[5]), t.z)
	var out: Array[Vector3] = [pos, look]
	return out


# ------------------------------------------------------------------------------------------------ run
func _run_routes() -> void:
	var cold := true
	for rn: String in _route_list:
		var r: Dictionary = _routes[rn]
		var start := _route_pose(rn, 0.0)
		await _settle(rn, start, cold)
		cold = false
		for _w in _warm:
			await _frame("warm_" + rn, start[0], start[1])
		var length: float = r["len"]
		var n: int = _frames_of[rn]
		for i in n:
			var pose := _route_pose(rn, length * float(i) / float(n - 1))
			await _frame(rn, pose[0], pose[1])


## Fills the scatter for the camera at [param pose] and waits until every streaming queue has been empty for STABLE_FRAMES frames.
## The first call is the cold load. Mode flush: terrain loaded synchronously around the camera, then ONE timed scatter.flush()
## (the build cost of everything in range, with the scatter's own stats before/after); mode natural: streaming only.
func _settle(rn: String, pose: Array[Vector3], cold: bool) -> void:
	var seg := "load" if cold else "settle_" + rn
	var t_start := Time.get_ticks_usec()
	var frames := 0
	var d: Dictionary = {"mode": _settle_mode}
	if _settle_mode == "flush":
		terrain.load_now(pose[0], terrain.load_radius)
		d["terrain_ms"] = snappedf(float(Time.get_ticks_usec() - t_start) / 1000.0, 0.1)
		for _i in 3:   # the streamer's own bookkeeping (LOD, collision) and the scatter's first refresh run
			await _frame(seg, pose[0], pose[1])
			frames += 1
		var inst0 := scatter.instance_count()
		var chunks0 := scatter.chunk_count()
		var tf := Time.get_ticks_usec()
		scatter.flush()
		d["flush_ms"] = snappedf(float(Time.get_ticks_usec() - tf) / 1000.0, 0.1)
		d["flush_instances"] = scatter.instance_count() - inst0
		d["flush_chunks"] = scatter.chunk_count() - chunks0
		if scatter.has_method("stats"):
			var st: Variant = scatter.call("stats")
			if st is Dictionary:
				d["scatter_stats"] = (st as Dictionary).duplicate()
		await _frame("flush_" + rn, pose[0], pose[1])   # first draw of the new content: buffer upload, shader compile
		frames += 1
	var run := 0
	var run_t := Time.get_ticks_usec()
	var run_frames := frames
	var capped := false
	while true:
		await _frame(seg, pose[0], pose[1])
		frames += 1
		var idle := scatter.pending() == 0 and terrain.pending_count() == 0 and terrain.resident_count() > 0 and frames >= 8
		if idle:
			if run == 0:
				run_t = Time.get_ticks_usec()
				run_frames = frames
			run += 1
		else:
			run = 0
		if run >= STABLE_FRAMES:
			break
		if frames >= _load_max:
			capped = true
			run_t = Time.get_ticks_usec()
			run_frames = frames
			break
	d["ms"] = snappedf(float(run_t - t_start) / 1000.0, 0.1)
	d["frames"] = run_frames
	d["capped"] = capped
	d["instances"] = scatter.instance_count()
	d["chunks"] = scatter.chunk_count()
	if cold:
		_load = d
	else:
		_settles[rn] = d


## One rendered frame at the given camera. The measurement taken after the next frame begins belongs to THIS frame:
## wall time between the two frame starts, and the renderer's per-frame counters of the frame just drawn.
func _frame(seg: String, pos: Vector3, look: Vector3) -> void:
	_cam.position = pos
	_cam.look_at(look, Vector3.UP)
	terrain.focus = pos
	water.focus = pos
	await process_frame
	var now := Time.get_ticks_usec()
	var dt_ms := float(now - _last_t) / 1000.0
	_last_t = now
	var row: Dictionary = {
		"i": _idx, "seg": seg, "sim_t": snappedf(float(_idx) * SIM_DT, 0.001), "ms": snappedf(dt_ms, 0.001),
		"draws": RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_TOTAL_DRAW_CALLS_IN_FRAME),
		"prims": RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_TOTAL_PRIMITIVES_IN_FRAME),
		"objs": RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_TOTAL_OBJECTS_IN_FRAME),
		"mem_static_mb": snappedf(Performance.get_monitor(Performance.MEMORY_STATIC) / 1048576.0, 0.01),
		"mem_tex_mb": snappedf(Performance.get_monitor(Performance.RENDER_TEXTURE_MEM_USED) / 1048576.0, 0.01),
		"mem_buf_mb": snappedf(Performance.get_monitor(Performance.RENDER_BUFFER_MEM_USED) / 1048576.0, 0.01),
		"mem_vid_mb": snappedf(Performance.get_monitor(Performance.RENDER_VIDEO_MEM_USED) / 1048576.0, 0.01),
		"rss_mb": snappedf(_read_rss_kb() / 1024.0, 0.1),
		"inst": scatter.instance_count(), "chunks": scatter.chunk_count(), "pend": scatter.pending(),
		"tpend": terrain.pending_count(), "sectors": terrain.resident_count(),
		"x": snappedf(pos.x, 0.01), "y": snappedf(pos.y, 0.01), "z": snappedf(pos.z, 0.01),
	}
	if scatter.has_method("stats"):
		var st: Variant = scatter.call("stats")
		if st is Dictionary:
			for k: Variant in (st as Dictionary):
				var v: Variant = (st as Dictionary)[k]
				if v is int or v is float:
					row["s_" + String(k)] = v
					if not _stat_cols.has("s_" + String(k)):
						_stat_cols.append("s_" + String(k))
	_rows.append(row)
	_idx += 1
	if _progress > 0 and _idx % _progress == 0:
		print("foliage_bench: frame %d seg=%s ms=%.1f draws=%d prims=%d inst=%d pend=%d tpend=%d sectors=%d" % [
			_idx, seg, dt_ms, row["draws"], row["prims"], row["inst"], row["pend"], row["tpend"], row["sectors"]])


## VmRSS in kB from /proc/self/status, refreshed every 10th frame (a file read per frame would be noise); Linux only, else 0.
## (FileAccess.get_file_as_string returns "" for /proc files because their reported length is 0, so the file is read line by line.)
func _read_rss_kb() -> float:
	if _idx % 10 == 0:
		var f := FileAccess.open("/proc/self/status", FileAccess.READ)
		if f != null:
			while not f.eof_reached():
				var line := f.get_line()
				if line.begins_with("VmRSS:"):
					_rss_kb = float(line.substr(6).strip_edges().split(" ")[0])
					_rss_peak_kb = maxf(_rss_peak_kb, _rss_kb)
					break
	return _rss_kb


## Screenshots at the three fixed cameras after a synchronous build (scatter.flush), plus the exact counters of those still views.
func _capture_shots() -> void:
	for view: String in ["ground", "canopy", "aerial"]:
		var pose := _shot_pose(view)
		_cam.position = pose[0]
		_cam.look_at(pose[1], Vector3.UP)
		terrain.focus = pose[0]
		water.focus = pose[0]
		for _i in 4:
			await process_frame
		scatter.flush()
		for _i in 3:
			await process_frame
		var img := root.get_texture().get_image()
		var file := "%s_%s.png" % [view, _tag]
		img.save_png(_out_dir + file)
		_shots[view] = {
			"file": file, "size": [img.get_width(), img.get_height()], "cam": [snappedf(pose[0].x, 0.01), snappedf(pose[0].y, 0.01), snappedf(pose[0].z, 0.01)],
			"draws": RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_TOTAL_DRAW_CALLS_IN_FRAME),
			"prims": RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_TOTAL_PRIMITIVES_IN_FRAME),
			"objs": RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_TOTAL_OBJECTS_IN_FRAME),
			"inst": scatter.instance_count(), "chunks": scatter.chunk_count(),
		}


# ------------------------------------------------------------------------------------------------ results
static func _pct(sorted_vals: PackedFloat64Array, q: float) -> float:
	if sorted_vals.is_empty():
		return 0.0
	return sorted_vals[clampi(int(ceil(q * float(sorted_vals.size()))) - 1, 0, sorted_vals.size() - 1)]


static func _dist(vals: PackedFloat64Array) -> Dictionary:
	if vals.is_empty():
		return {}
	var s := vals.duplicate()
	s.sort()
	var sum := 0.0
	for v: float in vals:
		sum += v
	return {"min": snappedf(s[0], 0.001), "mean": snappedf(sum / float(vals.size()), 0.001), "p50": snappedf(_pct(s, 0.50), 0.001),
		"p90": snappedf(_pct(s, 0.90), 0.001), "p95": snappedf(_pct(s, 0.95), 0.001), "p99": snappedf(_pct(s, 0.99), 0.001), "max": snappedf(s[s.size() - 1], 0.001)}


func _aggregate(rows: Array[Dictionary]) -> Dictionary:
	var ms := PackedFloat64Array()
	var draws := PackedFloat64Array()
	var prims := PackedFloat64Array()
	var objs := PackedFloat64Array()
	var mem := {"mem_static_mb": 0.0, "mem_tex_mb": 0.0, "mem_buf_mb": 0.0, "mem_vid_mb": 0.0, "rss_mb": 0.0}
	var inst_max := 0
	var chunks_max := 0
	for r: Dictionary in rows:
		ms.append(float(r["ms"]))
		draws.append(float(r["draws"]))
		prims.append(float(r["prims"]))
		objs.append(float(r["objs"]))
		for k: String in mem:
			mem[k] = maxf(float(mem[k]), float(r[k]))
		inst_max = maxi(inst_max, int(r["inst"]))
		chunks_max = maxi(chunks_max, int(r["chunks"]))
	var spikes := _spikes(rows)
	return {"frames": rows.size(), "ms": _dist(ms), "draws": _dist(draws), "prims": _dist(prims), "objs": _dist(objs),
		"peak_mb": mem, "scatter_instances_max": inst_max, "chunks_max": chunks_max, "spike_count": spikes.size(), "spikes": spikes.slice(0, 40)}


## Frames longer than SPIKE_FACTOR x the median of the preceding SPIKE_WINDOW frames of the same route (needs 10 frames of history).
func _spikes(rows: Array[Dictionary]) -> Array:
	var out: Array = []
	for i in rows.size():
		if i < 10:
			continue
		var win := PackedFloat64Array()
		for j in range(maxi(0, i - SPIKE_WINDOW), i):
			win.append(float(rows[j]["ms"]))
		win.sort()
		var med := _pct(win, 0.5)
		var cur := float(rows[i]["ms"])
		if med > 0.0 and cur > SPIKE_FACTOR * med:
			var r: Dictionary = rows[i]
			out.append({"frame": int(r["i"]), "seg": r["seg"], "ms": cur, "median_ms": snappedf(med, 0.001), "pos": [r["x"], r["y"], r["z"]], "pend": r["pend"], "tpend": r["tpend"]})
	return out


func _write_outputs() -> void:
	var by_route: Dictionary = {}
	var all_rows: Array[Dictionary] = []
	for rn: String in ROUTE_NAMES:
		var rows: Array[Dictionary] = []
		for r: Dictionary in _rows:
			if r["seg"] == rn:
				rows.append(r)
		if not rows.is_empty():
			by_route[rn] = _aggregate(rows)
			all_rows.append_array(rows)
	# peak over every recorded frame, load and settle included
	var peak := {"mem_static_mb": 0.0, "mem_tex_mb": 0.0, "mem_buf_mb": 0.0, "mem_vid_mb": 0.0, "rss_mb": 0.0}
	var inst_peak := 0
	for r: Dictionary in _rows:
		for k: String in peak:
			peak[k] = maxf(float(peak[k]), float(r[k]))
		inst_peak = maxi(inst_peak, int(r["inst"]))
	var clock_ok := _clock.frames > ClockProbe.SKIP and _clock.bad == 0
	if not clock_ok and not _rows.is_empty():
		push_warning("foliage_bench: the simulated clock is not fixed at 1/30 s (delta %.5f..%.5f, %d frames off); run godot with --fixed-fps 30" % [_clock.dmin, _clock.dmax, _clock.bad])
	var summary := {
		"tag": _tag, "route": _route, "frames_per_route": _frames_of, "warm_frames": _warm, "settle_mode": _settle_mode, "only": String(_args.get("only", "")),
		"foliage_args": String(_args.get("foliage", "")), "foliage_cfg": _cfg_text, "foliage_note": _cfg_note,
		"engine": Engine.get_version_info()["string"], "renderer": String(ProjectSettings.get_setting("rendering/renderer/rendering_method")),
		"adapter": RenderingServer.get_video_adapter_name(), "resolution": [root.size.x, root.size.y],
		"label": "desktop software GL under Xvfb, not a mobile number",
		"clock": {"delta_min": snappedf(_clock.dmin, 0.000001), "delta_max": snappedf(_clock.dmax, 0.000001), "frames_off_1_30": _clock.bad, "startup_deltas": _clock.first, "fixed_1_30": clock_ok},
		"route_lengths_m": {},
		"load": _load, "settle": _settles,
		"headline": {}, "routes": by_route, "all": _aggregate(all_rows) if not all_rows.is_empty() else {},
		"peak_mb": peak, "scatter_instances_peak": inst_peak, "rss_peak_mb": snappedf(_rss_peak_kb / 1024.0, 0.1),
		"scatter_stats": (scatter.call("stats") as Dictionary).duplicate() if scatter.has_method("stats") else {},
		"wall_total_s": snappedf(float(Time.get_ticks_usec() - _t0) / 1.0e6, 0.1), "shots": _shots,
	}
	for rn: String in ROUTE_NAMES:
		(summary["route_lengths_m"] as Dictionary)[rn] = snappedf(float((_routes[rn] as Dictionary)["len"]), 0.1)
	if not all_rows.is_empty():
		var a: Dictionary = summary["all"]
		summary["headline"] = {
			"p50_ms": a["ms"]["p50"], "p90_ms": a["ms"]["p90"], "p95_ms": a["ms"]["p95"], "p99_ms": a["ms"]["p99"], "max_ms": a["ms"]["max"],
			"draws_mean": a["draws"]["mean"], "draws_max": a["draws"]["max"], "prims_mean": a["prims"]["mean"], "prims_max": a["prims"]["max"],
			"peak_static_mb": peak["mem_static_mb"], "peak_tex_mb": peak["mem_tex_mb"], "peak_buf_mb": peak["mem_buf_mb"], "peak_rss_mb": summary["rss_peak_mb"],
			"spikes": a["spike_count"], "load_ms": _load.get("ms", 0.0), "scatter_instances": inst_peak,
		}
	var f := FileAccess.open(_out_dir + "summary.json", FileAccess.WRITE)
	f.store_string(JSON.stringify(summary, "\t"))
	f.close()
	_write_csv()
	print("foliage_bench: wrote ", _out_dir, " frames=", _rows.size(), " headline=", JSON.stringify(summary["headline"]))


func _write_csv() -> void:
	if _rows.is_empty():
		return
	var cols: PackedStringArray = PackedStringArray(["i", "seg", "sim_t", "ms", "draws", "prims", "objs", "mem_static_mb", "mem_tex_mb", "mem_buf_mb",
		"mem_vid_mb", "rss_mb", "inst", "chunks", "pend", "tpend", "sectors", "x", "y", "z"])
	cols.append_array(_stat_cols)
	var lines := PackedStringArray()
	lines.append(",".join(cols))
	for r: Dictionary in _rows:
		var cells := PackedStringArray()
		for c: String in cols:
			cells.append(str(r.get(c, "")))
		lines.append(",".join(cells))
	var f := FileAccess.open(_out_dir + "frames.csv", FileAccess.WRITE)
	f.store_string("\n".join(lines) + "\n")
	f.close()
