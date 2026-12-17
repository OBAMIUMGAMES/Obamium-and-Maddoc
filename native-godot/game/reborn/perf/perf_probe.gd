class_name RebornPerfProbe
extends RefCounted
## Runtime telemetry shared by the on-screen overlay and the benchmark runner: frame-time percentiles, engine render counters,
## GPU/CPU render-thread times when the driver supports timestamps, and real memory figures.
##
## Honesty notes (device-verified facts are marked in the doc comments):
##  * frame times are wall-clock intervals between rendered frames (they include vsync waits and any Engine.max_fps cap);
##  * GPU time comes from RenderingServer.viewport_get_measured_render_time_gpu(); it is 0 where the driver offers no timestamp
##    queries, reported as -1 ("n/a"). A 0 is never presented as a measurement;
##  * Performance.MEMORY_STATIC is 0 in release exports (the overlay used to print "0.0 MiB"); it is not used. Memory comes from
##    the rendering server (texture/buffer/video bytes) and /proc/self/status (resident set) on Linux/Android;
##  * the thermal status is read through Android's PowerManager and is UNVERIFIED on device until the owner's first run.

const WINDOW := 300                    ## frames kept for the rolling percentiles
const LATE_MS := 33.4                  ## longer than this misses a 30 FPS frame
const STALL_MS := 100.0                ## a visible hitch

var frames_total := 0
var late_total := 0
var stall_total := 0
var worst_ms := 0.0
var last_ms := 0.0                     ## the interval of the most recent tick(), 0 before the second frame

var _ring := PackedFloat32Array()
var _head := 0
var _count := 0
var _last_usec := 0
var _vp: Viewport
var _vp_rid: RID
var _slow_at := -100.0
var _slow := {}
var _thermal_warned := false


func attach(vp: Viewport) -> void:
	_vp = vp
	_vp_rid = vp.get_viewport_rid()
	_ring.resize(WINDOW)
	RenderingServer.viewport_set_measure_render_time(_vp_rid, true)


## Forget the rolling window and the totals (call when the scene or a diagnostic switch changes).
func reset() -> void:
	_head = 0
	_count = 0
	frames_total = 0
	late_total = 0
	stall_total = 0
	worst_ms = 0.0
	_last_usec = 0


## Call once per rendered frame. Returns the interval in ms since the previous call (0 on the first).
func tick() -> float:
	var now := Time.get_ticks_usec()
	var ms := 0.0
	if _last_usec != 0:
		ms = float(now - _last_usec) * 0.001
		_ring[_head] = ms
		_head = (_head + 1) % WINDOW
		_count = mini(_count + 1, WINDOW)
		frames_total += 1
		if ms > LATE_MS:
			late_total += 1
		if ms > STALL_MS:
			stall_total += 1
		worst_ms = maxf(worst_ms, ms)
	_last_usec = now
	last_ms = ms
	return ms


## Percentiles over the rolling window. Keys: n, fps, mean_ms, p50_ms, p95_ms, p99_ms, max_ms.
func window_stats() -> Dictionary:
	return stats_of(_ring.slice(0, _count) if _count < WINDOW else _ring)


## Percentiles over any array of frame times in ms.
static func stats_of(ms: PackedFloat32Array) -> Dictionary:
	var n := ms.size()
	if n == 0:
		return {"n": 0, "fps": 0.0, "mean_ms": 0.0, "p50_ms": 0.0, "p95_ms": 0.0, "p99_ms": 0.0, "max_ms": 0.0}
	var s := ms.duplicate()
	s.sort()
	var sum := 0.0
	for v in s:
		sum += v
	var mean := sum / float(n)
	return {"n": n, "fps": 1000.0 / maxf(mean, 0.001), "mean_ms": mean, "p50_ms": s[int(0.5 * (n - 1))],
		"p95_ms": s[int(ceil(0.95 * n)) - 1], "p99_ms": s[int(ceil(0.99 * n)) - 1], "max_ms": s[n - 1]}


