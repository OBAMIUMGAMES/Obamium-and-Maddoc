class_name RebornBench
extends Node
## Controlled benchmark runner for MATA NUI REBORN. Every step is: (optionally travel to a site) -> set the diagnostic switches and
## the internal-resolution preset -> warm until streaming has settled -> measure a fixed camera path -> record one row.
##
## Repeatability: the camera path is indexed by FRAME, not by time. The hero stands still (invulnerable) and the camera makes one full
## orbit every ORBIT_FRAMES rendered frames, so every step samples the same 36 views whatever the frame rate. A step ends on a whole
## number of orbits and after at least MIN_SECONDS (long enough to average vsync quantisation at high frame rates). The "walk" route
## instead holds the stick forward for WALK_SECONDS to exercise streaming under motion.
##
## Honest limits: frame times are wall-clock intervals (include vsync waits); GPU/render-thread times are n/a (-1) where the driver
## has no timestamp queries; the settle flag says whether streaming had finished when measuring began (it is not forced).
##
## Results are exported as CSV and JSON: written to user://bench/, offered to Downloads, copied to the clipboard (the owner pastes
## them into the chat), and printed line by line as "BENCH_ROW ..." for adb logcat.

const ORBIT_FRAMES := 36
const MIN_SECONDS := 6.0
const MAX_SECONDS := 60.0
const WALK_SECONDS := 30.0
const WARM_MIN := 2.5
const WARM_MAX := 45.0
const WARM_FRAMES := 4
const SUITES: Array[String] = ["sites", "resolution", "isolate", "buildup", "route", "full"]
## Sites used by the resolution sweep and the route: Lake of Fire rim (Ta), Motara dunes (Po), Lake Kanae shore (Le), Ko valley.
const KEY_SITES: Array[int] = [0, 4, 6, 9]
## Order in which the incremental benchmark adds subsystems to an empty world.
const BUILD_ORDER: Array[Array] = [
	["terrain_geo", "terrain_far"], ["terrain_mat"], ["atmos"], ["water_sea"], ["water_flow"], ["lava"], ["lights"], ["mists"],
	["shadows"], ["veg"], ["veg_mat"], ["veg_wind"], ["hero"], ["enemies", "ai"], ["physics"], ["post"]]

var game: Node3D
var running := false
var suite := ""
var steps: Array = []
var index := 0
var rows: Array = []
var status := "idle"
var last_export := ""            ## where the last run's files went, or why they did not
var run_id := ""

var _phase := 0                  ## 0 setup, 1 warm, 2 measure
var _t := 0.0
var _warm_frames := 0
var _frames := PackedFloat32Array()
var _sum := {}
var _yaw0 := 0.0
var _settled := false
var _settle_s := 0.0
var _after_travel := false
var _saved_preset := 1
var _saved_perf := false
var _stopped := false


func setup(g: Node3D) -> void:
	game = g
	process_mode = Node.PROCESS_MODE_ALWAYS


## Number of steps in the current/last run and the index being measured (for the progress bar).
func progress() -> float:
	return 0.0 if steps.is_empty() else float(index) / float(steps.size())


