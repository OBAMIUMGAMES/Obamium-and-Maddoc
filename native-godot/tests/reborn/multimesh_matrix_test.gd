extends SceneTree
## Minimal gl_compatibility check of what a MultiMesh instance exposes to a spatial shader, run BEFORE the foliage system relies on it:
##   MODEL_MATRIX[3] (instance origin, node transform included?), COLOR (vertex colour x instance colour?), INSTANCE_CUSTOM,
##   and the documented MultiMesh.buffer layout (12 transform floats, 4 colour, 4 custom).
## godot --path . --rendering-method gl_compatibility --resolution 640x360 --script ../tests/reborn/multimesh_matrix_test.gd
## Prints one PASS/FAIL line per probe; exit code 1 when any FAIL.

const SHADER_CODE := """
shader_type spatial;
render_mode unshaded, cull_disabled;
uniform int mode = 0;
varying vec4 v_col;
varying vec4 v_cust;
varying vec3 v_org;
void vertex() {
	v_col = COLOR;
	v_cust = INSTANCE_CUSTOM;
	v_org = MODEL_MATRIX[3].xyz;
}
void fragment() {
	if (mode == 0) { ALBEDO = v_col.rgb; }
	else if (mode == 1) { ALBEDO = v_cust.rgb; }
	else if (mode == 2) { ALBEDO = vec3(v_org.x / 10.0 + 0.5, v_org.y / 10.0 + 0.5, v_org.z / 10.0 + 0.5); }
	else if (mode == 3) { ALBEDO = vec3(v_col.a, v_cust.a, 0.0); }
	else { ALBEDO = vec3(0.05, 0.1, 0.2); }   // constant: separates the framebuffer path from the instance data
}
"""

const NODE_POS := Vector3(0.5, 0.0, 0.0)
const VERT_COL := Color(0.2, 0.4, 0.8, 0.6)
var _fails := 0


func _quad() -> ArrayMesh:
	var a := []
	a.resize(Mesh.ARRAY_MAX)
	a[Mesh.ARRAY_VERTEX] = PackedVector3Array([Vector3(-1, -1, 0), Vector3(1, -1, 0), Vector3(1, 1, 0), Vector3(-1, 1, 0)])
	a[Mesh.ARRAY_COLOR] = PackedColorArray([VERT_COL, VERT_COL, VERT_COL, VERT_COL])
	a[Mesh.ARRAY_TEX_UV] = PackedVector2Array([Vector2(0, 1), Vector2(1, 1), Vector2(1, 0), Vector2(0, 0)])
	a[Mesh.ARRAY_INDEX] = PackedInt32Array([0, 1, 2, 0, 2, 3])
	var m := ArrayMesh.new()
	m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, a)
	return m


## gl_compatibility writes linear values straight into the 8-bit framebuffer (no sRGB encode on this path) and the dark end reads
## ~0.02 low even for a constant (probe 4), so expected values are linear and compared within a 0.03 tolerance.
func _srgb(c: float) -> float:
	return c


func _check(name: String, got: Color, want: Color, tol: float = 0.03) -> void:
	var ok := absf(got.r - want.r) < tol and absf(got.g - want.g) < tol and absf(got.b - want.b) < tol
	if not ok:
		_fails += 1
	print("%s %s got=(%.3f %.3f %.3f) want=(%.3f %.3f %.3f)" % ["PASS" if ok else "FAIL", name, got.r, got.g, got.b, want.r, want.g, want.b])


