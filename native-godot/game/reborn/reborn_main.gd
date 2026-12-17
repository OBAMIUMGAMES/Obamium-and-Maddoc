extends Node3D
## MATA NUI REBORN — natural-world test scene.
##
## Plays the same part as Codex's main.gd (the "arena" the fighters, Bohrok and HUD talk to) but on the new streamed island:
## sector terrain, sea/lakes/rivers/falls/lava and a handful of natural spawn sites. No villages, no placeholder buildings.
## The interface the prototype scripts rely on is kept intact: tuning, world.liquid(), enemies, hero, site, SITES, FIGHTERS,
## menu, test_scale, defeated, wave, look(), travel(), rescale(), impact(), pulse(), sound(), shake.

const Fighter := preload("res://fighter.gd")
const Foe := preload("res://bohrok.gd")
const Hud := preload("res://hud.gd")
const FIGHTERS := ["toaku", "tahu", "dreadnought"]
const WAVES := [["tahnok", "pahrak"], ["nuhvok", "kohrak"], ["gahlok", "lehvak"]]

## Natural spawn anchors: [name, anchor (x, y ignored, z), yaw, camera pitch]. Each anchor is snapped to nearby dry, gentle ground.
const SITES := [
	["Lake of Fire rim", Vector3(760, 0, 180), -1.9, 0.2],
	["Mangai caldera", Vector3(100, 0, 330), 0.6, 0.2],
	["Naho Falls", Vector3(300, 0, -560), -0.8, 0.12],
	["Naho Bay beach", Vector3(655, 0, -592), 1.6, 0.1],
	["Motara dunes", Vector3(-100, 0, -1250), 2.4, 0.12],
	["Po basin", Vector3(-133, 0, -1347), 0.4, 0.14],
	["Lake Kanae shore", Vector3(-150, 0, 990), -0.5, 0.1],
	["Fau swamp", Vector3(-497, 0, 716), 1.2, 0.12],
	["Kini-Nui valley", Vector3(-325, 0, 414), 0.0, 0.2],
	["Ko valley", Vector3(-843, 0, 0), 1.6, 0.18],
]

var tuning: Dictionary = JSON.parse_string(FileAccess.get_file_as_string("res://generated/tuning.json"))
var terrain: TerrainStreamer
var scatter: RebornScatter
## Developer-only village site markers (off unless --village-markers or F8); builds no architecture.
var markers: RebornVillageMarkers
var water: RebornWater
## The fighters query `world.liquid(position)`; the water system answers it.
var world: RebornWater
var camera := Camera3D.new()
var hero
var enemies: Array = []
var hud = Hud.new()
var site := 0
var fighter := 0
var defeated := 0
var wave := 0
var respawn_at := 0.0
var time := 0.0
var yaw := 0.0
var pitch := 0.2
var shake := 0.0
var camera_span := 9.5
var test_scale := false
var menu := false
var sounds := {}
var players: Array = []
var sound_index := 0
var _resolved := {}
## Runtime telemetry (frame percentiles, GPU/CPU render time, memory, loaded vs in-view) and the internal 3D resolution preset.
## See reborn/perf/. render_preset indexes RebornRenderScale.PRESET_MP; the saved choice survives restarts.
var perf := RebornPerfProbe.new()
var render_preset := 1
## Diagnostic switches, benchmark runner, touch panel and the optional adaptive resolution (reborn/perf/). Nothing here changes the
## picture unless a switch is turned off or a suite is running; adaptive resolution is off until the owner enables it.
var diag: RebornDiag
var bench: RebornBench
var panel: RebornDiagPanel
var adaptive := RebornAdaptiveScale.new()
var env: Environment
var sun: DirectionalLight3D
var diag_hero_hidden := false
var diag_ai_off := false
var bench_stop_rect := Rect2()


