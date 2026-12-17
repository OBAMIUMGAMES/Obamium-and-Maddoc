class_name RebornDiag
extends RefCounted
## Independent runtime switches for performance diagnosis. They are measuring tools, NOT graphics settings: the production state is
## every switch ON (true) and a build that never touches this class is unchanged.
##
## Each switch removes ONE cost and leaves the rest of the frame as it was, so the frame-time difference between "all on" and "one
## off" is that subsystem's share. Where a switch replaces a shader it swaps in a minimal one with the same vertices (terrain, foliage)
## rather than zeroing a uniform, because zeroing does not remove ALU work.
##
##   terrain_geo   terrain sectors and the far layer are not drawn at all (vertex + raster + fragment)
##   terrain_far   the island-wide far layer alone
##   terrain_mat   terrain fragment: real shader vs flat (same vertices, same lights; no procedural noise, no scan taps)
##   water_sea     sea rings, lakes, marsh        water_flow   rivers, falls, foam        lava   lava river, lava falls, Lake of Fire
##   lights        the omni lights (lava glow, falls)           mists   mist particles
##   shadows       sun shadow map (cast and receive)
##   veg           every vegetation MultiMesh      veg_mat   foliage fragment: real vs flat opaque two-sided unlit
##   veg_wind      foliage wind in the vertex stage (branch skipped, not zeroed)
##   hero / enemies   character rendering          ai   enemy update + animation         physics   the 3D physics server step
##   atmos         fog, procedural sky and sky ambient (plain colour background and flat ambient instead)
##   post          filmic tonemap (linear instead)
##
## Switches that act on streamed content (enemies spawned later, sectors loaded later) are re-applied by tick().

const KEYS: Array[String] = ["terrain_geo", "terrain_far", "terrain_mat", "water_sea", "water_flow", "lava", "lights", "mists",
	"shadows", "veg", "veg_mat", "veg_wind", "hero", "enemies", "ai", "physics", "atmos", "post"]

const LABELS := {
	"terrain_geo": "Terrain geometry", "terrain_far": "Far terrain layer", "terrain_mat": "Terrain material",
	"water_sea": "Sea + lakes", "water_flow": "Rivers + falls", "lava": "Lava", "lights": "Omni lights", "mists": "Mist particles",
	"shadows": "Sun shadows", "veg": "Vegetation", "veg_mat": "Foliage material", "veg_wind": "Foliage wind",
	"hero": "Hero render", "enemies": "Enemy render", "ai": "Enemy AI + anim", "physics": "Physics step",
	"atmos": "Fog / sky / ambient", "post": "Tonemap",
}

## key -> true while that subsystem is enabled (the production state).
var on: Dictionary = {}
var game: Node3D
var _acc := 0.0


func _init(g: Node3D) -> void:
	game = g
	for k in KEYS:
		on[k] = true


## Turn one subsystem on or off and apply it immediately.
func set_switch(key: String, enabled: bool) -> void:
	if not on.has(key):
		return
	on[key] = enabled
	_apply(key)


func toggle(key: String) -> void:
	set_switch(key, not bool(on[key]))


## Enable or disable every switch at once.
func set_all(enabled: bool) -> void:
	for k in KEYS:
		on[k] = enabled
	apply_all()


## Make exactly the listed switches OFF and every other one ON.
func set_off(off_keys: Array) -> void:
	for k in KEYS:
		on[k] = not off_keys.has(k)
	apply_all()


## Make exactly the listed switches ON and every other one OFF (the incremental benchmark starts from an empty world).
func set_on_only(on_keys: Array) -> void:
	for k in KEYS:
		on[k] = on_keys.has(k)
	apply_all()


func apply_all() -> void:
	for k in KEYS:
		_apply(k)


func off_list() -> Array[String]:
	var out: Array[String] = []
	for k in KEYS:
		if not on[k]:
			out.append(k)
	return out


## "all on" or "off: shadows lights" for the benchmark rows and the panel.
func summary() -> String:
	var o := off_list()
	return "all on" if o.is_empty() else "off: " + " ".join(PackedStringArray(o))


## Re-apply the switches whose targets are created at run time (enemies of a new wave, a new hero node).
func tick(dt: float) -> void:
	_acc += dt
	if _acc < 0.25:
		return
	_acc = 0.0
	_apply("enemies")
	game.diag_hero_hidden = not on["hero"]
	game.diag_ai_off = not on["ai"]


func _apply(key: String) -> void:
	var enabled: bool = on[key]
	match key:
		"terrain_geo":
			game.terrain.visible = enabled
		"terrain_far":
			game.terrain.set_far_visible(enabled)
		"terrain_mat":
			game.terrain.set_diag_flat(not enabled)
		"water_sea":
			game.water.set_diag_visible("sea", enabled)
		"water_flow":
			game.water.set_diag_visible("flow", enabled)
		"lava":
			game.water.set_diag_visible("lava", enabled)
		"lights":
			game.water.diag_lights_off = not enabled
		"mists":
			game.water.diag_mists_off = not enabled
		"shadows":
			game.sun.shadow_enabled = enabled
		"veg":
			game.scatter.visible = enabled
		"veg_mat":
			game.scatter.set_diag_flat(not enabled)
		"veg_wind":
			game.scatter.set_diag_wind(enabled)
		"hero":
			game.diag_hero_hidden = not enabled
			if game.hero:
				game.hero.visible = enabled and game.camera_span > 1.3
		"enemies":
			for e in game.enemies:
				if is_instance_valid(e):
					e.visible = enabled
		"ai":
			game.diag_ai_off = not enabled
		"physics":
			PhysicsServer3D.set_active(enabled)
		"atmos":
			game.env.fog_enabled = enabled
			game.env.background_mode = Environment.BG_SKY if enabled else Environment.BG_COLOR
			game.env.background_color = Color(0.55, 0.62, 0.74)
			game.env.ambient_light_source = Environment.AMBIENT_SOURCE_SKY if enabled else Environment.AMBIENT_SOURCE_COLOR
			game.env.ambient_light_color = Color(0.58, 0.63, 0.72)
		"post":
			game.env.tonemap_mode = Environment.TONE_MAPPER_FILMIC if enabled else Environment.TONE_MAPPER_LINEAR
