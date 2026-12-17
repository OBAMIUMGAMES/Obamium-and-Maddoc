shader_type spatial;
render_mode cull_disabled, shadows_disabled, specular_disabled, diffuse_lambert;
// Distant-tree and distant-rock impostor: one camera-facing, vertically locked quad per instance (2 triangles, no texture).
// The silhouette is computed from a signed shape, so it costs no memory. The instance basis scale is (width, height, 1) in metres.
uniform int shape = 0;                          // 0 broad crown on a trunk, 1 conifer, 2 rock mound, 3 spire
uniform float crown_start = 0.45;               // fraction of the height where the crown begins (shape 0/1)
uniform vec3 crown_col : source_color = vec3(0.12, 0.28, 0.08);
uniform vec3 trunk_col : source_color = vec3(0.24, 0.17, 0.12);

varying vec2 quv;

void vertex() {
	vec3 pos = MODEL_MATRIX[3].xyz;
	float w = length(MODEL_MATRIX[0].xyz);
	float h = length(MODEL_MATRIX[1].xyz);
	vec3 to_cam = CAMERA_POSITION_WORLD - pos;
	to_cam.y = 0.0;
	to_cam = normalize(to_cam + vec3(0.0001, 0.0, 0.0));
	vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0), to_cam));
	mat4 m = mat4(vec4(right * w, 0.0), vec4(0.0, h, 0.0, 0.0), vec4(to_cam, 0.0), vec4(pos, 1.0));
	MODELVIEW_MATRIX = VIEW_MATRIX * m;
	MODELVIEW_NORMAL_MATRIX = mat3(MODELVIEW_MATRIX);
	quv = vec2(VERTEX.x + 0.5, VERTEX.y);      // quad spans x -0.5..0.5, y 0..1
}

void fragment() {
	vec2 p = quv;
	float inside = 0.0;
	vec3 col = crown_col;
	if (shape == 0) {
		vec2 c = vec2(0.5, crown_start + (1.0 - crown_start) * 0.5);
		vec2 r = vec2(0.5, (1.0 - crown_start) * 0.5);
		vec2 q = (p - c) / r;
		float lump = 1.0 + 0.10 * sin(p.x * 31.0) * sin(p.y * 23.0 + 1.3);
		inside = step(dot(q, q), lump * lump);
		float tr = step(abs(p.x - 0.5), 0.035 + 0.05 * (1.0 - p.y)) * step(p.y, crown_start + 0.12);
		if (inside < 0.5 && tr > 0.5) { inside = 1.0; col = trunk_col; }
		col *= 0.65 + 0.55 * smoothstep(crown_start, 1.0, p.y);
	} else if (shape == 1) {
		float cone = (1.0 - p.y) * 0.5 * 1.1;
		inside = step(abs(p.x - 0.5), cone) * step(0.08, p.y);
		float tr = step(abs(p.x - 0.5), 0.02) * step(p.y, 0.1);
		if (inside < 0.5 && tr > 0.5) { inside = 1.0; col = trunk_col; }
		col *= 0.7 + 0.45 * p.y;
	} else if (shape == 2) {
		vec2 q = (p - vec2(0.5, 0.35)) / vec2(0.5, 0.45);
		inside = step(dot(q, q) + 0.08 * sin(p.x * 17.0), 1.0) * step(0.0, p.y);
		col = crown_col * (0.7 + 0.5 * p.y);
	} else {
		float taper = 0.5 - 0.22 * p.y + 0.12 * smoothstep(0.78, 0.86, p.y) * (1.0 - smoothstep(0.94, 1.0, p.y));
		inside = step(abs(p.x - 0.5), taper * (1.0 + 0.1 * sin(p.y * 40.0)));
		col = crown_col * (0.65 + 0.5 * p.y);
	}
	if (inside < 0.5) discard;
	ALBEDO = col * COLOR.rgb;
	ROUGHNESS = 1.0;
	NORMAL = (VIEW_MATRIX * vec4(0.0, 1.0, 0.0, 0.0)).xyz;
}