func _initialize() -> void:
	var cam := Camera3D.new()
	cam.projection = Camera3D.PROJECTION_ORTHOGONAL
	cam.size = 8.0
	cam.position = Vector3(0, 1, 10)
	root.add_child(cam)
	cam.current = true
	var sh := Shader.new()
	sh.code = SHADER_CODE
	var mat := ShaderMaterial.new()
	mat.shader = sh
	var origins := [Vector3(-3, 0, 0), Vector3(0, 1, 0), Vector3(3, 2, 0)]
	var cols := [Color(1.0, 0.5, 0.25, 0.5), Color(0.5, 1.0, 0.5, 0.5), Color(0.25, 0.25, 1.0, 0.5)]
	var cust := [Color(0.9, 0.1, 0.3, 0.7), Color(0.1, 0.8, 0.2, 0.7), Color(0.3, 0.3, 0.9, 0.7)]
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.use_colors = true
	mm.use_custom_data = true
	mm.mesh = _quad()
	mm.instance_count = 3
	var buf := PackedFloat32Array()
	buf.resize(3 * 20)
	for i in 3:
		var o: Vector3 = origins[i]
		var c: Color = cols[i]
		var u: Color = cust[i]
		var b := i * 20
		# rows of the 3x4 transform: basis row x then origin.x, etc.
		buf[b + 0] = 1.0; buf[b + 1] = 0.0; buf[b + 2] = 0.0; buf[b + 3] = o.x
		buf[b + 4] = 0.0; buf[b + 5] = 1.0; buf[b + 6] = 0.0; buf[b + 7] = o.y
		buf[b + 8] = 0.0; buf[b + 9] = 0.0; buf[b + 10] = 1.0; buf[b + 11] = o.z
		buf[b + 12] = c.r; buf[b + 13] = c.g; buf[b + 14] = c.b; buf[b + 15] = c.a
		buf[b + 16] = u.r; buf[b + 17] = u.g; buf[b + 18] = u.b; buf[b + 19] = u.a
	mm.buffer = buf
	var mmi := MultiMeshInstance3D.new()
	mmi.multimesh = mm
	mmi.material_override = mat
	mmi.position = NODE_POS
	root.add_child(mmi)
	await process_frame
	await process_frame
	for mode in 5:
		mat.set_shader_parameter("mode", mode)
		await process_frame
		await process_frame
		await process_frame
		var img := root.get_texture().get_image()
		var w := img.get_width()
		var h := img.get_height()
		var worldw := 8.0 * float(w) / float(h)
		for i in 3:
			var o: Vector3 = origins[i] + NODE_POS
			var px := int(w * 0.5 + (o.x - cam.position.x) / worldw * w)
			var py := int(h * 0.5 - (o.y - cam.position.y) / 8.0 * h)
			var got := img.get_pixel(clampi(px, 0, w - 1), clampi(py, 0, h - 1))
			var want := Color()
			var label := ""
			match mode:
				0:
					label = "COLOR(vertex x instance) inst%d" % i
					want = Color(_srgb(VERT_COL.r * (cols[i] as Color).r), _srgb(VERT_COL.g * (cols[i] as Color).g), _srgb(VERT_COL.b * (cols[i] as Color).b))
				1:
					label = "INSTANCE_CUSTOM.rgb inst%d" % i
					var u: Color = cust[i]
					want = Color(_srgb(u.r), _srgb(u.g), _srgb(u.b))
				2:
					label = "MODEL_MATRIX[3] (node transform included) inst%d" % i
					want = Color(_srgb(o.x / 10.0 + 0.5), _srgb(o.y / 10.0 + 0.5), _srgb(o.z / 10.0 + 0.5))
				4:
					label = "constant (0.05 0.1 0.2) through the framebuffer inst%d" % i
					want = Color(0.05, 0.1, 0.2)
				_:
					label = "alpha channels COLOR.a x instance, CUSTOM.a inst%d" % i
					want = Color(_srgb(VERT_COL.a * (cols[i] as Color).a), _srgb((cust[i] as Color).a), 0.0)
			_check(label, got, want)
	mmi.queue_free()
	await process_frame
	await _probe_instance_uniform(cam)
	await _probe_discard_scissor(cam)
	await _probe_dither_pattern(cam)
	await _probe_visibility_range(cam)
	await _probe_foliage_lod(cam)
	await _probe_wind(cam)
	await _probe_instance_uniform_scale(cam)
	await _probe_atlas4(cam)
	print("RESULT %s (%d failing probes)" % ["OK" if _fails == 0 else "FAIL", _fails])
	quit(1 if _fails > 0 else 0)


# ---------------------------------------------------------------------------------------------------------------------
# Foliage probes (FOL-1): what the foliage shaders may rely on in gl_compatibility. Informational lines start with INFO.
# ---------------------------------------------------------------------------------------------------------------------

const IU_SHADER := """
shader_type spatial;
render_mode unshaded, cull_disabled;
instance uniform vec2 iu = vec2(0.25, 0.75);
uniform int mode = 0;
varying vec2 v_iu;
void vertex() { v_iu = iu; }
void fragment() {
	if (mode == 0) { ALBEDO = vec3(v_iu, 0.0); }   // instance uniform read in the vertex stage, passed as a varying
	else { ALBEDO = vec3(iu, 0.0); }               // instance uniform read in the fragment stage
}
"""

const SCISSOR_SHADER := """
shader_type spatial;
render_mode unshaded, cull_disabled;
uniform int mode = 0;
void fragment() {
	if (mode == 1) { if (FRAGCOORD.x < VIEWPORT_SIZE.x * 0.5) { discard; } }
	ALBEDO = vec3(1.0, 0.0, 0.0);
	ALPHA = UV.y < 0.5 ? 0.8 : 0.2;     // UV.y < 0.5 is the top half of the quad
	ALPHA_SCISSOR_THRESHOLD = 0.5;
	if (mode == 0) { if (FRAGCOORD.x < VIEWPORT_SIZE.x * 0.5) { discard; } }
}
"""

const DITHER_SHADER := """
shader_type spatial;
render_mode unshaded, cull_disabled;
uniform int pattern = 0;   // 0 4x4 Bayer from a const array, 1 interleaved gradient noise
uniform int layer = 0;     // 0 keeps t < f (red), 1 keeps t >= f (green)
uniform float f = 0.5;
const float B4[16] = float[16](0.0, 8.0, 2.0, 10.0, 12.0, 4.0, 14.0, 6.0, 3.0, 11.0, 1.0, 9.0, 15.0, 7.0, 13.0, 5.0);
float bayer4(vec2 p) {
	int x = int(p.x) & 3;
	int y = int(p.y) & 3;
	return (B4[y * 4 + x] + 0.5) / 16.0;
}
float ign(vec2 p) {
	return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715))));
}
void fragment() {
	float t = pattern == 0 ? bayer4(FRAGCOORD.xy) : ign(FRAGCOORD.xy);
	if (layer == 0) { if (!(t < f)) { discard; } ALBEDO = vec3(1.0, 0.0, 0.0); }
	else { if (t < f) { discard; } ALBEDO = vec3(0.0, 1.0, 0.0); }
}
"""

