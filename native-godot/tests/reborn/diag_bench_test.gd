extends SceneTree
## Desktop checks of the diagnostic switches, the benchmark runner and the adaptive resolution controller.
## xvfb-run -a godot --path game --rendering-method gl_compatibility --resolution 1280x720 --script ../tests/reborn/diag_bench_test.gd
##
## Counts (draws, primitives, material identity, flags) are exact under a software rasteriser; frame times are not mobile numbers and
## nothing here claims a frame rate.

var failures := 0


func check(ok: bool, what: String) -> void:
	print("%s  %s" % ["ok  " if ok else "FAIL", what])
	if not ok:
		failures += 1


func settle(n: int) -> void:
	for _i in n:
		await process_frame


func counts() -> Vector2:
	return Vector2(Performance.get_monitor(Performance.RENDER_TOTAL_DRAW_CALLS_IN_FRAME), Performance.get_monitor(Performance.RENDER_TOTAL_PRIMITIVES_IN_FRAME))


## Wait until two readings 3 frames apart agree within [param tol] (the world keeps streaming props and sectors for a long time under a
## software rasteriser, so a fixed settle() count compares a moving target), then return the second one. Gives up after [param max_frames].
func stable_counts(max_frames := 60, tol := 0.01) -> Vector2:
	var prev := counts()
	var waited := 0
	while waited < max_frames:
		await settle(3)
		waited += 3
		var cur := counts()
		if absf(cur.y - prev.y) <= prev.y * tol:
			return cur
		prev = cur
	return prev


