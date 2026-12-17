extends SceneTree
## Plays every Reborn spawn site briefly and checks the hero stands on the terrain.
## godot --path game --rendering-method gl_compatibility --resolution 1280x720 --script ../tests/reborn/game_smoke.gd -- <tag> [shots]
## Checks: hero within a few metres of the streamed height, physics ray agrees with height_at (scaled HeightMapShape3D), no fall-through.
## Under a software rasteriser this proves behaviour and the picture, not the frame rate.

func _init() -> void:
	var args := OS.get_cmdline_user_args()
	var tag := args[0] if args.size() > 0 else "m3"
	var shots := args.size() > 1 and args[1] == "shots"
	var out := ProjectSettings.globalize_path("res://").path_join("../../production/qa/evidence/reborn/" + tag + "/").simplify_path() + "/"
	DirAccess.make_dir_recursive_absolute(out)
	var game: Node3D = load("res://reborn/reborn_main.tscn").instantiate()
	root.add_child(game)
	await process_frame
	var failures := 0
	for i in game.SITES.size():
		game.travel(i)
		for _f in 70:
			await physics_frame
		await process_frame
		var p: Vector3 = game.hero.position
		var ground: float = game.terrain.height_at(p.x, p.z)
		var ray := PhysicsRayQueryParameters3D.create(Vector3(p.x, ground + 60.0, p.z), Vector3(p.x, ground - 60.0, p.z), 1)
		var hit := game.get_world_3d().direct_space_state.intersect_ray(ray)
		var ray_y := NAN if hit.is_empty() else float(hit.position.y)
		var liquid: Vector2 = game.world.liquid(p)
		var on_floor: bool = game.hero.is_on_floor()
		var ok := absf(p.y - ground) < 2.5 and (not is_nan(ray_y) and absf(ray_y - ground) < 0.6)
		if not ok:
			failures += 1
		print("site %d %-18s hero=(%.1f,%.1f,%.1f) ground=%.2f ray=%.2f liquid=%s floor=%s enemies=%d  %s" % [i, game.SITES[i][0], p.x, p.y, p.z, ground, ray_y, liquid, on_floor, game.enemies.size(), "OK" if ok else "FAIL"])
		if shots:
			for _f in 3:
				await process_frame
			root.get_texture().get_image().save_png(out + "site_%02d.png" % i)
	print("failures=", failures)
	quit(1 if failures > 0 else 0)