## Build the step list for [param name] ("sites", "resolution", "isolate", "buildup", "route", "full") from the current site.
func build_steps(name: String, at_site := -1) -> Array:
	var out: Array = []
	var here: int = game.site if at_site < 0 else at_site
	var cur: int = game.render_preset
	match name:
		"sites":
			for s in game.SITES.size():
				out.append(make_step("sites", game.SITES[s][0], s, cur, [], null, "sweep"))
		"resolution":
			for s in KEY_SITES:
				for p in RebornRenderScale.PRESET_MP.size():
					out.append(make_step("resolution", "%s @ %.2f MP" % [game.SITES[s][0], RebornRenderScale.PRESET_MP[p]], s, p, [], null, "sweep"))
		"isolate":
			out.append(make_step("isolate", "baseline (all on)", here, cur, [], null, "sweep"))
			for k in RebornDiag.KEYS:
				out.append(make_step("isolate", "no " + String(RebornDiag.LABELS[k]), here, cur, [k], null, "sweep"))
			out.append(make_step("isolate", "terrain flat + no lights", here, cur, ["terrain_mat", "lights"], null, "sweep"))
			out.append(make_step("isolate", "no vegetation + no terrain material", here, cur, ["veg", "terrain_mat"], null, "sweep"))
			out.append(make_step("isolate", "everything off (sky only)", here, cur, RebornDiag.KEYS.duplicate(), null, "sweep"))
		"buildup":
			var acc: Array = []
			out.append(make_step("buildup", "empty world (sky + hero off)", here, cur, [], acc.duplicate(), "sweep"))
			for group in BUILD_ORDER:
				acc.append_array(group)
				out.append(make_step("buildup", "+ " + ", ".join(PackedStringArray(group)), here, cur, [], acc.duplicate(), "sweep"))
		"route":
			for s in KEY_SITES:
				out.append(make_step("route", "walk from " + String(game.SITES[s][0]), s, cur, [], null, "walk"))
		"full":
			out.append_array(build_steps("sites"))
			out.append_array(build_steps("resolution"))
			for s in [0, 6]:
				out.append_array(build_steps("isolate", s))
			out.append_array(build_steps("buildup", 0))
			out.append_array(build_steps("route"))
	return out


func make_step(suite_name: String, label: String, site: int, preset: int, off: Array, on_only: Variant, route: String) -> Dictionary:
	return {"suite": suite_name, "label": label, "site": site, "preset": preset, "off": off, "on_only": on_only, "route": route}


## Begin a suite. The hero is made invulnerable and stands still; the diagnostic panel and the PERF overlay are closed so they do not
## add to the frame.
func start(name: String, custom_steps: Array = []) -> void:
	if running:
		return
	steps = custom_steps if not custom_steps.is_empty() else build_steps(name)
	if steps.is_empty():
		return
	suite = name
	rows.clear()
	index = 0
	running = true
	_stopped = false
	_saved_preset = game.render_preset
	_saved_perf = game.hud.perf
	game.hud.perf = false
	game.menu = false
	run_id = "%d" % int(Time.get_unix_time_from_system())
	status = "starting %s: %d steps" % [name, steps.size()]
	_phase = 0


func stop() -> void:
	if running:
		_stopped = true
		_finish_all()


func _process(delta: float) -> void:
	if not running:
		return
	match _phase:
		0:
			_setup_step()
		1:
			_warm(delta)
		2:
			_measure(delta)


func _setup_step() -> void:
	var st: Dictionary = steps[index]
	_after_travel = int(st["site"]) != game.site or index == 0
	if _after_travel:
		game.travel(int(st["site"]))
	if st["on_only"] != null:
		game.diag.set_on_only(st["on_only"])
	else:
		game.diag.set_off(st["off"])
	game.render_preset = int(st["preset"])
	game.rescale()
	game.hud.bot_stick = Vector2.ZERO
	_t = 0.0
	_warm_frames = 0
	_phase = 1
	status = "%d/%d  %s: %s  (warming)" % [index + 1, steps.size(), suite, st["label"]]


func _warm(delta: float) -> void:
	_t += delta
	_warm_frames += 1
	var quiet: bool = not game.terrain.busy() and game.scatter.pending_jobs() == 0
	var need := WARM_MIN + (2.0 if _after_travel else 0.0)
	if (_t >= need and _warm_frames >= WARM_FRAMES and quiet) or _t >= WARM_MAX:
		_settled = quiet
		_settle_s = _t
		_begin_measure()


func _begin_measure() -> void:
	var st: Dictionary = steps[index]
	_frames = PackedFloat32Array()
	_sum = {"draws": 0.0, "prims": 0.0, "objects": 0.0, "main": 0.0, "phys": 0.0, "gpu": 0.0, "gpu_n": 0, "rcpu": 0.0, "rcpu_n": 0}
	_t = 0.0
	_yaw0 = game.yaw
	game.perf.reset()
	_phase = 2
	if st["route"] == "walk":
		game.hud.bot_stick = Vector2(0.0, -1.0)
	status = "%d/%d  %s: %s  (measuring)" % [index + 1, steps.size(), suite, st["label"]]