## Everything the overlay and the benchmark record for the current instant.
func snapshot() -> Dictionary:
	var out := window_stats()
	out["frames"] = frames_total
	out["late"] = late_total
	out["stalls"] = stall_total
	out["draws"] = int(Performance.get_monitor(Performance.RENDER_TOTAL_DRAW_CALLS_IN_FRAME))
	out["prims"] = int(Performance.get_monitor(Performance.RENDER_TOTAL_PRIMITIVES_IN_FRAME))
	out["objects"] = int(Performance.get_monitor(Performance.RENDER_TOTAL_OBJECTS_IN_FRAME))
	out["main_ms"] = Performance.get_monitor(Performance.TIME_PROCESS) * 1000.0
	out["phys_ms"] = Performance.get_monitor(Performance.TIME_PHYSICS_PROCESS) * 1000.0
	var gpu := RenderingServer.viewport_get_measured_render_time_gpu(_vp_rid)
	var cpu := RenderingServer.viewport_get_measured_render_time_cpu(_vp_rid)
	out["gpu_ms"] = gpu if gpu > 0.0 else -1.0
	out["render_cpu_ms"] = cpu if cpu > 0.0 else -1.0
	out["tex_mib"] = float(RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_TEXTURE_MEM_USED)) / 1048576.0
	out["buf_mib"] = float(RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_BUFFER_MEM_USED)) / 1048576.0
	out["vid_mib"] = float(RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_VIDEO_MEM_USED)) / 1048576.0
	_refresh_slow()
	out.merge(_slow)
	if _vp:
		var d := RebornRenderScale.display_size(_vp)
		var i := RebornRenderScale.internal_size(_vp)
		out["display_w"] = d.x
		out["display_h"] = d.y
		out["internal_w"] = i.x
		out["internal_h"] = i.y
		out["internal_mp"] = RebornRenderScale.megapixels(i)
		out["scale3d"] = _vp.scaling_3d_scale
	return out


## One-off description of the device and the build, for the benchmark header.
static func device_info(vp: Viewport) -> Dictionary:
	var d := RebornRenderScale.display_size(vp)
	var info := {
		"os": OS.get_name(),
		"model": OS.get_model_name(),
		"renderer": RenderingServer.get_current_rendering_method(),
		"adapter": RenderingServer.get_video_adapter_name(),
		"vendor": RenderingServer.get_video_adapter_vendor(),
		"api": RenderingServer.get_video_adapter_api_version(),
		"godot": Engine.get_version_info().get("string", ""),
		"window_px": "%dx%d" % [d.x, d.y],
		"screen_px": "%dx%d" % [DisplayServer.screen_get_size().x, DisplayServer.screen_get_size().y],
		"screen_dpi": DisplayServer.screen_get_dpi(),
		"refresh_hz": DisplayServer.screen_get_refresh_rate(),
		"stretch_mode": (vp as Window).content_scale_mode if vp is Window else -1,
		"viewport_texture_px": "%dx%d" % [int(vp.get_texture().get_size().x), int(vp.get_texture().get_size().y)],
		"msaa_3d": vp.msaa_3d,
		"screen_space_aa": vp.screen_space_aa,
		"max_fps": Engine.max_fps,
		"vsync": DisplayServer.window_get_vsync_mode(),
		"cores": OS.get_processor_count(),
	}
	return info


func _refresh_slow() -> void:
	var t := Time.get_ticks_msec() * 0.001
	if t - _slow_at < 1.0:
		return
	_slow_at = t
	var rss := -1.0
	var hwm := -1.0
	var f := FileAccess.open("/proc/self/status", FileAccess.READ)
	if f:
		var guard := 0
		while not f.eof_reached() and guard < 80:
			guard += 1
			var line := f.get_line()
			if line.begins_with("VmRSS:"):
				rss = float(line.get_slice(":", 1).strip_edges().get_slice(" ", 0)) / 1024.0
			elif line.begins_with("VmHWM:"):
				hwm = float(line.get_slice(":", 1).strip_edges().get_slice(" ", 0)) / 1024.0
	var mem := OS.get_memory_info()
	_slow = {
		"rss_mib": rss,
		"rss_peak_mib": hwm,
		"os_avail_mib": float(mem.get("available", -1)) / 1048576.0 if int(mem.get("available", -1)) > 0 else -1.0,
		"thermal": _thermal_status(),
	}


## Android PowerManager thermal status 0 (none) .. 6 (shutdown), -1 when unavailable. Best effort, never fatal.
func _thermal_status() -> int:
	if not OS.has_feature("android") or not Engine.has_singleton("AndroidRuntime"):
		return -1
	var rt: Object = Engine.get_singleton("AndroidRuntime")
	if rt == null:
		return -1
	var activity: Object = rt.call("getActivity")
	if activity == null:
		return -1
	var pm: Object = activity.call("getSystemService", "power")
	if pm == null:
		return -1
	var v: Variant = pm.call("getCurrentThermalStatus")
	if v is int:
		return int(v)
	if not _thermal_warned:
		_thermal_warned = true
		push_warning("RebornPerfProbe: thermal status unavailable")
	return -1
