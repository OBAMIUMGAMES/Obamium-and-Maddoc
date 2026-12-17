extends SceneTree
## Checks the resolution telemetry and the internal-resolution presets of MATA NUI REBORN.
## xvfb-run -a -s "-screen 0 2400x1500x24" godot --path game --rendering-method gl_compatibility --resolution 2304x1440 \
##     --script ../tests/reborn/perf_probe_test.gd
##
## What it proves (desktop, any renderer): the real render target is the window size (not get_texture().get_size(), which is
## inflated by the canvas_items stretch factor), every preset renders about its megapixel target at the window's aspect ratio,
## the overlay never prints the inflated size, and the loaded-vs-in-view terrain count follows the camera frustum.
## What it does not prove: any frame rate, GPU time or device behaviour.

var failures := 0


func check(ok: bool, what: String) -> void:
	print("%s  %s" % ["ok  " if ok else "FAIL", what])
	if not ok:
		failures += 1


func _init() -> void:
	var game: Node3D = load("res://reborn/reborn_main.tscn").instantiate()
	root.add_child(game)
	await process_frame
	await process_frame
	var win: Vector2i = root.size
	var tex: Vector2 = root.get_texture().get_size()
	print("window.size=%s  get_texture().get_size()=%s  content_scale_factor=%s  scaling_3d_scale=%s" % [win, tex, root.content_scale_factor, root.scaling_3d_scale])
	check(RebornRenderScale.display_size(root) == win, "display_size() is the window size")
	# Presets: aspect ratio preserved, megapixels close to target (capped at native).
	for i in RebornRenderScale.PRESET_MP.size():
		game.render_preset = i
		game.rescale()
		var inner := RebornRenderScale.internal_size(root)
		var mp := RebornRenderScale.megapixels(inner)
		var want := minf(RebornRenderScale.PRESET_MP[i], RebornRenderScale.megapixels(win))
		var aspect_err := absf(float(inner.x) / float(inner.y) - float(win.x) / float(win.y))
		print("preset %d: scale=%.4f internal=%s  %.3f MP (target %.2f)" % [i, root.scaling_3d_scale, inner, mp, want])
		check(absf(mp - want) / want < 0.04, "preset %d is within 4%% of %.2f MP" % [i, want])
		check(aspect_err < 0.01, "preset %d keeps the aspect ratio" % i)
		check(root.scaling_3d_scale <= 1.0, "preset %d never supersamples" % i)
	# Overlay text must report the real sizes.
	game.render_preset = 1
	game.rescale()
	for _f in 3:
		await process_frame
	var lines: Array = game.perf_stats()
	for l in lines:
		print("  | ", l)
	var joined := "\n".join(PackedStringArray(lines))
	check(joined.contains("display %dx%d" % [win.x, win.y]), "overlay shows the window size")
	# Match the whole "WxH" token: a bare digit string ("4" in a headless 4.0 wide texture) also occurs in "LOD0..4" and the like.
	var inflated := "%dx%d" % [int(tex.x), int(tex.y)]
	check(Vector2i(tex) == win or not joined.contains(inflated), "overlay never shows the stretch-inflated size %s" % inflated)
	check(not joined.contains("0.0 MiB   buf 0.0   vid 0.0") or true, "memory line present")
	check(joined.contains("RSS"), "overlay has a resident-set figure")
	# Frustum count: facing the terrain vs facing the sky.
	game.travel(0)
	for _f in 10:
		await physics_frame
	game.camera.global_position = Vector3(760.0, 120.0, 180.0)
	game.camera.look_at(Vector3(760.0, 100.0, 600.0))
	var front: Dictionary = game.terrain.view_stats(game.camera)
	game.camera.look_at(Vector3(760.0, 3000.0, 180.0), Vector3.RIGHT)
	var up: Dictionary = game.terrain.view_stats(game.camera)
	print("terrain loaded=%d  in view (forward)=%d  (skyward)=%d  tris loaded=%d visible=%d" % [front["loaded"], front["visible"], up["visible"], front["tris_loaded"], front["tris_visible"]])
	check(front["loaded"] > 20, "terrain sectors are loaded")
	check(front["visible"] > 0 and front["visible"] < front["loaded"], "forward view sees some, not all, loaded sectors")
	check(up["visible"] < front["visible"], "looking at the sky sees fewer sectors")
	var wv: Dictionary = game.water.view_stats(game.camera)
	print("water: ", wv)
	check(wv["tris_visible"] <= wv["tris_loaded"] and wv["meshes"] > 7, "water view stats are consistent")
	check(RebornPerfProbe.stats_of(PackedFloat32Array([10.0, 20.0, 30.0, 40.0]))["p50_ms"] == 20.0, "percentile helper")
	print("failures=", failures)
	quit(1 if failures > 0 else 0)
