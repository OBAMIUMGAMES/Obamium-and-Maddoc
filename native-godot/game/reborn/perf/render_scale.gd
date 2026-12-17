class_name RebornRenderScale
extends RefCounted
## Internal 3D resolution for MATA NUI REBORN: fixed megapixel presets that keep the device aspect ratio.
##
## Why this exists: with the project's stretch mode (canvas_items, expand, 1280x720 base) the ROOT viewport's
## get_texture().get_size() is the window size multiplied by the stretch factor (2304x1440 reads back as 4148x2592 on the
## Galaxy Tab S9 FE: x1.8). Anything derived from that number is wrong: the overlay printed a resolution the GPU never
## rendered, and the "0.66 MP" test computed its 3D scale from it, so it really rendered about 0.20 MP. The real render target
## is Window.size (physical pixels) times scaling_3d_scale; HUD and menus are canvas items and always draw at window size, so
## they stay sharp whatever the 3D scale is.

## Internal 3D resolutions in megapixels (preset 4 is the "native cap": it never exceeds the display, so on a 2.5 MP phone it is native).
const PRESET_MP: Array[float] = [0.66, 1.0, 1.6, 2.3, 3.3]
## Godot clamps scaling_3d_scale to 0.25..2.0; supersampling is never wanted on a phone.
const MIN_SCALE := 0.25
const MAX_SCALE := 1.0
const SETTINGS_PATH := "user://reborn_render.cfg"


## Physical size, in pixels, of the viewport's render target (the window for the root viewport).
## NOT Viewport.get_texture().get_size(): for the root viewport that is multiplied by the canvas_items stretch factor.
static func display_size(vp: Viewport) -> Vector2i:
	if vp is Window:
		return (vp as Window).size
	if vp is SubViewport:
		return (vp as SubViewport).size
	return Vector2i(vp.get_visible_rect().size)


## Size the 3D scene is really rendered at before the upscale to display_size().
static func internal_size(vp: Viewport) -> Vector2i:
	var d := display_size(vp)
	var s := vp.scaling_3d_scale
	return Vector2i(maxi(1, int(float(d.x) * s)), maxi(1, int(float(d.y) * s)))


static func megapixels(size: Vector2i) -> float:
	return float(size.x) * float(size.y) * 1.0e-6


## The 3D scale that renders about [param mp] megapixels at the viewport's aspect ratio, never above native.
static func scale_for_megapixels(vp: Viewport, mp: float) -> float:
	var d := display_size(vp)
	var px := float(d.x) * float(d.y)
	if px <= 0.0:
		return 1.0
	var s := clampf(sqrt(mp * 1.0e6 / px), MIN_SCALE, MAX_SCALE)
	# Within 1.5% of native: stay at exactly 1.0 so no extra upscale pass is run for a difference nobody can see.
	return 1.0 if s > 0.985 else s


## Apply preset [param index] to [param vp] (bilinear upscale); returns the scale that was set.
static func apply_preset(vp: Viewport, index: int) -> float:
	var s := scale_for_megapixels(vp, PRESET_MP[clampi(index, 0, PRESET_MP.size() - 1)])
	set_scale(vp, s)
	return s


static func set_scale(vp: Viewport, s: float) -> void:
	var c := clampf(s, MIN_SCALE, MAX_SCALE)
	if absf(vp.scaling_3d_scale - c) > 0.0005:
		vp.scaling_3d_scale = c


## "1.60 MP  1600x1000" style label for the current state.
static func label(vp: Viewport) -> String:
	var i := internal_size(vp)
	return "%.2f MP  %dx%d" % [megapixels(i), i.x, i.y]


static func load_preset(default_index: int) -> int:
	var cf := ConfigFile.new()
	if cf.load(SETTINGS_PATH) != OK:
		return default_index
	return clampi(int(cf.get_value("render", "preset", default_index)), 0, PRESET_MP.size() - 1)


static func save_preset(index: int) -> void:
	var cf := ConfigFile.new()
	cf.load(SETTINGS_PATH)
	cf.set_value("render", "preset", index)
	cf.save(SETTINGS_PATH)
