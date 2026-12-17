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
#include "res://reborn/shaders/foliage_lod.gdshaderinc"

varying vec2 quv;
varying float ivar;
varying vec3 w_right;
varying vec3 w_tocam;

void vertex() {
	vec3 pos = MODEL_MATRIX[3].xyz;
	float keep = step(near_cut, distance(CAMERA_POSITION_WORLD, pos));
	vec2 lv = fol_lod_level(pos, INV_VIEW_MATRIX[3].xyz);
	fol_lod = lv;
	keep *= fol_lod_dead(lv) ? 0.0 : 1.0;   // fully faded by the LOD dither: collapse the quad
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
	w_right = right;
	w_tocam = to_cam;
	quv = vec2(VERTEX.x + 0.5, VERTEX.y);      // quad spans x -0.5..0.5, y 0..1
}

void fragment() {
	if (fol_lod_drop(fol_lod, FRAGCOORD.xy)) {
		discard;
	}
	vec2 p = quv;
	float inside = 0.0;
	vec3 col = crown_col;
	vec3 wn = vec3(0.0, 1.0, 0.0);
	if (shape == 0) {
		// A crown seen from afar is a cluster of rounded leaf masses, not one ellipse (art review 1, L1/L4): the silhouette is the
		// union of seven sub-crowns placed per tree, each shaded as a dome (its normal is lit by the sun like the near trees).
		float cs = crown_start;
		vec2 best = vec2(-1.0, 0.0);              // (dome height, blob index)
		vec3 bn = vec3(0.0, 0.0, 1.0);
		for (int i = 0; i < 7; i++) {
			float fi = float(i);
			float h1 = fract(sin(ivar * 91.7 + fi * 12.31) * 4375.85);
			float h2 = fract(sin(ivar * 37.3 + fi * 7.77) * 2317.13);
			float h3 = fract(sin(ivar * 13.9 + fi * 3.21) * 9157.41);
			// sub-crowns crowd the upper middle; outer ones sit lower (a domed, not boxy, outline)
			float ang = fi * 2.399 + ivar * 6.28;
			float rad = (i == 0) ? 0.0 : (0.22 + 0.16 * h1);
			vec2 c = vec2(0.5 + cos(ang) * rad, cs + (1.0 - cs) * (0.55 + sin(ang) * rad * 0.55 - abs(cos(ang)) * rad * 0.35));
			float r = (i == 0 ? 0.30 : 0.17 + 0.12 * h2);
			vec2 q = (p - c) / vec2(r, r * (1.0 - cs) * 1.9);
			float edge = 1.0 + 0.12 * (vnoise(p * 22.0 + fi * 3.1 + ivar * 9.0) - 0.5);
			float d2 = dot(q, q);
			if (d2 < edge * edge) {
				float hz = sqrt(max(edge * edge - d2, 0.0)) * r + h3 * 0.02;
				if (hz > best.x) { best = vec2(hz, fi); bn = normalize(vec3(q.x, q.y, sqrt(max(1.0 - d2, 0.0)) + 0.25)); }
			}
		}
		inside = step(0.0, best.x);
		float tr = step(abs(p.x - 0.5), 0.03 + 0.05 * (1.0 - p.y)) * step(p.y, cs + 0.12);
		if (inside < 0.5 && tr > 0.5) { inside = 1.0; col = trunk_col; }
		else {
			float top = smoothstep(cs, 1.0, p.y);
			vec3 hue = mix(vec3(0.82, 0.95, 0.7), vec3(1.2, 1.12, 0.62), ivar);
			float bv = 0.84 + 0.32 * fract(sin(ivar * 51.3 + best.y * 17.1) * 3117.7);   // each leaf mass its own value
			vec2 np = p * vec2(16.0, 12.0) + ivar * 31.0;
			float speck = 0.7 + 0.42 * vnoise(np) + 0.25 * vnoise(np * 2.7 + 7.0);
			col = crown_col * hue * crown_tone(MODEL_MATRIX[3].xz) * (0.95 + 0.4 * top) * speck * bv * 1.3;   // the dome term darkens the flank, so lift the base to match the near trees
			wn = normalize(w_right * bn.x + vec3(0.0, 1.0, 0.0) * bn.y + w_tocam * bn.z);
			wn = normalize(mix(vec3(0.0, 1.0, 0.0), wn, 0.6));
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
	col = mix(vec3(dot(col, vec3(0.3333))), col, 0.8);   // the sunlit near domes went lime next to the leaf-card trees (art review 2, L4)
	ALBEDO = col * COLOR.rgb;
	ROUGHNESS = 1.0;
	NORMAL = normalize((VIEW_MATRIX * vec4(wn, 0.0)).xyz);
}