const WHITE_SHADER := """
shader_type spatial;
render_mode unshaded, cull_disabled;
void fragment() { ALBEDO = vec3(1.0); }
"""

var _extra: Array[Node] = []


func _info(msg: String) -> void:
	print("INFO ", msg)


func _flag(name: String, ok: bool, detail: String = "") -> void:
	if not ok:
		_fails += 1
	print("%s %s %s" % ["PASS" if ok else "FAIL", name, detail])


func _clear_extra() -> void:
	for n in _extra:
		if is_instance_valid(n):
			n.queue_free()
	_extra.clear()


func _frames(n: int = 3) -> void:
	for _i in n:
		await process_frame


func _shot() -> Image:
	await _frames(3)
	var img := root.get_texture().get_image()
	img.convert(Image.FORMAT_RGBA8)
	return img


func _mmi(mat: Material, pos: Vector3, count: int = 1, mesh: Mesh = null) -> MultiMeshInstance3D:
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.mesh = mesh if mesh != null else _quad()
	mm.instance_count = count
	for i in count:
		mm.set_instance_transform(i, Transform3D(Basis.IDENTITY, Vector3(float(i) * 0.0, 0.0, 0.0)))
	var n := MultiMeshInstance3D.new()
	n.multimesh = mm
	n.material_override = mat
	n.position = pos
	root.add_child(n)
	_extra.append(n)
	return n


func _mat(code: String) -> ShaderMaterial:
	var sh := Shader.new()
	sh.code = code
	var m := ShaderMaterial.new()
	m.shader = sh
	return m


func _px(img: Image, cam: Camera3D, x: float, y: float) -> Color:
	var w := img.get_width()
	var h := img.get_height()
	var worldw := cam.size * float(w) / float(h)
	return img.get_pixel(clampi(int(w * 0.5 + (x - cam.position.x) / worldw * w), 0, w - 1), clampi(int(h * 0.5 - (y - cam.position.y) / cam.size * h), 0, h - 1))


## Pixels of the central square (side [param side_px]) that are red / green / white / anything else.
func _classify(img: Image, side_px: int) -> Dictionary:
	var w := img.get_width()
	var h := img.get_height()
	var r := Rect2i((w - side_px) / 2, (h - side_px) / 2, side_px, side_px)
	var d := img.get_region(r).get_data()
	var out := {"red": 0, "green": 0, "blue": 0, "white": 0, "other": 0}
	var i := 0
	while i < d.size():
		var cr := d[i]
		var cg := d[i + 1]
		var cb := d[i + 2]
		if cr > 200 and cg < 60 and cb < 60:
			out["red"] += 1
		elif cg > 200 and cr < 60 and cb < 60:
			out["green"] += 1
		elif cb > 200 and cr < 60 and cg < 60:
			out["blue"] += 1
		elif cr > 200 and cg > 200 and cb > 200:
			out["white"] += 1
		else:
			out["other"] += 1
		i += 4
	return out


# (a) `instance uniform` on MultiMeshInstance3D: three MMIs, ONE ShaderMaterial, different per-node values.
func _probe_instance_uniform(cam: Camera3D) -> void:
	cam.projection = Camera3D.PROJECTION_ORTHOGONAL
	cam.size = 8.0
	cam.position = Vector3(0, 1, 10)
	var mat := _mat(IU_SHADER)
	var pos := [Vector3(-3, 1, 0), Vector3(0, 1, 0), Vector3(3, 1, 0)]
	var nodes: Array[MultiMeshInstance3D] = []
	for p: Vector3 in pos:
		nodes.append(_mmi(mat, p))
	nodes[0].set_instance_shader_parameter("iu", Vector2(0.9, 0.1))
	nodes[1].set_instance_shader_parameter("iu", Vector2(0.2, 0.6))
	# nodes[2] keeps the default (0.25, 0.75)
	var want := [Vector2(0.9, 0.1), Vector2(0.2, 0.6), Vector2(0.25, 0.75)]
	for mode in 2:
		mat.set_shader_parameter("mode", mode)
		var img := await _shot()
		for i in 3:
			var wv: Vector2 = want[i]
			_check("(a) instance uniform vec2 on a MultiMeshInstance3D, %s stage, node %d" % ["vertex" if mode == 0 else "fragment", i], _px(img, cam, (pos[i] as Vector3).x, 1.0), Color(wv.x, wv.y, 0.0))
	nodes[0].set_instance_shader_parameter("iu", Vector2(0.1, 0.9))
	var img2 := await _shot()
	_check("(a) instance uniform updated at runtime on node 0", _px(img2, cam, -3.0, 1.0), Color(0.1, 0.9, 0.0))
	_check("(a) ... node 1 unaffected by node 0's update", _px(img2, cam, 0.0, 1.0), Color(0.2, 0.6, 0.0))
	_clear_extra()
	await _frames(2)