func _ready() -> void:
	# Godot runs up to 8 physics ticks per rendered frame to catch up (default). At 1-3 FPS that is 8 hero + enemy updates, each with
	# animation seeks, on top of an already slow frame. 3 still gives a full 60 Hz tick rate down to 20 FPS; below that the game runs
	# slower than real time instead of spending the frame catching up.
	Engine.max_physics_steps_per_frame = 3
	perf.attach(get_viewport())
	render_preset = RebornRenderScale.load_preset(1)
	_build_environment()
	terrain = TerrainStreamer.new()
	add_child(terrain)
	water = RebornWater.new()
	water.height_fn = Callable(self, "ground_height")
	world = water
	add_child(water)
	scatter = RebornScatter.new()
	scatter.liquid_fn = Callable(water, "liquid")
	add_child(scatter)
	scatter.attach(terrain)
	markers = RebornVillageMarkers.new()
	add_child(markers)
	add_child(camera)
	camera.fov = 61
	camera.near = 0.25
	camera.far = 250000
	_setup_audio()
	var layer := CanvasLayer.new()
	add_child(layer)
	layer.add_child(hud)
	hud.setup(self)
	diag = RebornDiag.new(self)
	bench = RebornBench.new()
	bench.setup(self)
	add_child(bench)
	panel = RebornDiagPanel.new(self)
	travel(0)
	get_viewport().size_changed.connect(rescale)
	rescale()


## Terrain height at (x, z), 0 off the map. Used by the water system to turn baked depths into surface levels.
func ground_height(x: float, z: float) -> float:
	var h := terrain.height_at(x, z)
	return 0.0 if is_nan(h) else h


func _build_environment() -> void:
	env = Environment.new()
	var sky := Sky.new()
	var sm := ProceduralSkyMaterial.new()
	sm.sky_top_color = Color(0.17, 0.34, 0.66)   # deeper zenith (art review 1, section 4.7)
	sm.sky_horizon_color = Color(0.72, 0.76, 0.82)   # = fog colour, so the finite sea fades into the sky without a seam
	sm.ground_horizon_color = Color(0.70, 0.70, 0.72)
	sm.ground_bottom_color = Color(0.36, 0.30, 0.24)
	sky.sky_material = sm
	sky.radiance_size = Sky.RADIANCE_SIZE_32
	env.sky = sky
	env.background_mode = Environment.BG_SKY
	env.ambient_light_source = Environment.AMBIENT_SOURCE_SKY
	env.ambient_light_energy = 0.75   # cool sky fill under a warm key: shadows keep their shape
	env.tonemap_mode = Environment.TONE_MAPPER_FILMIC
	env.tonemap_exposure = 0.82
	env.fog_enabled = true
	env.fog_light_color = Color(0.72, 0.76, 0.82)
	env.fog_density = 0.0001   # aerial perspective: three value planes in long views
	env.fog_sky_affect = 0.35   # haze the land and horizon, keep the zenith deep
	var we := WorldEnvironment.new()
	we.environment = env
	add_child(we)
	sun = DirectionalLight3D.new()
	sun.rotation_degrees = Vector3(-34, -40, 0)
	sun.light_energy = 1.4
	sun.light_color = Color(1.0, 0.91, 0.78)   # ~5000 K key
	sun.shadow_enabled = true
	sun.directional_shadow_mode = DirectionalLight3D.SHADOW_ORTHOGONAL
	sun.directional_shadow_max_distance = 90.0
	add_child(sun)


## Apply the internal 3D resolution preset to the root viewport. The scale is derived from the WINDOW size (physical pixels),
## never from get_texture().get_size(): with canvas_items stretch that reads window x stretch factor (4148x2592 on a 2304x1440
## tablet), which made the old "0.66 MP" test render about 0.20 MP. HUD and menus are canvas items and stay at window resolution.
func rescale() -> void:
	RebornRenderScale.apply_preset(get_viewport(), render_preset)
	test_scale = render_preset < RebornRenderScale.PRESET_MP.size() - 1
	perf.reset()


## Menu button: next internal-resolution preset (0.66 / 1.0 / 1.6 / 2.3 / 3.3 MP), remembered across runs.
func cycle_scale() -> void:
	render_preset = (render_preset + 1) % RebornRenderScale.PRESET_MP.size()
	RebornRenderScale.save_preset(render_preset)
	rescale()


## Menu caption for the scale button, e.g. "Scale   /   1.60 MP".
func scale_label() -> String:
	var i := RebornRenderScale.internal_size(get_viewport())
	return "Scale   /   %.2f MP%s" % [RebornRenderScale.megapixels(i), "" if get_viewport().scaling_3d_scale < 0.999 else " (native)"]