func _init() -> void:
	var game: Node3D = load("res://reborn/reborn_main.tscn").instantiate()
	root.add_child(game)
	await settle(2)
	game.travel(6)   # Lake Kanae shore: forest, water, terrain
	for _i in 30:
		await physics_frame
	await settle(40)
	game.diag.set_all(true)
	await settle(4)
	var base := counts()
	print("baseline draws=%d prims=%d" % [base.x, base.y])
	check(base.x > 50 and base.y > 50000, "the scene draws something")

	# terrain geometry off -> fewer primitives; far layer alone
	game.diag.set_switch("terrain_geo", false)
	await settle(4)
	var c := counts()
	check(c.y < base.y - 50000, "terrain_geo off removes terrain primitives (%d -> %d)" % [base.y, c.y])
	game.diag.set_switch("terrain_geo", true)

	# flat terrain material: same geometry, different material object, and back again
	var sector: MeshInstance3D = null
	for k in game.terrain._resident:
		sector = game.terrain._resident[k].node
		break
	var real_mat: Material = sector.material_override
	# Compare readings taken once the streaming has settled before and after the swap (a probe saw 441k -> 554k prims over three
	# 6-frame rounds with the material untouched, so a fixed settle() compares a moving target).
	var pre_flat := await stable_counts()
	game.diag.set_switch("terrain_mat", false)
	await settle(2)
	var flat := await stable_counts()
	check(sector.material_override != real_mat and (sector.material_override as ShaderMaterial).shader == game.terrain.FLAT_SHADER, "terrain_mat off swaps in the flat shader")
	check(absf(flat.y - pre_flat.y) < pre_flat.y * 0.1, "flat terrain keeps the geometry (%d vs %d prims)" % [flat.y, pre_flat.y])
	game.diag.set_switch("terrain_mat", true)
	await settle(2)
	check(sector.material_override == real_mat, "terrain_mat on restores the real material object")

	# vegetation off / flat material / wind
	game.diag.set_switch("veg", false)
	await settle(4)
	c = counts()
	check(c.x < base.x - 20, "veg off removes draw calls (%d -> %d)" % [base.x, c.x])
	game.diag.set_switch("veg", true)
	var mmi: MultiMeshInstance3D = null
	for root_node in game.scatter._live.values():
		if root_node != null and is_instance_valid(root_node):
			for n in (root_node as Node).get_children():
				if n is MultiMeshInstance3D:
					mmi = n
					break
		if mmi:
			break
	check(mmi != null, "found a live vegetation MultiMesh")
	if mmi:
		var real_veg: Material = mmi.material_override
		game.diag.set_switch("veg_mat", false)
		await settle(2)
		check(mmi.material_override == game.scatter.diag_flat_material and mmi.material_override != null, "veg_mat off draws foliage with the flat material")
		game.diag.set_switch("veg_mat", true)
		await settle(2)
		check(mmi.material_override == real_veg, "veg_mat on restores the real material")
	var wind_checked := false
	for info in game.scatter._meshes:
		if info == null:
			continue
		var seen := {}
		var mats: Array[ShaderMaterial] = []
		for tier: Dictionary in info["tiers"]:
			game.scatter._collect_material(tier["mat"], seen, mats)
			var tmesh: Mesh = tier["mesh"]
			for si in tmesh.get_surface_count():
				game.scatter._collect_material(tmesh.surface_get_material(si), seen, mats)
		if info["imp"] != null:
			game.scatter._collect_material((info["imp"] as Dictionary)["mat"], seen, mats)
		for sm in mats:
			if game.scatter._declares(sm, "wind_mode"):
				game.diag.set_switch("veg_wind", false)
				check(int(sm.get_shader_parameter("wind_mode")) == 2, "veg_wind off sets wind_mode 2")
				game.diag.set_switch("veg_wind", true)
				check(int(sm.get_shader_parameter("wind_mode")) == (1 if game.scatter.cfg.wind == "v2" else 0), "veg_wind on restores the configured mode")
				wind_checked = true
				break
		if wind_checked:
			break
	check(wind_checked, "found a foliage material that declares wind_mode")

	# water families, lights, mists
	var wv0: Dictionary = game.water.view_stats(game.camera)
	game.diag.set_switch("water_sea", false)
	game.diag.set_switch("water_flow", false)
	game.diag.set_switch("lava", false)
	var wv1: Dictionary = game.water.view_stats(game.camera)
	check(int(wv1["visible"]) == 0 and int(wv0["visible"]) > 0, "water switches hide every water mesh (%d -> %d in view)" % [wv0["visible"], wv1["visible"]])
	game.diag.set_switch("water_sea", true)
	game.diag.set_switch("water_flow", true)
	game.diag.set_switch("lava", true)
	check(int(game.water.view_stats(game.camera)["visible"]) == int(wv0["visible"]), "water switches restore the same meshes")
	game.diag.set_switch("lights", false)
	await settle(2)
	check(int(game.water.view_stats(game.camera)["lights_on"]) == 0, "lights off turns every omni light off")
	game.diag.set_switch("lights", true)
	await settle(2)
	check(int(game.water.view_stats(game.camera)["lights_on"]) == int(wv0["lights_on"]), "lights on restores them")

	# shadows, atmos, post, hero, enemies, ai
	game.diag.set_switch("shadows", false)
	check(not game.sun.shadow_enabled, "shadows off")
	game.diag.set_switch("shadows", true)
	check(game.sun.shadow_enabled, "shadows on")
	game.diag.set_switch("atmos", false)
	check(not game.env.fog_enabled and game.env.background_mode == Environment.BG_COLOR, "atmos off: no fog, plain background")
	game.diag.set_switch("atmos", true)
	check(game.env.fog_enabled and game.env.background_mode == Environment.BG_SKY, "atmos on restores sky and fog")
	game.diag.set_switch("post", false)
	check(game.env.tonemap_mode == Environment.TONE_MAPPER_LINEAR, "post off: linear tonemap")
	game.diag.set_switch("post", true)
	check(game.env.tonemap_mode == Environment.TONE_MAPPER_FILMIC, "post on: filmic tonemap")
	game.diag.set_switch("hero", false)
	await settle(3)
	check(not game.hero.visible, "hero off hides the hero")
	game.diag.set_switch("hero", true)
	await settle(3)
	check(game.hero.visible == (game.camera_span > 1.3), "hero on follows the camera rule again")
	game.diag.set_switch("enemies", false)
	check(game.enemies.size() > 0 and not game.enemies[0].visible, "enemies off hides the foes")
	game.diag.set_switch("enemies", true)
	check(game.enemies[0].visible, "enemies on shows them")
	game.diag.set_switch("ai", false)
	check(game.diag_ai_off, "ai off sets the flag the physics loop reads")
	game.diag.set_switch("ai", true)
	game.diag.set_switch("physics", false)
	game.diag.set_switch("physics", true)
	check(game.diag.off_list().is_empty() and game.diag.summary() == "all on", "everything back on: summary says all on")

	# benchmark: two custom steps, export
	var cs := [
		game.bench.make_step("test", "baseline", 6, 0, [], null, "sweep"),
		game.bench.make_step("test", "no vegetation", 6, 0, ["veg"], null, "sweep"),
	]
	game.bench.start("test", cs)
	check(game.bench.running, "bench started")
	var guard := 0
	while game.bench.running and guard < 4000:
		await process_frame
		guard += 1
	check(not game.bench.running, "bench finished")
	check(game.bench.rows.size() == 2, "bench recorded 2 rows (%d)" % game.bench.rows.size())
	if game.bench.rows.size() == 2:
		var r0: Dictionary = game.bench.rows[0]
		var r1: Dictionary = game.bench.rows[1]
		print("row0 draws=%.0f prims_k=%.0f fps=%.2f frames=%d settled=%d" % [r0["draws"], r0["prims_k"], r0["fps"], r0["frames"], r0["settled"]])
		print("row1 draws=%.0f prims_k=%.0f fps=%.2f frames=%d switches=%s" % [r1["draws"], r1["prims_k"], r1["fps"], r1["frames"], r1["switches"]])
		check(int(r0["frames"]) % game.bench.ORBIT_FRAMES == 0 and int(r0["frames"]) >= game.bench.ORBIT_FRAMES, "a sweep ends on whole orbits (%d frames)" % r0["frames"])
		check(float(r1["draws"]) < float(r0["draws"]), "the no-vegetation step drew fewer calls than the baseline")
		check(String(r1["switches"]) == "off: veg", "the row records the switch state")
		check(int(r0["display_w"]) == root.size.x, "the row records the real display width")
	var csv: String = game.bench.to_csv()
	var lines := csv.strip_edges().split("\n")
	check(lines.size() == 4 and lines[0].begins_with("# MNR_BENCH"), "CSV has a device line, a header and 2 rows")
	check(lines[1].split(",").size() == game.bench.COLUMNS.size(), "the header has every column")
	check(DisplayServer.clipboard_get() == csv, "the CSV is on the clipboard")
	check(FileAccess.file_exists("user://bench/mnr_bench_test_%s.csv" % game.bench.run_id), "the CSV file was written to user://bench")
	check(JSON.parse_string(game.bench.to_json()) is Dictionary, "the JSON export parses")
	check(game.diag.off_list().is_empty() and game.render_preset == RebornRenderScale.load_preset(1), "the run restored switches and the preset")

	# adaptive controller (synthetic frame times, no rendering needed)
	var probe := RebornPerfProbe.new()
	probe.attach(root)
	var ad := RebornAdaptiveScale.new()
	ad.enabled = true
	root.scaling_3d_scale = 1.0
	var fill := func(ms: float) -> void:
		probe.reset()
		probe._count = probe.WINDOW
		for i in probe.WINDOW:
			probe._ring[i] = ms
	fill.call(30.0)
	var moved := false
	for _i in 40:
		moved = ad.update(0.5, root, probe, 3.3) or moved
	check(not moved and is_equal_approx(root.scaling_3d_scale, 1.0), "30 ms P95 sits inside the dead band: no change")
	fill.call(50.0)
	var changed := 0
	for _i in 8:
		if ad.update(0.5, root, probe, 3.3):
			changed += 1
			fill.call(50.0)
	check(changed >= 1 and root.scaling_3d_scale < 1.0, "50 ms P95 lowers the scale (%.3f, %d steps)" % [root.scaling_3d_scale, changed])
	var low := root.scaling_3d_scale
	check(low >= RebornRenderScale.scale_for_megapixels(root, 0.66) - 0.002, "the scale never goes under the 0.66 MP floor")
	fill.call(20.0)
	ad._since = 10.0
	var up_steps := 0
	for _i in 60:
		if ad.update(0.5, root, probe, 3.3):
			up_steps += 1
			fill.call(20.0)
	check(up_steps >= 1 and root.scaling_3d_scale > low, "20 ms P95 raises the scale after the long hold (%.3f)" % root.scaling_3d_scale)
	check(root.scaling_3d_scale <= 1.0, "adaptive never supersamples")
	print("failures=", failures)
	quit(1 if failures > 0 else 0)