# (c) discard together with ALPHA_SCISSOR_THRESHOLD, in either order; kept pixels must be opaque (no blending).
func _probe_discard_scissor(cam: Camera3D) -> void:
	cam.projection = Camera3D.PROJECTION_ORTHOGONAL
	cam.size = 2.0
	cam.position = Vector3(0, 0, 10)
	var mat := _mat(SCISSOR_SHADER)
	_mmi(mat, Vector3.ZERO)
	for mode in 2:
		mat.set_shader_parameter("mode", mode)
		var img := await _shot()
		var w := img.get_width()
		var h := img.get_height()
		var s := float(h) * 0.25
		var cx := float(w) * 0.5
		var cy := float(h) * 0.5
		var tl := img.get_pixel(int(cx - s), int(cy - s))
		var bl := img.get_pixel(int(cx - s), int(cy + s))
		var tr := img.get_pixel(int(cx + s), int(cy - s))
		var br := img.get_pixel(int(cx + s), int(cy + s))
		var vis := func(c: Color) -> bool: return c.r > 0.9 and c.g < 0.1 and c.b < 0.1
		# expected: only the top-right (alpha 0.8, right half) survives, fully opaque red
		var ok: bool = (not vis.call(tl)) and (not vis.call(bl)) and vis.call(tr) and (not vis.call(br))
		_flag("(c) discard + ALPHA_SCISSOR_THRESHOLD in one shader (discard %s the scissor assignment)" % ("after" if mode == 0 else "before"), ok, "tl=%s bl=%s tr=%s br=%s" % [tl.to_html(false), bl.to_html(false), tr.to_html(false), br.to_html(false)])
	_clear_extra()
	await _frames(2)


# (d) FRAGCOORD-based thresholds: coverage of an ordered 4x4 Bayer and of interleaved gradient noise, and exact complement.
func _probe_dither_pattern(cam: Camera3D) -> void:
	cam.projection = Camera3D.PROJECTION_ORTHOGONAL
	cam.size = 2.0
	cam.position = Vector3(0, 0, 10)
	var sh := Shader.new()
	sh.code = DITHER_SHADER
	var ma := ShaderMaterial.new()
	ma.shader = sh
	ma.set_shader_parameter("layer", 0)
	var mb := ShaderMaterial.new()
	mb.shader = sh
	mb.set_shader_parameter("layer", 1)
	_mmi(ma, Vector3(0, 0, 0.05))
	_mmi(mb, Vector3(0, 0, -0.05))
	var side := 256
	var n := side * side
	for pattern in 2:
		var worst_cov := 0.0
		var comp_ok := true
		var exact_ok := true
		for j in 17:
			var f := float(j) / 16.0
			for m: ShaderMaterial in [ma, mb]:
				m.set_shader_parameter("pattern", pattern)
				m.set_shader_parameter("f", f)
			var img := await _shot()
			var c := _classify(img, side)
			var red := int(c["red"])
			var green := int(c["green"])
			if red + green != n:
				comp_ok = false
			if pattern == 0 and red != int(round(f * float(n))):
				exact_ok = false
			worst_cov = maxf(worst_cov, absf(float(red) / float(n) - f))
		if pattern == 0:
			_flag("(d) FRAGCOORD 4x4 Bayer (const float[16], int & 3, no trig): keep-fraction == f exactly for f = 0, 1/16 .. 1", exact_ok)
		else:
			_flag("(d) FRAGCOORD interleaved gradient noise (no trig): keep-fraction within 0.02 of f", worst_cov < 0.02, "worst |cov - f| = %.4f" % worst_cov)
		_flag("(d) complement (A keeps t < f, B keeps t >= f): red + green == every pixel, no gap and no overlap, pattern %d" % pattern, comp_ok)
	_clear_extra()
	await _frames(2)


