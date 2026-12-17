extends SceneTree
## Renders aerial and ground views of the Reborn terrain to production/qa/evidence/reborn/<tag>/.
## godot --path game --rendering-method gl_compatibility --resolution 1280x720 --script ../tests/reborn/terrain_render.gd -- <tag> [view ...]
## Under a software rasteriser this proves the picture, not the frame rate: FPS claims need a device.

const TerrainStreamerRef := preload("res://reborn/terrain/terrain_streamer.gd")
const RebornScatterRef := preload("res://reborn/terrain/scatter.gd")
const FoliageConfigRef := preload("res://reborn/foliage_config.gd")
const RebornMarkersRef := preload("res://reborn/terrain/village_markers.gd")
const RebornWaterRef := preload("res://reborn/water/water_system.gd")

var VIEWS := {
	# aerial: name: [camera position, look-at, load radius (0 = far layer only)]
	"aerial_south": [Vector3(250, 1500, 3700), Vector3(-50, 40, 0), 0],
	"aerial_north": [Vector3(250, 1500, -3600), Vector3(-50, 40, 0), 0],
	"aerial_east": [Vector3(3300, 1300, 0), Vector3(-150, 60, 0), 0],
	"aerial_west": [Vector3(-3300, 1300, -100), Vector3(0, 60, 0), 0],
}
# ground: name: [target x, target z, bearing deg (camera sits at this angle from the target, 0 = east, 90 = south),
#                distance m, eye height above ground m, look-at height above target ground m]
var GROUND := {
	"ihu": [-266.0, -89.0, 60.0, 1500.0, 220.0, -160.0],
	"ta_mangai": [15.0, 385.0, 75.0, 750.0, 70.0, -10.0],
	"ga_naho": [324.0, -594.0, -35.0, 420.0, 14.0, 14.0],
	"po_basin": [-133.0, -1347.0, 35.0, 430.0, 30.0, 18.0],
	"po_enclosure_in": [-290.0, -1347.0, 0.0, 170.0, 8.0, 16.0],
	"po_gate": [47.0, -1332.0, 180.0, 120.0, 6.0, 14.0],
	"po_enclosure_out": [-133.0, -1347.0, 100.0, 520.0, 70.0, 10.0],
	"po_slot": [185.0, -1396.0, 153.0, 75.0, 2.2, 14.0],
	"po_slot_back": [118.0, -1362.0, 333.0, 97.0, 2.2, 10.0],
	"po_wall_mid": [-140.0, -1215.0, 270.0, 130.0, 25.0, 45.0],
	"le_kanae": [-213.0, 1042.0, -70.0, 380.0, 22.0, 30.0],
	"le_eye": [-213.0, 1042.0, -70.0, 45.0, 2.6, 8.0],
	"le_eye2": [-300.0, 1110.0, 20.0, 60.0, 2.6, 10.0],
	"le_medium": [-213.0, 1042.0, -70.0, 170.0, 20.0, 14.0],
	"le_aerial": [-213.0, 1042.0, -70.0, 560.0, 230.0, 0.0],
	# Le-Wahi phase 2 acceptance cameras (positions found with --locate: a Ceiba, the lake bank, a treefall clearing)
	"le_buttress": [-207.6, 1019.4, 200.0, 15.0, 1.8, 4.0],
	"le_under": [-238.2, 1058.0, 330.0, 14.0, 1.2, 0.9],
	"le_river": [-183.0, 1002.0, 90.0, 42.0, 2.0, 1.5],
	"le_clear": [-193.0, 974.0, 150.0, 20.0, 2.0, 4.0],  # treefall gap on flat floor (the old -123,832 camera sat on a 114 m hillside)
	"ko_valley": [-843.0, 0.0, 15.0, 470.0, 40.0, 40.0],
	# close ground cameras used to check per-surface foliage materials (twig shrubs in Ko, pachira in Ga)
	"ko_shrub": [-843.0, 0.0, 15.0, 36.0, 2.6, 1.2],
	"ko_shrub2": [-760.0, 120.0, 100.0, 30.0, 2.4, 1.0],
	"ga_close": [324.0, -594.0, -35.0, 34.0, 2.6, 1.5],
	"kini_nui": [-326.0, 414.0, -80.0, 380.0, 28.0, 30.0],
	"naho_falls": [296.0, -592.0, -80.0, 95.0, 9.0, 12.0],
	"lava_falls": [575.0, 497.0, 150.0, 120.0, 10.0, -8.0],
	"lake_of_fire": [858.0, 104.0, 200.0, 360.0, 50.0, 8.0],
	"kini_fall": [-408.0, 389.0, 180.0, 70.0, 8.0, 4.0],
	"kanae_shore": [-100.0, 980.0, 100.0, 200.0, 8.0, 1.0],
	"naho_shore": [470.0, -560.0, -100.0, 160.0, 30.0, -1.0],
}

