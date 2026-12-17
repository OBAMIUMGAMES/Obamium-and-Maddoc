shader_type spatial;
render_mode cull_disabled, shadows_disabled, specular_disabled, diffuse_lambert;
// Distant-tree and distant-rock impostor: one camera-facing, vertically locked quad per instance (2 triangles, no texture).
// The silhouette is computed from a signed shape, so it costs no memory. The instance basis scale is (width, height, 1) in metres.
uniform float near_cut = 0.0;                  // per-instance near cut (m): chunk culling is coarse, so an impostor closer than this collapses to nothing
uniform int shape = 0;                          // 0 broad crown on a trunk, 1 conifer, 2 rock mound, 3 spire
uniform float crown_start = 0.45;               // fraction of the height where the crown begins (shape 0/1)
uniform vec3 crown_col : source_color = vec3(0.12, 0.28, 0.08);
uniform vec3 trunk_col : source_color = vec3(0.24, 0.17, 0.12);

float hash21(vec2 p) {
	p = fract(p * vec2(123.34, 456.21));
	p += dot(p, p + 45.32);
	return fract(p.x * p.y);
}

float vnoise(vec2 p) {
	vec2 i = floor(p);
	vec2 f = fract(p);
	f = f * f * (3.0 - 2.0 * f);
	return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x), mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x), f.y);
}

#include "res://reborn/shaders/crown_tone.gdshaderinc"

varying vec2 quv;
varying float ivar;

void vertex() {
	vec3 pos = MODEL_MATRIX[3].xyz;
	float keep = step(near_cut, distance(CAMERA_POSITION_WORLD, pos));
	float w = length(MODEL_MATRIX[0].xyz) * keep;
	float h = length(MODEL_MATRIX[1].xyz) * keep;
	vec3 to_cam = CAMERA_POSITION_WORLD - pos;
	to_cam.y = 0.0;
	to_cam = normalize(to_cam + vec3(0.0001, 0.0, 0.0));
	vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0), to_cam));
	mat4 m = mat4(vec4(right * w, 0.0), vec4(0.0, h, 0.0, 0.0), vec4(to_cam, 0.0), vec4(pos, 1.0));
	MODELVIEW_MATRIX = VIEW_MATRIX * m;
	MODELVIEW_NORMAL_MATRIX = mat3(MODELVIEW_MATRIX);
	ivar = fract(sin(dot(pos.xz, vec2(12.9898, 78.233))) * 43758.5453);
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
		float ang = atan(q.y, q.x);
		float lump = 1.0 + 0.17 * sin(ang * 5.0 + ivar * 20.0) + 0.09 * sin(ang * 9.0 + ivar * 7.0) + 0.16 * (vnoise(p * 14.0 + ivar * 13.0) - 0.5);
		inside = step(dot(q, q), lump * lump);
		float tr = step(abs(p.x - 0.5), 0.03 + 0.05 * (1.0 - p.y)) * step(p.y, crown_start + 0.12);
		if (inside < 0.5 && tr > 0.5) { inside = 1.0; col = trunk_col; }
		else {
			float top = smoothstep(crown_start, 1.0, p.y);
			vec3 hue = mix(vec3(0.82, 0.95, 0.7), vec3(1.2, 1.12, 0.62), ivar);
			vec2 np = p * vec2(9.0, 7.0) + ivar * 31.0;
			float speck = 0.62 + 0.5 * vnoise(np) + 0.3 * vnoise(np * 2.7 + 7.0) - 0.18 * smoothstep(0.55, 1.0, length(q));
			col = crown_col * hue * crown_tone(MODEL_MATRIX[3].xz) * (0.55 + 0.8 * top) * speck;
		}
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