# (b) What visibility_range_fade_mode does in gl_compatibility: coverage of a 2 m quad against distance, ortho camera so the size is constant.
func _probe_visibility_range(cam: Camera3D) -> void:
	cam.projection = Camera3D.PROJECTION_ORTHOGONAL
	cam.size = 4.0
	var mat := _mat(WHITE_SHADER)
	var dists: Array[float] = []
	var d := 24.0
	while d <= 58.01:
		dists.append(d)
		d += 2.0
	# reference: fully visible
	cam.position = Vector3(0, 0, 10)
	var ref_node := _mmi(mat, Vector3.ZERO)
	var img0 := await _shot()
	var side := int(float(img0.get_height()) / cam.size * 2.0 * 0.9)
	var full := float(int(_classify(img0, side)["white"]))
	ref_node.queue_free()
	_extra.erase(ref_node)
	var results: Dictionary = {}
	# end range 40 m, margin 10 m; then begin range 40 m, margin 10 m
	for edge in ["end", "begin"]:
		for fade in [GeometryInstance3D.VISIBILITY_RANGE_FADE_DISABLED, GeometryInstance3D.VISIBILITY_RANGE_FADE_SELF]:
			for dirn in ["out", "in"]:   # out: camera walks away (24 -> 58), in: camera walks back (58 -> 24)
				var node := _mmi(mat, Vector3.ZERO)
				if edge == "end":
					node.visibility_range_end = 40.0
					node.visibility_range_end_margin = 10.0
				else:
					node.visibility_range_begin = 40.0
					node.visibility_range_begin_margin = 10.0
				node.visibility_range_fade_mode = fade
				var seq := dists.duplicate()
				if dirn == "in":
					seq.reverse()
				var covs: Array[float] = []
				for dd: float in seq:
					cam.position = Vector3(0, 0, dd)
					await _frames(2)
					var img := await _shot()
					covs.append(float(int(_classify(img, side)["white"])) / full)
				var line := ""
				var frac := false
				var switch_at := -1.0
				for i in covs.size():
					line += "%.0f:%.2f " % [seq[i], covs[i]]
					if covs[i] > 0.05 and covs[i] < 0.95:
						frac = true
					if i > 0 and absf(covs[i] - covs[i - 1]) > 0.5 and switch_at < 0.0:
						switch_at = (float(seq[i]) + float(seq[i - 1])) * 0.5
				var key := "%s %s walk-%s" % [edge, "FADE_DISABLED" if fade == GeometryInstance3D.VISIBILITY_RANGE_FADE_DISABLED else "FADE_SELF", dirn]
				results[key] = [frac, switch_at]
				_info("VISRANGE %s: coverage by distance  %s" % [key, line])
				node.queue_free()
				_extra.erase(node)
				await _frames(2)
	for key: String in results:
		var r: Array = results[key]
		var kind := "DITHERS (fractional coverage)" if bool(r[0]) else ("POPS (binary, switches near %.1f m)" % float(r[1]) if float(r[1]) > 0.0 else "IGNORED (no change over 24..58 m)")
		_info("VISRANGE verdict %s -> %s" % [key, kind])
	var any_frac := false
	for key: String in results:
		if bool((results[key] as Array)[0]):
			any_frac = true
	_flag("(b) VISIBILITY_RANGE_FADE_SELF does NOT dither in gl_compatibility (documented: needs Forward+); shaders must not rely on it", not any_frac)
	var dis_out: Array = results["end FADE_DISABLED walk-out"]
	var dis_in: Array = results["end FADE_DISABLED walk-in"]
	_info("VISRANGE end hysteresis (FADE_DISABLED, end 40 m, margin 10 m): hides at %.1f m walking away, shows again at %.1f m walking back" % [float(dis_out[1]), float(dis_in[1])])
	cam.position = Vector3(0, 0, 10)
	_clear_extra()
	await _frames(2)


const LOD_TEST_SHADER := """
shader_type spatial;
render_mode unshaded, cull_disabled;
#include "res://reborn/shaders/foliage_lod.gdshaderinc"
uniform vec3 col = vec3(1.0, 0.0, 0.0);
void vertex() { fol_lod = fol_lod_level(MODEL_MATRIX[3].xyz, INV_VIEW_MATRIX[3].xyz); }
void fragment() {
	if (fol_lod_drop(fol_lod, FRAGCOORD.xy)) { discard; }
	ALBEDO = col;
}
"""

const WIND_TEST_SHADER := """
shader_type spatial;
render_mode unshaded, cull_disabled;
#include "res://reborn/shaders/foliage_wind.gdshaderinc"
uniform float t_off = 0.0;
void vertex() { VERTEX += fol_wind_v2(VERTEX, COLOR.a, 1.0, 1.0, 1.0, MODEL_MATRIX, INSTANCE_CUSTOM, INV_VIEW_MATRIX[3].xyz, t_off); }
void fragment() { ALBEDO = vec3(1.0); }
"""


# Instance uniforms at scale: every node whose material has instance uniforms reserves slots of one 4096-item buffer in gl_compatibility.
func _probe_instance_uniform_scale(cam: Camera3D) -> void:
	cam.projection = Camera3D.PROJECTION_ORTHOGONAL
	cam.size = 8.0
	cam.position = Vector3(0, 0, 10)
	var mat := _mat(IU_SHADER)
	mat.set_shader_parameter("mode", 1)
	var n := 400
	var nodes: Array[MultiMeshInstance3D] = []
	for i in n:
		var node := _mmi(mat, Vector3(-3.6 + float(i % 40) * 0.18, 1.8 - float(i / 40) * 0.18, 0.0))
		node.scale = Vector3.ONE * 0.07
		node.set_instance_shader_parameter("iu", Vector2(0.9, 0.1))
		nodes.append(node)
	var img := await _shot()
	var good := 0
	for i in n:
		var c := _px(img, cam, -3.6 + float(i % 40) * 0.18, 1.8 - float(i / 40) * 0.18)
		if absf(c.r - 0.9) < 0.04 and absf(c.g - 0.1) < 0.04:
			good += 1
	_info("INSTANCE-UNIFORM SCALE: %d of %d MultiMeshInstance3D nodes got their instance value (the rest fell back to nothing and Godot logged 'Too many instances using shader instance variables')" % [good, n])
	_flag("(a2) instance uniforms do NOT scale to the scatter's node count in gl_compatibility (limit below 400 nodes); lod_in/lod_out are material uniforms", good < n, "good=%d" % good)
	_clear_extra()
	await _frames(2)


