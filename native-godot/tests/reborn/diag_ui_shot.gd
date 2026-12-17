extends SceneTree
## Retained UI evidence for the DIAG panel, the benchmark progress strip and the results table.
## xvfb-run -a godot --path game --rendering-method gl_compatibility --resolution 1440x900 --script ../tests/reborn/diag_ui_shot.gd -- <tag>
## Writes production/qa/evidence/reborn/<tag>/*.png. The one benchmark step it runs is real (software rasteriser, so its frame times are
## not mobile numbers).


func settle(n: int) -> void:
	for _i in n:
		await process_frame


func shot(out: String, name: String) -> void:
	await settle(3)
	var img := root.get_texture().get_image()
	img.save_png(out + name + ".png")
	print("shot ", name, " ", img.get_size())


func _init() -> void:
	var args := OS.get_cmdline_user_args()
	var tag := args[0] if args.size() > 0 else "and_diag_ui"
	var out := ProjectSettings.globalize_path("res://").path_join("../../production/qa/evidence/reborn/" + tag + "/").simplify_path() + "/"
	DirAccess.make_dir_recursive_absolute(out)
	var game: Node3D = load("res://reborn/reborn_main.tscn").instantiate()
	root.add_child(game)
	await settle(2)
	game.travel(6)
	for _i in 30:
		await physics_frame
	await settle(40)
	game.hud.perf = true
	await shot(out, "1_hud_perf_overlay_and_diag_button")
	game.panel.open = true
	game.hud.perf = false
	await shot(out, "2_diag_panel_switches_all_on")
	game.diag.set_switch("water_sea", false)
	game.diag.set_switch("shadows", false)
	game.diag.set_switch("veg_wind", false)
	await shot(out, "3_diag_panel_three_switches_off")
	game.diag.set_all(true)
	game.panel.open = false
	var cs: Array = [game.bench.make_step("ui", "baseline", 6, 0, [], null, "sweep")]
	game.bench.start("ui", cs)
	var guard := 0
	var shot_progress := false
	while game.bench.running and guard < 4000:
		await process_frame
		guard += 1
		if not shot_progress and guard > 60:
			shot_progress = true
			await shot(out, "4_benchmark_progress_strip")
	game.panel.open = true
	game.panel.view_results = true
	await shot(out, "5_results_table")
	quit(0)