func _init() -> void:
	var args := OS.get_cmdline_user_args()
	var tag := args[0] if args.size() > 0 else "m1"
	var names: Array = Array(args.slice(1)).filter(func(a: String) -> bool: return not a.begins_with("--")) if args.size() > 1 else (VIEWS.keys() + GROUND.keys())
	var out := ProjectSettings.globalize_path("res://").path_join("../../production/qa/evidence/reborn/" + tag + "/").simplify_path() + "/"
	DirAccess.make_dir_recursive_absolute(out)

	var env := Environment.new()
	var sky := Sky.new()
	var sm := ProceduralSkyMaterial.new()
	sm.sky_top_color = Color(0.17, 0.34, 0.66)   # deeper zenith (art review 1, section 4.7)
	sm.sky_horizon_color = Color(0.72, 0.76, 0.82)   # = fog colour, so the finite sea fades into the sky without a seam
	sm.ground_horizon_color = Color(0.70, 0.70, 0.72)
	sm.ground_bottom_color = Color(0.36, 0.30, 0.24)
	sky.sky_material = sm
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
	root.add_child(we)
	var sun := DirectionalLight3D.new()
	sun.rotation_degrees = Vector3(-34, -40, 0)
	sun.light_energy = 1.4
	sun.light_color = Color(1.0, 0.91, 0.78)   # ~5000 K key
	root.add_child(sun)

	var terrain: TerrainStreamer = TerrainStreamerRef.new()
	root.add_child(terrain)
	var water: RebornWater = RebornWaterRef.new()
	root.add_child(water)
	var scatter: RebornScatter = RebornScatterRef.new()
	for a in OS.get_cmdline_user_args():
		if a.begins_with("--only="):
			scatter.only_prefixes = PackedStringArray(a.substr(7).split(","))
		elif a.begins_with("--foliage="):
			# feature flags of the foliage pipeline, e.g. --foliage=cell_m=64,lod_fade=dither,custom_data=1 (see reborn/foliage_config.gd)
			scatter.cfg = FoliageConfigRef.parse(a.substr(10))
			print("foliage: ", scatter.cfg.describe())
	scatter.liquid_fn = Callable(water, "liquid")
	root.add_child(scatter)
	scatter.attach(terrain)
	if OS.get_cmdline_user_args().has("--no-merge"):
		scatter.merge_plants = false
	if OS.get_cmdline_user_args().has("--no-scatter"):
		scatter.enabled = false
	# the developer marker layer draws itself only when --village-markers is among the user args
	root.add_child(RebornMarkersRef.new())

	if OS.get_cmdline_user_args().has("--overdraw"):
		root.debug_draw = Viewport.DEBUG_DRAW_OVERDRAW
	var cam := Camera3D.new()
	cam.far = 250000.0
	cam.near = 0.3
	cam.fov = 60
	root.add_child(cam)
	await process_frame
	if OS.get_cmdline_user_args().has("--locate"):
		await _locate(terrain, water, scatter)
		quit()
		return
	for name in names:
		var pos := Vector3.ZERO
		var look := Vector3.ZERO
		if VIEWS.has(name):
			var v: Array = VIEWS[name]
			pos = v[0]
			look = v[1]
			terrain.focus = pos
			water.focus = pos
		elif GROUND.has(name):
			var g: Array = GROUND[name]
			var t := Vector3(g[0], 0.0, g[1])
			var a := deg_to_rad(g[2])
			terrain.load_now(t, 700.0)
			pos = t + Vector3(cos(a), 0.0, sin(a)) * float(g[3])
			terrain.load_now(pos, 700.0)
			pos.y = maxf(terrain.height_at(pos.x, pos.z), 0.0) + float(g[4])
			look = Vector3(t.x, terrain.height_at(t.x, t.z) + float(g[5]), t.z)
			terrain.focus = pos
			water.focus = pos
		else:
			continue
		cam.position = pos
		cam.look_at(look, Vector3.UP)
		for _i in 4:
			await process_frame
		scatter.flush()
		for _i in 3:
			await process_frame
		var img := root.get_texture().get_image()
		img.save_png(out + name + ".png")
		if OS.get_cmdline_user_args().has("--cost"):
			var cc := scatter.debug_cost(pos, (look - pos).normalized())
			var keys := cc.keys()
			keys.sort_custom(func(a: Variant, b: Variant) -> bool: return int(cc[a]) > int(cc[b]))
			for k in keys.slice(0, 14):
				print("   cost ", k, " ", cc[k])
		if OS.get_cmdline_user_args().has("--census"):
			_census(cam)
			print("   scatter stats ", scatter.stats())
		var rs := RenderingServer
		var vp := root.get_viewport()
		print("   passes visible_draws=", vp.get_render_info(Viewport.RENDER_INFO_TYPE_VISIBLE, Viewport.RENDER_INFO_DRAW_CALLS_IN_FRAME), " shadow_draws=", vp.get_render_info(Viewport.RENDER_INFO_TYPE_SHADOW, Viewport.RENDER_INFO_DRAW_CALLS_IN_FRAME), " visible_objects=", vp.get_render_info(Viewport.RENDER_INFO_TYPE_VISIBLE, Viewport.RENDER_INFO_OBJECTS_IN_FRAME))
		print("view ", name, " saved, sectors=", terrain.resident_count(), " props=", scatter.instance_count(), " tris=", rs.get_rendering_info(RenderingServer.RENDERING_INFO_TOTAL_PRIMITIVES_IN_FRAME), " draws=", rs.get_rendering_info(RenderingServer.RENDERING_INFO_TOTAL_DRAW_CALLS_IN_FRAME), " cam=", pos, " look=", look)
	quit()