# M2: the complement with the REAL include. Tier A fades out over (30, 50), tier B fades in over the same zone: A + B must cover every pixel once.
func _probe_foliage_lod(cam: Camera3D) -> void:
	cam.projection = Camera3D.PROJECTION_ORTHOGONAL
	cam.size = 2.0
	var sh := Shader.new()
	sh.code = LOD_TEST_SHADER
	var tiers: Array[ShaderMaterial] = []
	var cols := [Vector3(1, 0, 0), Vector3(0, 1, 0), Vector3(0, 0, 1)]
	var zin := [Vector2(0, 0), Vector2(30, 50), Vector2(70, 90)]
	var zout := [Vector2(30, 50), Vector2(70, 90), Vector2(0, 0)]
	for i in 3:
		var m := ShaderMaterial.new()
		m.shader = sh
		m.set_shader_parameter("col", cols[i])
		m.set_shader_parameter("lod_in", zin[i])
		m.set_shader_parameter("lod_out", zout[i])
		m.set_shader_parameter("lod_mode", 1)
		tiers.append(m)
		_mmi(m, Vector3(0, 0, 0.05 - 0.05 * float(i)))
	var side := 256
	var n := side * side
	var gaps := 0
	var worst := 0.0
	var line := ""
	var d := 20.0
	while d <= 100.01:
		cam.position = Vector3(0, 0, d)
		var img := await _shot()
		var c := _classify(img, side)
		var red := int(c["red"])
		var green := int(c["green"])
		var blue := int(c["blue"])
		var cov := red + green + blue
		if cov != n:
			gaps += 1
		var s1 := clampf((d - 30.0) / 20.0, 0.0, 1.0)
		var s2 := clampf((d - 70.0) / 20.0, 0.0, 1.0)
		var want_red := 1.0 - s1
		worst = maxf(worst, absf(float(red) / float(n) - want_red))
		if int(floor(d)) % 10 == 0:
			line += "%d:r%.2f/g%.2f/b%.2f " % [int(d), float(red) / float(n), float(green) / float(n), float(blue) / float(n)]
		d += 2.5
	_info("LOD complement (3 tiers: A out 30-50, B in 30-50 out 70-90, C in 70-90) coverage by distance  " + line)
	_flag("(M2) complementary dither: every sampled distance 20..100 m is covered exactly once by A+B+C (no gap, no overlap, %d bad samples)" % gaps, gaps == 0)
	_flag("(M2) tier A coverage follows 1 - smoothstep-free ramp within 1/16 (+ rounding)", worst < 0.07, "worst |cov - ramp| = %.3f" % worst)
	# lod_mode 0: no dither at all, the front tier owns every pixel
	for m in tiers:
		m.set_shader_parameter("lod_mode", 0)
	cam.position = Vector3(0, 0, 40)
	var img0 := await _shot()
	var c0 := _classify(img0, side)
	_flag("(M2) lod_mode 0 evaluates no fade (front tier covers all %d px at 40 m)" % n, int(c0["red"]) == n, "red=%d" % int(c0["red"]))
	_clear_extra()
	await _frames(2)


# M3: wind v2 anchors the foot and bends the top; numbers + a 3-frame contact sheet (synthetic tree and fern) under production/qa/evidence/reborn/fol1_wind/.
func _wind_bar(h: float, rows: int, w: float, lean: float = 0.0) -> ArrayMesh:
	var v := PackedVector3Array()
	var c := PackedColorArray()
	var idx := PackedInt32Array()
	for r in rows + 1:
		var y := h * float(r) / float(rows)
		var x0 := lean * (y / h) * (y / h)
		v.append(Vector3(x0 - w * 0.5, y, 0))
		v.append(Vector3(x0 + w * 0.5, y, 0))
		c.append(Color(1, 1, 1, 1))
		c.append(Color(1, 1, 1, 1))
		if r > 0:
			var b := (r - 1) * 2
			idx.append_array(PackedInt32Array([b, b + 1, b + 3, b, b + 3, b + 2]))
	var a := []
	a.resize(Mesh.ARRAY_MAX)
	a[Mesh.ARRAY_VERTEX] = v
	a[Mesh.ARRAY_COLOR] = c
	a[Mesh.ARRAY_INDEX] = idx
	var m := ArrayMesh.new()
	m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, a)
	return m