func _measure(delta: float) -> void:
	var st: Dictionary = steps[index]
	var ms: float = game.perf.last_ms
	_t += delta
	if ms > 0.0:
		_frames.append(ms)
		_sum["draws"] += float(Performance.get_monitor(Performance.RENDER_TOTAL_DRAW_CALLS_IN_FRAME))
		_sum["prims"] += float(Performance.get_monitor(Performance.RENDER_TOTAL_PRIMITIVES_IN_FRAME))
		_sum["objects"] += float(Performance.get_monitor(Performance.RENDER_TOTAL_OBJECTS_IN_FRAME))
		_sum["main"] += Performance.get_monitor(Performance.TIME_PROCESS) * 1000.0
		_sum["phys"] += Performance.get_monitor(Performance.TIME_PHYSICS_PROCESS) * 1000.0
		var snap_gpu := RenderingServer.viewport_get_measured_render_time_gpu(game.get_viewport().get_viewport_rid())
		if snap_gpu > 0.0:
			_sum["gpu"] += snap_gpu
			_sum["gpu_n"] += 1
		var snap_cpu := RenderingServer.viewport_get_measured_render_time_cpu(game.get_viewport().get_viewport_rid())
		if snap_cpu > 0.0:
			_sum["rcpu"] += snap_cpu
			_sum["rcpu_n"] += 1
	var n := _frames.size()
	if st["route"] == "sweep":
		game.yaw = _yaw0 + float(n) * TAU / float(ORBIT_FRAMES)
		if (n >= ORBIT_FRAMES and n % ORBIT_FRAMES == 0 and _t >= MIN_SECONDS) or _t >= MAX_SECONDS:
			_record()
	elif _t >= WALK_SECONDS:
		_record()
	status = "%d/%d  %s: %s  (%d frames, %.0f s)" % [index + 1, steps.size(), suite, st["label"], n, _t]


func _record() -> void:
	var st: Dictionary = steps[index]
	var snap: Dictionary = game.perf.snapshot()
	var s := RebornPerfProbe.stats_of(_frames)
	var n := maxi(1, _frames.size())
	var tv: Dictionary = game.terrain.view_stats(game.camera)
	var wv: Dictionary = game.water.view_stats(game.camera)
	var row := {
		"run": run_id, "suite": st["suite"], "step": index + 1, "label": st["label"], "site": st["site"],
		"site_name": String(game.SITES[int(st["site"])][0]), "preset": st["preset"], "renderer": RenderingServer.get_current_rendering_method(),
		"display_w": snap["display_w"], "display_h": snap["display_h"], "internal_w": snap["internal_w"], "internal_h": snap["internal_h"],
		"internal_mp": snap["internal_mp"], "scale3d": snap["scale3d"], "switches": game.diag.summary(),
		"frames": _frames.size(), "seconds": _t, "fps": s["fps"], "mean_ms": s["mean_ms"], "p50_ms": s["p50_ms"], "p95_ms": s["p95_ms"],
		"p99_ms": s["p99_ms"], "max_ms": s["max_ms"], "late_pct": 100.0 * _count_over(_frames, RebornPerfProbe.LATE_MS) / float(n),
		"stalls": _count_over(_frames, RebornPerfProbe.STALL_MS), "draws": _sum["draws"] / n, "prims_k": _sum["prims"] / n * 0.001,
		"objects": _sum["objects"] / n, "main_ms": _sum["main"] / n, "phys_ms": _sum["phys"] / n,
		"render_cpu_ms": (_sum["rcpu"] / _sum["rcpu_n"]) if _sum["rcpu_n"] > 0 else -1.0,
		"gpu_ms": (_sum["gpu"] / _sum["gpu_n"]) if _sum["gpu_n"] > 0 else -1.0,
		"tex_mib": snap["tex_mib"], "buf_mib": snap["buf_mib"], "vid_mib": snap["vid_mib"], "rss_mib": snap["rss_mib"],
		"rss_peak_mib": snap["rss_peak_mib"], "thermal": snap["thermal"], "terr_loaded": tv["loaded"], "terr_visible": tv["visible"],
		"terr_tris_k_visible": tv["tris_visible"] * 0.001, "water_tris_k_visible": wv["tris_visible"] * 0.001,
		"settled": 1 if _settled else 0, "settle_s": _settle_s,
	}
	rows.append(row)
	print("BENCH_ROW ", JSON.stringify(row))
	index += 1
	game.hud.bot_stick = Vector2.ZERO
	if index >= steps.size():
		_finish_all()
	else:
		_phase = 0