## Prints candidate camera targets around the Le-Wahi benchmark spot: emergent trees, river banks and clearings.
func _locate(terrain: TerrainStreamer, water: RebornWater, scatter: RebornScatter) -> void:
	var c := Vector2(-213.0, 1042.0)
	terrain.load_now(Vector3(c.x, 0.0, c.y), 900.0)
	for _i in 6:
		await process_frame
	var sm := terrain.sector_m
	var trees: Array[Vector3] = []
	var big: Array[Vector3] = []
	for kind: String in ["rf_ceiba", "rf_gelmi", "rf_banyan", "rf_kobalt", "rf_under_a", "rf_under_b"]:
		var ki := scatter._kind_index(kind)
		if ki < 0 or scatter._meshes[ki] == null:
			continue
		for sx in range(int(floor((c.x - 420.0 - terrain.origin.x) / sm)), int(floor((c.x + 420.0 - terrain.origin.x) / sm)) + 1):
			for sz in range(int(floor((c.y - 420.0 - terrain.origin.y) / sm)), int(floor((c.y + 420.0 - terrain.origin.y) / sm)) + 1):
				for it: Dictionary in scatter._scatter_items(Vector2i(sx, sz), ki):
					var o: Vector3 = (it["t"] as Transform3D).origin
					trees.append(o)
					if kind == "rf_ceiba":
						big.append(o)
	big.sort_custom(func(a: Vector3, b: Vector3) -> bool: return Vector2(a.x, a.z).distance_to(c) < Vector2(b.x, b.z).distance_to(c))
	for o: Vector3 in big.slice(0, 8):
		print("CEIBA ", o.snapped(Vector3(0.1, 0.1, 0.1)), " d=", snappedf(Vector2(o.x, o.z).distance_to(c), 1.0))
	var banks: Array = []
	var clear: Array = []
	var x := c.x - 380.0
	while x <= c.x + 380.0:
		var z := c.y - 380.0
		while z <= c.y + 380.0:
			var h := terrain.height_at(x, z)
			if not is_nan(h) and h > 1.0:
				var lq: Vector2 = water.liquid(Vector3(x, h, z))
				if int(lq.x) == 3:
					for d: Vector2 in [Vector2(12, 0), Vector2(-12, 0), Vector2(0, 12), Vector2(0, -12)]:
						var h2 := terrain.height_at(x + d.x, z + d.y)
						if not is_nan(h2) and int(water.liquid(Vector3(x + d.x, h2, z + d.y)).x) == 1:
							banks.append(Vector3(x, h, z))
							break
					var near := 9999.0
					for t: Vector3 in trees:
						near = minf(near, Vector2(t.x, t.z).distance_to(Vector2(x, z)))
					if near > 30.0:
						clear.append([near, Vector3(x, h, z)])
			z += 10.0
		x += 10.0
	banks.sort_custom(func(a: Vector3, b: Vector3) -> bool: return Vector2(a.x, a.z).distance_to(c) < Vector2(b.x, b.z).distance_to(c))
	for b: Vector3 in banks.slice(0, 10):
		print("BANK ", b.snapped(Vector3(0.1, 0.1, 0.1)), " d=", snappedf(Vector2(b.x, b.z).distance_to(c), 1.0))
	clear = clear.filter(func(q: Array) -> bool: return Vector2(q[1].x, q[1].z).distance_to(c) < 260.0 and float(q[0]) > 24.0)
	clear.sort_custom(func(a: Array, b: Array) -> bool: return float(a[0]) > float(b[0]))
	for q: Array in clear.slice(0, 10):
		print("CLEARING ", (q[1] as Vector3).snapped(Vector3(0.1, 0.1, 0.1)), " nearest_tree=", snappedf(float(q[0]), 1.0), " d=", snappedf(Vector2(q[1].x, q[1].z).distance_to(c), 1.0))
	# treefall gaps on flat forest floor (the scatter's own gap noise above its threshold): the natural clearings of the closed forest
	var gaps: Array = []
	var gx := c.x - 220.0
	while gx <= c.x + 220.0:
		var gz := c.y - 220.0
		while gz <= c.y + 220.0:
			var gh := terrain.height_at(gx, gz)
			if not is_nan(gh) and gh > 3.5 and gh < 30.0:
				var gn: float = scatter._gap_noise.get_noise_2d(gx, gz)
				if gn > 0.42:
					var flat := true
					for d2: Vector2 in [Vector2(7, 0), Vector2(-7, 0), Vector2(0, 7), Vector2(0, -7)]:
						var h3 := terrain.height_at(gx + d2.x, gz + d2.y)
						if is_nan(h3) or absf(h3 - gh) > 1.2:
							flat = false
					if flat:
						gaps.append([gn, Vector3(gx, gh, gz)])
			gz += 8.0
		gx += 8.0
	gaps.sort_custom(func(a: Array, b: Array) -> bool: return float(a[0]) > float(b[0]))
	for q2: Array in gaps.slice(0, 12):
		print("GAP ", (q2[1] as Vector3).snapped(Vector3(0.1, 0.1, 0.1)), " noise=", snappedf(float(q2[0]), 0.01), " d=", snappedf(Vector2(q2[1].x, q2[1].z).distance_to(c), 1.0))