func _probe_wind(cam: Camera3D) -> void:
	var gl := RenderingServer.global_shader_parameter_get_list()
	for spec in [[&"wind_dir", RenderingServer.GLOBAL_VAR_TYPE_VEC2, Vector2(1, 0)], [&"wind_speed", RenderingServer.GLOBAL_VAR_TYPE_FLOAT, 5.0], [&"wind_gust", RenderingServer.GLOBAL_VAR_TYPE_FLOAT, 0.5], [&"wind_enabled", RenderingServer.GLOBAL_VAR_TYPE_FLOAT, 1.0]]:
		if not gl.has(spec[0]):
			RenderingServer.global_shader_parameter_add(spec[0], spec[1], spec[2])
		RenderingServer.global_shader_parameter_set(spec[0], spec[2])
	cam.projection = Camera3D.PROJECTION_ORTHOGONAL
	cam.size = 14.0
	cam.position = Vector3(0, 6.0, 30)
	var mat := _mat(WIND_TEST_SHADER)
	mat.set_shader_parameter("wind_h", 10.0)
	mat.set_shader_parameter("wind_stiff", 1.0)
	_mmi(mat, Vector3(-3.0, 0, 0), 1, _wind_bar(10.0, 20, 0.3))                    # tree trunk: 10 m
	_mmi(mat, Vector3(3.0, 0, 0), 1, _wind_bar(2.0, 8, 0.5, 1.0))                 # fern frond: 2 m, arching
	var sheet := Image.create(1, 1, false, Image.FORMAT_RGBA8)
	var imgs: Array[Image] = []
	var feet: Array[Vector2] = []
	var tops: Array[Vector2] = []
	var times := [0.0, 2.4, 4.8]
	for t: float in times:
		mat.set_shader_parameter("t_off", t)
		var img := await _shot()
		imgs.append(img)
		# extents of the trunk (left half of the image) in its lowest and highest 4 pixel rows
		var w := img.get_width()
		var h := img.get_height()
		var ppm := float(h) / cam.size
		var y_foot := int(h * 0.5 + (cam.position.y - 0.0) / cam.size * h)         # screen row of height 0
		var y_top := int(h * 0.5 + (cam.position.y - 10.0) / cam.size * h)
		feet.append(_row_extent(img, y_foot - 3, y_foot - 1, 0, w / 2))
		tops.append(_row_extent(img, y_top + 1, y_top + 3, 0, w / 2))
		print("INFO WIND t=%.1f trunk foot centre=%.1f px, top centre=%.1f px (%.1f px per metre)" % [t, feet[-1].x, tops[-1].x, ppm])
	for t2 in [0.5, 1.0, 1.5, 2.0, 3.0, 3.5, 4.0, 5.0, 6.0]:
		mat.set_shader_parameter("t_off", float(t2))
		var im2 := await _shot()
		var hh := im2.get_height()
		var yt := int(hh * 0.5 + (cam.position.y - 10.0) / cam.size * hh)
		print("INFO WIND sweep t=%.1f trunk top centre=%.1f px" % [float(t2), _row_extent(im2, yt + 1, yt + 3, 0, im2.get_width() / 2).x])
	var foot_move := maxf(maxf(absf(feet[0].x - feet[1].x), absf(feet[0].x - feet[2].x)), 0.0)
	var top_move := maxf(absf(tops[0].x - tops[1].x), absf(tops[0].x - tops[2].x))
	_flag("(M3) wind v2 keeps the root anchored: trunk foot (height 0) moves %.2f px over 3 times" % foot_move, foot_move < 0.5)
	_flag("(M3) wind v2 bends the crown: trunk top moves %.1f px (>= 4)" % top_move, top_move >= 4.0)
	# contact sheet
	var iw := imgs[0].get_width()
	var ih := imgs[0].get_height()
	sheet = Image.create(iw * 3, ih, false, Image.FORMAT_RGBA8)
	for i in 3:
		sheet.blit_rect(imgs[i], Rect2i(0, 0, iw, ih), Vector2i(iw * i, 0))
	var out := ProjectSettings.globalize_path("res://").path_join("../../production/qa/evidence/reborn/fol1_wind/").simplify_path() + "/"
	DirAccess.make_dir_recursive_absolute(out)
	sheet.save_png(out + "wind_v2_contact_sheet.png")
	_info("WIND contact sheet saved: " + out + "wind_v2_contact_sheet.png")
	# distance cut-off: far beyond wind_fade.y the vertex shader returns zero
	mat.set_shader_parameter("wind_fade", Vector2(10.0, 20.0))
	mat.set_shader_parameter("t_off", 1.3)
	var near_img := await _shot()
	cam.position = Vector3(0, 6.0, 30)
	var base_ext := _row_extent(near_img, int(near_img.get_height() * 0.5 + (cam.position.y - 10.0) / cam.size * near_img.get_height()) + 1, int(near_img.get_height() * 0.5 + (cam.position.y - 10.0) / cam.size * near_img.get_height()) + 3, 0, near_img.get_width() / 2)
	_flag("(M3) wind_fade (10,20) with the camera 30 m away: no displacement (trunk top at its rest column, foot-top delta %.1f px)" % absf(base_ext.x - feet[0].x), absf(base_ext.x - feet[0].x) < 1.0)
	_clear_extra()
	await _frames(2)