static func _count_over(a: PackedFloat32Array, limit: float) -> int:
	var c := 0
	for v in a:
		if v > limit:
			c += 1
	return c


func _finish_all() -> void:
	running = false
	game.hud.bot_stick = Vector2.ZERO
	game.diag.set_all(true)
	game.render_preset = _saved_preset
	game.rescale()
	game.hud.perf = _saved_perf
	var text := to_csv()
	DisplayServer.clipboard_set(text)
	last_export = _save_files(text)
	status = "%s: %d of %d steps%s. Copied to the clipboard. %s" % [suite, rows.size(), steps.size(), " (stopped)" if _stopped else "", last_export]
	print("BENCH_DONE ", status)
	game.hud.reset_stats()


## Put the last results on the clipboard again (the clipboard may have been overwritten since).
func copy_again() -> void:
	DisplayServer.clipboard_set(to_csv())


const COLUMNS: Array[String] = ["run", "suite", "step", "label", "site", "site_name", "preset", "renderer", "display_w", "display_h",
	"internal_w", "internal_h", "internal_mp", "scale3d", "switches", "frames", "seconds", "fps", "mean_ms", "p50_ms", "p95_ms", "p99_ms",
	"max_ms", "late_pct", "stalls", "draws", "prims_k", "objects", "main_ms", "phys_ms", "render_cpu_ms", "gpu_ms", "tex_mib", "buf_mib",
	"vid_mib", "rss_mib", "rss_peak_mib", "thermal", "terr_loaded", "terr_visible", "terr_tris_k_visible", "water_tris_k_visible", "settled",
	"settle_s"]


func header_dict() -> Dictionary:
	var d := RebornPerfProbe.device_info(game.get_viewport())
	d["build"] = String(ProjectSettings.get_setting("application/config/version", "?"))
	d["suite"] = suite
	d["run"] = run_id
	return d


func to_csv() -> String:
	var lines: Array[String] = []
	var h := header_dict()
	lines.append("# MNR_BENCH " + JSON.stringify(h))
	lines.append(",".join(PackedStringArray(COLUMNS)))
	for r: Dictionary in rows:
		var cells: Array[String] = []
		for c in COLUMNS:
			cells.append(_cell(r.get(c, "")))
		lines.append(",".join(PackedStringArray(cells)))
	return "\n".join(PackedStringArray(lines)) + "\n"


func to_json() -> String:
	return JSON.stringify({"device": header_dict(), "rows": rows}, "\t")


static func _cell(v: Variant) -> String:
	if v is float:
		return "%.2f" % v
	var s := str(v)
	if s.contains(",") or s.contains("\""):
		return "\"" + s.replace("\"", "'") + "\""
	return s


func _save_files(csv: String) -> String:
	var stem := "mnr_bench_%s_%s" % [suite, run_id]
	var where: Array[String] = []
	DirAccess.make_dir_recursive_absolute("user://bench")
	var f := FileAccess.open("user://bench/%s.csv" % stem, FileAccess.WRITE)
	if f:
		f.store_string(csv)
		f.close()
		where.append("user://bench/%s.csv" % stem)
	var j := FileAccess.open("user://bench/%s.json" % stem, FileAccess.WRITE)
	if j:
		j.store_string(to_json())
		j.close()
	var dl := OS.get_system_dir(OS.SYSTEM_DIR_DOWNLOADS)
	if dl != "":
		var g := FileAccess.open(dl.path_join(stem + ".csv"), FileAccess.WRITE)
		if g:
			g.store_string(csv)
			g.close()
			where.append(dl.path_join(stem + ".csv"))
	return "Saved: " + (", ".join(PackedStringArray(where)) if not where.is_empty() else "no file could be written (use the clipboard)")