func perf_reset() -> void:
	perf.reset()


## HUD hook: a touch at [param p] (canvas units). Returns true when the diagnostics consumed it.
func diag_touch(p: Vector2, hud_node: Control) -> bool:
	if menu:
		return false
	if bench.running:
		if bench_stop_rect.has_point(p):
			bench.stop()
		return true
	if panel.open:
		return panel.touch(p, hud_node.canvas)
	if RebornDiagPanel.button_rect(hud_node.canvas.x, hud_node.inset).has_point(p):
		panel.open = true
		hud_node.clear_inputs()
		return true
	return false


## HUD hook, called at the end of the HUD draw: the DIAG button, the panel, or the benchmark progress strip.
func diag_draw(hud_node: Control) -> void:
	if bench.running:
		bench_stop_rect = panel.draw_progress(hud_node, hud_node.canvas)
		return
	var b := RebornDiagPanel.button_rect(hud_node.canvas.x, hud_node.inset)
	hud_node.panel(b)
	hud_node.txt("DIAG", b.get_center() + Vector2(0, 8), 22, RebornDiagPanel.ICE if panel.open else RebornDiagPanel.PALE, true, hud_node.heading)
	if panel.open:
		panel.draw(hud_node, hud_node.canvas)


func _process(dt: float) -> void:
	perf.tick()
	diag.tick(dt)
	if not bench.running and not menu:
		adaptive.update(dt, get_viewport(), perf, RebornRenderScale.PRESET_MP[render_preset])


## Dry, gentle ground near [param anchor]: a spiral search over the loaded terrain. Cached per site.
func _find_land(index: int) -> Vector3:
	if _resolved.has(index):
		return _resolved[index]
	var anchor: Vector3 = SITES[index][1]
	terrain.load_now(anchor, 420.0)
	var best := Vector3(anchor.x, maxf(ground_height(anchor.x, anchor.z), 1.0), anchor.z)
	var found := false
	for ring in range(0, 40):
		var r := ring * 8.0
		var steps := maxi(1, int(TAU * r / 8.0))
		for k in steps:
			var a := TAU * k / steps
			var x := anchor.x + cos(a) * r
			var z := anchor.z + sin(a) * r
			var h := ground_height(x, z)
			if h > 1.0 and terrain.normal_at(x, z).y > 0.88 and world.liquid(Vector3(x, h, z)).x == 3.0:
				best = Vector3(x, h, z)
				found = true
				break
		if found:
			break
	_resolved[index] = best
	return best


func travel(index: int) -> void:
	menu = false
	hud.clear_inputs()
	site = index
	defeated = 0
	wave = 0
	respawn_at = 0
	yaw = SITES[site][2]
	pitch = SITES[site][3]
	var at := _find_land(site)
	terrain.load_now(at, 480.0)
	terrain.focus = at
	water.focus = at
	if hero:
		hero.free()
	hero = Fighter.new()
	add_child(hero)
	hero.spawn(self, FIGHTERS[fighter], at + Vector3.UP * 0.4, forward())
	for enemy in enemies:
		enemy.free()
	enemies.clear()
	spawn_wave()
	camera_span = 9.5
	follow(0.0)
	hud.reset_stats()


func spawn_wave() -> void:
	for enemy in enemies:
		enemy.free()
	enemies.clear()
	var origin: Vector3 = hero.position
	var look := forward()
	for i in 2:
		var foe := Foe.new()
		add_child(foe)
		var at := origin + look * (14 + i * 4) + look.cross(Vector3.UP) * (1.55 if i == 0 else -1.65)
		at.y = ground_height(at.x, at.z) + 0.3
		foe.spawn(self, WAVES[wave][i], at)
		enemies.append(foe)


func forward() -> Vector3:
	return Vector3(sin(yaw), 0, cos(yaw))


func look(delta: Vector2) -> void:
	yaw -= delta.x * 0.0046
	pitch = clampf(pitch + delta.y * 0.004, -0.29, 1.08)


