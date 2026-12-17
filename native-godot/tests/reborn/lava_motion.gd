extends SceneTree
## Measures how much the lava pictures move: renders a lava view, waits `gap` seconds of engine time, renders again and
## prints the mean per-pixel difference over the pixels that are lava-coloured in either frame.
## godot --path game --rendering-method gl_compatibility --resolution 1280x720 --script ../tests/reborn/lava_motion.gd -- <tag> [gap_s]
## A static picture gives ~0; the owner reported lava looking frozen on a phone.
const VIEWS := {
	"lake_rim": [Vector3(790, 0, 150), Vector3(858, 0, 104), 14.0],
	"lake_far": [Vector3(640, 0, 30), Vector3(858, 0, 104), 60.0],
	"flow": [Vector3(500, 0, 470), Vector3(600, 0, 500), 40.0],
}

func _init() -> void:
	var args := OS.get_cmdline_user_args()
	var tag := args[0] if args.size() > 0 else "lava"
	var gap := float(args[1]) if args.size() > 1 else 2.0
	var out := ProjectSettings.globalize_path("res://").path_join("../../production/qa/evidence/reborn/" + tag + "/").simplify_path() + "/"
	DirAccess.make_dir_recursive_absolute(out)
	var game: Node3D = load("res://reborn/reborn_main.tscn").instantiate()
	root.add_child(game)
	await process_frame
	game.hud.visible = false
	game.set_physics_process(false)
	game.hero.visible = false
	for name in VIEWS:
		var v: Array = VIEWS[name]
		var pos: Vector3 = v[0]
		game.terrain.load_now(pos, 500.0)
		game.terrain.load_now(v[1], 400.0)
		pos.y = game.ground_height(pos.x, pos.z) + float(v[2])
		var look: Vector3 = v[1]
		look.y = game.ground_height(look.x, look.z)
		game.terrain.focus = pos
		game.water.focus = pos
		game.camera.position = pos
		game.camera.look_at(look, Vector3.UP)
		game.set_process(false)
		for _i in 6:
			await process_frame
		var a := root.get_texture().get_image()
		var t0 := Time.get_ticks_msec()
		while (Time.get_ticks_msec() - t0) < gap * 1000.0:
			await process_frame
		var b := root.get_texture().get_image()
		a.save_png(out + name + "_a.png")
		b.save_png(out + name + "_b.png")
		var sum := 0.0
		var n := 0
		for y in range(0, a.get_height(), 2):
			for x in range(0, a.get_width(), 2):
				var ca := a.get_pixel(x, y)
				var cb := b.get_pixel(x, y)
				var lavaish: bool = (ca.r > 0.55 and ca.r > ca.b * 2.2 and ca.g < ca.r * 0.8) or (cb.r > 0.55 and cb.r > cb.b * 2.2 and cb.g < cb.r * 0.8)
				if lavaish:
					sum += (absf(ca.r - cb.r) + absf(ca.g - cb.g) + absf(ca.b - cb.b)) / 3.0
					n += 1
		print("LAVA %s gap=%.1fs lava_pixels=%d mean_abs_diff=%.4f" % [name, gap, n, sum / maxf(n, 1)])
	quit()
