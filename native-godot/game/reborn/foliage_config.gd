class_name FoliageConfig
extends RefCounted
## Feature flags of the foliage pipeline (see design/mata-nui-reborn/foliage/FOLIAGE-SYSTEM.md).
##
## Every flag defaults to the behaviour the scatter had before the flag existed, so a default-constructed config changes nothing.
## A flag's default is only flipped, in its own commit, once the benchmark harness shows an advantage on the target class of device.
## One instance is owned by RebornScatter as [code]cfg[/code]; assign it BEFORE the scatter enters the tree (materials and tiers read
## it while they build). The harnesses take it from a command line argument:
## [codeblock]
## godot ... -- <tag> le_eye --foliage=cell_m=64,lod_fade=dither,custom_data=1
## var scatter: RebornScatter = RebornScatter.new()
## scatter.cfg = FoliageConfig.parse("cell_m=64,lod_fade=dither,custom_data=1")
## print(scatter.cfg.describe())   # cell_m=64 lod_fade=dither custom_data=1 ...
## [/codeblock]

## Flag name -> allowed values, for the string flags. Used by [method parse] and by tools that enumerate the benchmark matrix.
const CHOICES := {
	"cell_m": [0, 32, 64, 128],
	"lod_fade": ["native", "off", "dither"],
	"wind": ["legacy", "v2", "off"],
	"imp_views": [24, 4],
	"upload": ["bulk", "per_instance"],
	"tint": ["legacy", "ground"],
	"aabb": ["legacy", "conservative"],
}

## MultiMesh cell edge in metres inside a 256 m sector. 0 keeps the per-tier grid (32/64/128/256 by the tier's reach).
var cell_m := 0
## "native" keeps VISIBILITY_RANGE_FADE_SELF; "off" hard-cuts with the visibility-range margins as hysteresis;
## "dither" is the complementary shader dither (per-instance uniforms lod_in / lod_out).
var lod_fade := "native"
## Bake CUSTOM.xyzw (canopy sun access, ambient occlusion, wind phase, stiffness jitter): 20-float instance buffers.
var custom_data := false
## "legacy" (per-shader sin sway), "v2" (foliage_wind.gdshaderinc), "off" (no wind at all).
var wind := "legacy"
## Impostor atlas layout: 24 = 8 azimuth x 3 elevation, 4 = 4 azimuth x 1 ring with a two-view blend.
var imp_views := 24
## "bulk" writes MultiMesh.buffer once per cell; "per_instance" uses set_instance_transform / color / custom_data (benchmark only).
var upload := "bulk"
## "legacy" = per-kind tint x random only; "ground" = biome x moisture x sediment x altitude from foliage_bake.gd.
var tint := "legacy"
## "legacy" = per tier, 40 m margin, no wind term; "conservative" = one AABB per cell covering every LOD tier and the wind displacement.
## Default "conservative" since LE2 (production/polish/foliage-bench-2026-12-17.md: 34-41 % fewer draws and 18-25 % fewer triangles at the
## four Le-Wahi cameras, mean luma identical, differences only wind shimmer); "legacy" stays selectable for A/B (aabb=legacy).
var aabb := "conservative"
## Thin out candidates around reserved settlement footprints and route corridors (foliage_exclusion.gd, feathered); changes WHERE plants stand, so off by default.
var exclude := false
## Human readable list of everything [method parse] did not understand (unknown key, value outside [constant CHOICES]).
var problems: PackedStringArray = PackedStringArray()


## Parse "k=v,k=v" (whitespace tolerated, empty string = defaults). Unknown keys and invalid values keep the default and are
## recorded in [member problems] and reported with push_warning; they never abort.
## [codeblock]
## var c := FoliageConfig.parse("cell_m=64,lod_fade=dither,custom_data=1")
## assert(c.cell_m == 64 and c.lod_fade == "dither" and c.custom_data)
## [/codeblock]
static func parse(s: String) -> FoliageConfig:
	var c := FoliageConfig.new()
	for part: String in s.split(",", false):
		var kv: PackedStringArray = part.strip_edges().split("=", true, 1)
		if kv.size() != 2:
			c._problem("expected key=value, got '%s'" % part)
			continue
		c._apply(kv[0].strip_edges().to_lower(), kv[1].strip_edges())
	return c


## One line "k=v k=v ..." with every flag, in a stable order (log files, benchmark row labels).
func describe() -> String:
	return "cell_m=%d lod_fade=%s custom_data=%d wind=%s imp_views=%d upload=%s tint=%s aabb=%s exclude=%d" % [
		cell_m, lod_fade, 1 if custom_data else 0, wind, imp_views, upload, tint, aabb, 1 if exclude else 0]


## True when every flag has its default (the shipped configuration; pass aabb=legacy with the rest default for the pre-flag behaviour).
func is_default() -> bool:
	return cell_m == 0 and lod_fade == "native" and not custom_data and wind == "legacy" and imp_views == 24 \
		and upload == "bulk" and tint == "legacy" and aabb == "conservative" and not exclude


func _apply(k: String, v: String) -> void:
	match k:
		"cell_m":
			_set_choice(k, v.to_int() if v.is_valid_int() else -1)
		"imp_views":
			_set_choice(k, v.to_int() if v.is_valid_int() else -1)
		"custom_data", "exclude":
			var b := _to_bool(v)
			if b < 0:
				_problem("%s: '%s' is not a bool (0/1/true/false/on/off)" % [k, v])
			else:
				set(k, b == 1)
		"lod_fade", "wind", "upload", "tint", "aabb":
			_set_choice(k, v.to_lower())
		_:
			_problem("unknown flag '%s'" % k)


func _set_choice(k: String, v: Variant) -> void:
	if not (CHOICES[k] as Array).has(v):
		_problem("%s: '%s' is not one of %s" % [k, v, CHOICES[k]])
		return
	set(k, v)


## 1 true, 0 false, -1 not a bool.
func _to_bool(v: String) -> int:
	match v.to_lower():
		"1", "true", "on", "yes":
			return 1
		"0", "false", "off", "no":
			return 0
	return -1


func _problem(msg: String) -> void:
	problems.append(msg)
	push_warning("FoliageConfig: " + msg)