func follow(dt: float) -> void:
	var aim: Vector3 = hero.position + Vector3.UP * (hero.height * 0.59)
	var boom := Vector3.UP * sin(pitch) - forward() * cos(pitch)
	var length := 9.75 * maxf(1.0, hero.height / 3.6)
	var ray := PhysicsRayQueryParameters3D.create(aim, aim + boom * length, 1)
	var hit := get_world_3d().direct_space_state.intersect_ray(ray)
	if hit:
		length = maxf(0.6, aim.distance_to(hit.position) - 0.28)
	camera_span = length if dt == 0.0 else minf(length, camera_span + dt * 14.0)
	camera.position = aim + boom * camera_span
	# Never let the lens sit under the terrain, whatever the physics ray found.
	camera.position.y = maxf(camera.position.y, ground_height(camera.position.x, camera.position.z) + 0.5)
	camera.look_at(aim)
	camera.h_offset = sin(time * 81) * shake
	camera.v_offset = cos(time * 54) * shake * 0.64
	shake = maxf(0.0, shake - dt * 0.72)
	hero.visible = camera_span > 1.3 and not diag_hero_hidden


func _physics_process(dt: float) -> void:
	if menu:
		return
	time += dt
	look(hud.keyboard_look() * dt * 415.0)
	var stick: Vector2 = hud.movement()
	var aim := forward()
	hero.update(dt, aim.cross(Vector3.UP) * stick.x - aim * stick.y, hud.punching())
	var p: Vector3 = hero.position
	terrain.focus = p
	water.focus = p
	if (hero.hp <= 0 and hero.elapsed > 1.3) or p.y < -40.0 or absf(p.x) > 1560.0 or absf(p.z) > 2380.0:
		travel(site)
		return
	if bench.running:
		hero.hp = hero.cfg.maxHp   # the benchmark measures the frame, not a fight: the hero cannot die
	if not diag_ai_off:
		for enemy in enemies:
			enemy.update(dt)
	if wave < 2 and defeated == (wave + 1) * 2:
		if respawn_at == 0.0:
			respawn_at = time + 2.2
		if time > respawn_at:
			wave += 1
			respawn_at = 0.0
			spawn_wave()
	follow(dt)


# ---- HUD hooks (all optional in hud.gd) --------------------------------------------------------------------------
func hud_title() -> String:
	return "MATA NUI REBORN"


func hud_sub() -> String:
	return "%s    •    WAVE %d / 3    •    BOHROK %d / 6" % [String(SITES[site][0]).to_upper(), wave + 1, defeated]


func extra_stats() -> Array:
	return ["terrain %d sectors   %.0fk tris" % [terrain.resident_count(), terrain.triangle_count() * 0.001],
		"water %.0fk tris" % (water.triangle_count() * 0.001)]


## Overlay lines for the PERF panel. Real display and internal sizes, frame percentiles, CPU/GPU times (n/a where the driver has
## no timestamp queries), rendered draws/primitives, memory that is NOT zero in a release build, and LOADED vs IN-VIEW counts.
func perf_stats() -> Array:
	var s := perf.snapshot()
	var renderer := "Mobile" if RenderingServer.get_current_rendering_method() == "mobile" else "Compat"
	var gpu := "n/a" if s["gpu_ms"] < 0.0 else "%.1f" % s["gpu_ms"]
	var rcpu := "n/a" if s["render_cpu_ms"] < 0.0 else "%.1f" % s["render_cpu_ms"]
	var th := "n/a" if s["thermal"] < 0 else str(s["thermal"])
	var tv := terrain.view_stats(camera)
	var wv := water.view_stats(camera)
	var lod_txt := ""
	for n in tv["lods"]:
		lod_txt += "%d " % n
	return [
		"%s    display %dx%d   build %s" % [renderer, s["display_w"], s["display_h"], String(ProjectSettings.get_setting("application/config/version", "")).substr(0, 24) if ProjectSettings.has_setting("application/config/version") else "dev"],
		"3D %dx%d   %.2f MP   x%.2f" % [s["internal_w"], s["internal_h"], s["internal_mp"], s["scale3d"]],
		"%d FPS   mean %.1f   P95 %.1f ms" % [roundi(s["fps"]), s["mean_ms"], s["p95_ms"]],
		"P99 %.1f   max %.0f ms   >33ms %d   >100ms %d" % [s["p99_ms"], s["max_ms"], s["late"], s["stalls"]],
		"CPU main %.1f   phys %.1f   render %s ms" % [s["main_ms"], s["phys_ms"], rcpu],
		"GPU %s ms" % gpu,
		"%d draws   %.0fk prims   %d objects" % [s["draws"], s["prims"] * 0.001, s["objects"]],
		"tex %.0f   buf %.0f   vid %.0f MiB" % [s["tex_mib"], s["buf_mib"], s["vid_mib"]],
		"RSS %.0f MiB   peak %.0f   free %.0f" % [s["rss_mib"], s["rss_peak_mib"], s["os_avail_mib"]],
		"thermal %s" % th,
		"terrain loaded %d  in view %d  queued %d" % [tv["loaded"], tv["visible"], tv["pending"]],
		"  tris %.0fk loaded  %.0fk in view" % [tv["tris_loaded"] * 0.001, tv["tris_visible"] * 0.001],
		"  LOD0..4 sectors  %s  bodies %d" % [lod_txt, tv["bodies"]],
		"water meshes %d  in view %d" % [wv["meshes"], wv["visible"]],
		"  tris %.0fk loaded  %.0fk in view" % [wv["tris_loaded"] * 0.001, wv["tris_visible"] * 0.001],
		"  lights %d/%d on   mists %d/%d on" % [wv["lights_on"], wv["lights"], wv["mists_on"], wv["mists"]],
		"P%d   %s" % [site + 1, String(SITES[site][0])],
	]


