extends SceneTree
## Lists every scatter kind whose mesh has more than one surface while the kind applies ONE material to the whole MultiMesh
## (the tier material is surface 0's, set as material_override), so the other surfaces are drawn with the wrong material.
## godot --headless --path game --script ../tests/reborn/surface_audit.gd

func _init() -> void:
	var terrain: TerrainStreamer = load("res://reborn/terrain/terrain_streamer.gd").new()
	root.add_child(terrain)
	var scatter: RebornScatter = load("res://reborn/terrain/scatter.gd").new()
	root.add_child(scatter)
	scatter.attach(terrain)
	await process_frame
	var bad := 0
	var total := 0
	for info: Variant in scatter._meshes:
		if info == null:
			continue
		total += 1
		var d: Dictionary = info
		var tiers: Array = d["tiers"]
		for ti in tiers.size():
			var t: Dictionary = tiers[ti]
			var mesh: Mesh = t["mesh"]
			var n := mesh.get_surface_count()
			if t["mat"] == null:
				continue
			if n < 2:
				var m1 := mesh.surface_get_material(0)
				if m1 != null and (m1.resource_name.contains("pachira") or m1.resource_name.contains("pine_sapling")):
					print("  single-surface tier %d of %s: surface material=%s, tier override=%s" % [ti, m1.resource_name, m1.resource_name, (t["mat"] as Material).resource_name])
				continue
			var names: PackedStringArray = []
			var distinct := {}
			for si in n:
				var sm := mesh.surface_get_material(si)
				names.append(sm.resource_name if sm != null else "null")
				distinct[sm.get_instance_id() if sm != null else 0] = true
			if distinct.size() > 1:
				bad += 1
				print("OVERRIDE_HIDES_SURFACES kind=%s tier=%d surfaces=%d materials=%s" % [d.get("name", "?"), ti, n, ", ".join(names)])
	print("kinds=%d  tiers_with_hidden_surfaces=%d" % [total, bad])
	quit(0)
