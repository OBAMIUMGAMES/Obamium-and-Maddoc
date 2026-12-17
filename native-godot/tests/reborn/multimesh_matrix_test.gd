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
	print("RESULT %s (%d failing probes)" % ["OK" if _fails == 0 else "FAIL", _fails])
	quit(1 if _fails > 0 else 0)