# ---- Effects the fighters call -----------------------------------------------------------------------------------
func impact(at: Vector3, damage: float) -> void:
	shake = maxf(shake, minf(0.18, damage * 0.004))
	pulse(at, 0.62 + damage * 0.009, Color("fff1a4"), true)
	sound("hit")


func pulse(at: Vector3, radius: float, tint: Color, vertical := false) -> void:
	var ring := MeshInstance3D.new()
	var torus := TorusMesh.new()
	torus.rings = 24
	torus.ring_segments = 5
	torus.outer_radius = 1
	torus.inner_radius = 0.93
	ring.mesh = torus
	var m := StandardMaterial3D.new()
	m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	m.albedo_color = tint
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	m.blend_mode = BaseMaterial3D.BLEND_MODE_ADD
	ring.material_override = m
	ring.position = at + Vector3.UP * 0.14
	ring.scale = Vector3.ONE * 0.2
	if vertical:
		ring.rotation.x = PI * 0.5
	ring.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(ring)
	var tween := create_tween()
	tween.tween_property(ring, "scale", Vector3.ONE * radius, 0.27).set_trans(Tween.TRANS_QUAD).set_ease(Tween.EASE_OUT)
	tween.parallel().tween_property(m, "albedo_color:a", 0.0, 0.27)
	tween.tween_callback(ring.queue_free)


func _setup_audio() -> void:
	var rng := RandomNumberGenerator.new()
	rng.seed = 930
	for key in ["swing", "hit", "hurt", "jump"]:
		var audio := AudioStreamWAV.new()
		var bytes := PackedByteArray()
		var frames := 5400
		bytes.resize(frames * 2)
		var low := 0.0
		for i in frames:
			var t := i / float(frames)
			low = lerpf(low, rng.randf_range(-1, 1), 0.3)
			var v := low * sin(PI * t) * 0.6
			if key == "hit" or key == "hurt":
				var freq := 115 if key == "hit" else 71
				v = (low * 0.8 + 0.55 * sin(TAU * freq * t * (0.46 - 0.21 * t))) * exp(-t * 5)
			if key == "jump":
				v += 0.19 * sin(t * (85 + t * 132)) * sin(t * PI)
			bytes.encode_s16(i * 2, roundi(clampf(v, -1.0, 1.0) * 21000))
		audio.format = AudioStreamWAV.FORMAT_16_BITS
		audio.mix_rate = 24000
		audio.data = bytes
		sounds[key] = audio
	for i in 5:
		var player := AudioStreamPlayer.new()
		add_child(player)
		players.append(player)


func sound(key: String) -> void:
	var player: AudioStreamPlayer = players[sound_index]
	sound_index = (sound_index + 1) % players.size()
	player.stream = sounds[key]
	player.play()