## Mean column and count of white pixels in rows [y0, y1] and columns [x0, x1).
func _row_extent(img: Image, y0: int, y1: int, x0: int, x1: int) -> Vector2:
	var sum := 0.0
	var cnt := 0
	for y in range(maxi(y0, 0), mini(y1 + 1, img.get_height())):
		for x in range(x0, x1):
			var c := img.get_pixel(x, y)
			if c.r > 0.9 and c.g > 0.9 and c.b > 0.9:
				sum += float(x)
				cnt += 1
	return Vector2(sum / maxf(float(cnt), 1.0), float(cnt))


# M5: the 4-view atlas layout (cols 4 x rows 1) of reborn_impostor_atlas.gdshader with a synthetic atlas: cell 0 red, 1 green, 2 blue, 3 white.
# The camera orbits the instance at azimuth 0/90/180/270 (the dominant cell) and 45/315 (two-cell blends); the colour must follow.
func _probe_atlas4(cam: Camera3D) -> void:
	var cell := 32
	var alb := Image.create(cell * 4, cell, false, Image.FORMAT_RGBA8)
	var nrm := Image.create(cell * 4, cell, false, Image.FORMAT_RGBA8)
	var cols := [Color(1, 0, 0, 1), Color(0, 1, 0, 1), Color(0, 0, 1, 1), Color(1, 1, 1, 1)]
	for i in 4:
		for y in cell:
			for x in cell:
				alb.set_pixel(i * cell + x, y, cols[i])
				nrm.set_pixel(i * cell + x, y, Color(0.5, 0.5, 1.0, 1.0))
	var mat := ShaderMaterial.new()
	mat.shader = load("res://reborn/shaders/reborn_impostor_atlas.gdshader")
	mat.set_shader_parameter("tex_albedo", ImageTexture.create_from_image(alb))
	mat.set_shader_parameter("tex_normal", ImageTexture.create_from_image(nrm))
	mat.set_shader_parameter("cols", 4.0)
	mat.set_shader_parameter("rows", 1.0)
	mat.set_shader_parameter("sphere_d", 2.0)
	mat.set_shader_parameter("centre_y", 1.0)
	mat.set_shader_parameter("near_cut", 0.0)
	var quad := ArrayMesh.new()
	var a := []
	a.resize(Mesh.ARRAY_MAX)
	a[Mesh.ARRAY_VERTEX] = PackedVector3Array([Vector3(-0.5, 0, 0), Vector3(0.5, 0, 0), Vector3(0.5, 1, 0), Vector3(-0.5, 1, 0)])
	a[Mesh.ARRAY_COLOR] = PackedColorArray([Color.WHITE, Color.WHITE, Color.WHITE, Color.WHITE])
	a[Mesh.ARRAY_INDEX] = PackedInt32Array([0, 1, 2, 0, 2, 3])
	quad.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, a)
	var node := _mmi(mat, Vector3.ZERO, 1, quad)
	node.multimesh.use_colors = false
	var light := DirectionalLight3D.new()
	root.add_child(light)
	_extra.append(light)
	cam.projection = Camera3D.PROJECTION_PERSPECTIVE
	cam.fov = 30.0
	var want := {0: "r", 90: "g", 180: "b", 270: "w", 45: "rg", 315: "wr"}
	for az: int in want:
		var th := deg_to_rad(float(az))
		var p := Vector3(cos(th), 0.0, -sin(th)) * 6.0 + Vector3(0, 1.0, 0)
		cam.position = p
		cam.look_at(Vector3(0, 1.0, 0), Vector3.UP)
		light.position = p
		light.look_at(Vector3(0, 1.0, 0), Vector3.UP)
		var img := await _shot()
		var c := img.get_pixel(img.get_width() / 2, img.get_height() / 2)
		var m := maxf(c.r, maxf(c.g, c.b))
		var n := Vector3(c.r, c.g, c.b) / maxf(m, 0.001)
		var ok := false
		match String(want[az]):
			"r": ok = n.x > 0.9 and n.y < 0.2 and n.z < 0.2
			"g": ok = n.y > 0.9 and n.x < 0.2 and n.z < 0.2
			"b": ok = n.z > 0.9 and n.x < 0.2 and n.y < 0.2
			"w": ok = n.x > 0.8 and n.y > 0.8 and n.z > 0.8
			"rg": ok = n.z < 0.2 and absf(n.x - n.y) < 0.25 and n.x > 0.8 and n.y > 0.8
			"wr": ok = n.x > 0.9 and absf(n.y - 0.5) < 0.12 and n.z > 0.25 and n.z < 0.55   # white (1,1,0.81 lit) halved with red (1,0,0): (1, 0.5, 0.4)
		_flag("(M5) 4-view atlas (cols 4, rows 1), camera azimuth %d deg shows %s" % [az, want[az]], ok, "centre rgb=(%.2f %.2f %.2f) normalised=(%.2f %.2f %.2f)" % [c.r, c.g, c.b, n.x, n.y, n.z])
	_clear_extra()
	await _frames(2)