## Draw-call census for the current camera: every geometry instance the frustum and its visibility range keep, grouped by
## mesh (LOD suffix kept, so tiers show separately). One draw per surface in the main pass; shadow casters are counted
## apart because they also draw in the shadow pass. Approximate: Godot culls shadows per cascade, not by the view frustum.
func _census(cam: Camera3D) -> void:
	var ids := RenderingServer.instances_cull_convex(cam.get_frustum(), root.get_world_3d().scenario)
	var groups: Dictionary = {}
	for id: int in ids:
		var gi := instance_from_id(id) as GeometryInstance3D
		if gi == null or not gi.is_visible_in_tree():
			continue
		var mesh: Mesh = null
		var count := 1
		var alpha := false
		if gi is MultiMeshInstance3D:
			var mm := (gi as MultiMeshInstance3D).multimesh
			if mm == null or mm.mesh == null or mm.visible_instance_count == 0 or mm.instance_count == 0:
				continue
			mesh = mm.mesh
			count = mm.instance_count
		elif gi is MeshInstance3D:
			mesh = (gi as MeshInstance3D).mesh
		if mesh == null:
			continue
		var c := gi.global_transform * gi.get_aabb().get_center()
		var dist := c.distance_to(cam.global_position)
		var b := gi.visibility_range_begin
		var e := gi.visibility_range_end
		if dist < b or (e > 0.0 and dist > e):
			continue
		var key := mesh.resource_path.get_file()
		if key == "":
			key = mesh.resource_name
		if key == "":
			key = "%s/%s" % [gi.get_parent().name if gi.get_parent() else "?", gi.name]
			key = key.left(40)
		var surf := mesh.get_surface_count()
		var mat := gi.material_override
		if mat == null and surf > 0:
			mat = mesh.surface_get_material(0)
		if mat is ShaderMaterial and (mat as ShaderMaterial).shader != null:
			var code := (mat as ShaderMaterial).shader.code
			alpha = code.contains("ALPHA_SCISSOR") or code.contains("discard")
		var g: Array = groups.get(key, [0, 0, 0, 0, alpha, 1e9, 0])
		if gi is MultiMeshInstance3D:
			# nearest instance of this chunk to the camera and how many lie within 40 m (from the packed buffer: 12 transform floats first)
			var mmn := (gi as MultiMeshInstance3D).multimesh
			var buf := mmn.buffer
			var stride := buf.size() / maxi(1, mmn.instance_count)
			var gt := gi.global_transform
			for ii in mmn.instance_count:
				var lo := gt * Vector3(buf[ii * stride + 3], buf[ii * stride + 7], buf[ii * stride + 11])
				var dd := lo.distance_to(cam.global_position)
				g[5] = minf(float(g[5]), dd)
				if dd < 40.0:
					g[6] = int(g[6]) + 1
		g[0] = int(g[0]) + surf
		g[1] = int(g[1]) + (surf if gi.cast_shadow != GeometryInstance3D.SHADOW_CASTING_SETTING_OFF else 0)
		g[2] = int(g[2]) + 1
		g[3] = int(g[3]) + count
		groups[key] = g
	var keys := groups.keys()
	keys.sort_custom(func(a: Variant, bb: Variant) -> bool: return int(groups[a][0]) > int(groups[bb][0]))
	var tot := 0
	var sh := 0
	for k: Variant in keys:
		tot += int(groups[k][0])
		sh += int(groups[k][1])
	print("   census main_draws=", tot, " shadow_casting_surfaces=", sh, " groups=", keys.size())
	for k: Variant in keys.slice(0, 40):
		var g: Array = groups[k]
		print("   census ", k, " draws=", g[0], " shadow=", g[1], " nodes=", g[2], " inst=", g[3], " alpha=", g[4])
	# what sits close to the camera: groups with an instance within 40 m, nearest first (diagnoses flat cards / impostors at close range)
	var near: Array = []
	for k: Variant in keys:
		if int(groups[k][6]) > 0:
			near.append(k)
	near.sort_custom(func(a: Variant, bb: Variant) -> bool: return float(groups[a][5]) < float(groups[bb][5]))
	for k: Variant in near.slice(0, 24):
		print("   near ", k, " min_d=", snappedf(float(groups[k][5]), 0.1), " n40=", groups[k][6])
