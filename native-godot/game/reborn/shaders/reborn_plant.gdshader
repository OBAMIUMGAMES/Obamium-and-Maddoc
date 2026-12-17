shader_type spatial;
render_mode cull_disabled, diffuse_burley, specular_schlick_ggx;
// Mata Nui Reborn plants in ONE draw call: the bark (reborn_bark.gdshader) and the leaf cards (reborn_leaf.gdshader) of a tree,
// fern or log merged into a single surface by the scatter (RebornScatter._merge_plant). A vertex's colour blue channel says
// which it is (0 bark, 1 leaf); each half below is the same code as its source shader, so the merged plant looks the same.
// Bark keeps its back-face cull (cull_back in the source) by discarding back faces; leaves stay two-sided.
// Vertex colour: r baked tone, b bark/leaf flag, a wind weight (0 at the bole, 1 at the twig tips).

// ---- bark (reborn_bark.gdshader)
uniform sampler2D tex_albedo : source_color, filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2D tex_normal : hint_normal, filter_linear_mipmap_anisotropic, repeat_enable;
uniform vec3 b_tint : source_color = vec3(1.0);
uniform vec3 moss : source_color = vec3(0.22, 0.27, 0.08);
uniform float moss_height = 4.0;
uniform float normal_strength = 1.1;
uniform float foot_dark = 1.0;
uniform float b_sway = 0.35;
// ---- leaf (reborn_leaf.gdshader)
uniform sampler2D tex_leaf : source_color, filter_linear_mipmap, repeat_disable;
uniform vec3 tint : source_color = vec3(0.82, 0.92, 0.7);
uniform vec3 tint_alt : source_color = vec3(0.98, 0.94, 0.62);
uniform vec3 crown_c = vec3(0.0, 30.0, 0.0);
uniform float crown_r = 12.0;
uniform float round_normal = 0.75;
uniform float scissor = 0.46;
uniform float sway = 0.9;
uniform float backlight = 0.55;
uniform float dry = 0.0;
uniform float ground = 0.0;
uniform vec2 roof_ramp = vec2(14.0, 32.0);   // heights (m above the foot) between which a LEAF surface goes from roof-shaded to lit

varying float is_leaf;
varying float tone;
varying float obj_y;
varying vec3 wnor;
varying float var_t;
varying vec3 ctone;
varying float cn_cov;
varying float cn_h;
varying vec3 cn_w;
varying float fol_ao;       // baked ambient occlusion from INSTANCE_CUSTOM.y (1 when use_custom = 0)

#include "res://reborn/shaders/crown_tone.gdshaderinc"
#include "res://reborn/shaders/canopy.gdshaderinc"
#include "res://reborn/shaders/foliage_lod.gdshaderinc"
#include "res://reborn/shaders/foliage_wind.gdshaderinc"

float hash(vec3 p) {
	p = fract(p * 0.3183099 + vec3(0.1, 0.2, 0.3));
	p *= 17.0;
	return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}

mat3 cotangent_frame(vec3 n, vec3 p, vec2 uv) {
	vec3 dp1 = dFdx(p);
	vec3 dp2 = dFdy(p);
	vec2 duv1 = dFdx(uv);
	vec2 duv2 = dFdy(uv);
	vec3 dp2perp = cross(dp2, n);
	vec3 dp1perp = cross(n, dp1);
	vec3 t = dp2perp * duv1.x + dp1perp * duv2.x;
	vec3 b = dp2perp * duv1.y + dp1perp * duv2.y;
	float inv = inversesqrt(max(dot(t, t), dot(b, b)) + 1e-12);
	return mat3(t * inv, b * inv, n);
}

void vertex() {
	vec3 org = MODEL_MATRIX[3].xyz;
	vec3 cam = INV_VIEW_MATRIX[3].xyz;
	vec3 w = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	float k = clamp(VERTEX.y / 30.0, 0.0, 1.5) * COLOR.a;
	vec4 cu = fol_custom(INSTANCE_CUSTOM);
	vec2 lv = fol_lod_level(org, cam);
	fol_lod = lv;
	is_leaf = step(0.5, COLOR.b);
	tone = COLOR.r;
	cn_w = w;
	cn_h = w.y - org.y;
	// baked canopy sun (CUSTOM.x, 1 = open sky) replaces the per-vertex mask lookup; the live sun-fleck term still modulates it
	cn_cov = use_custom > 0.5 ? 1.0 - cu.x : canopy_cover(org.xz);
	fol_ao = use_custom > 0.5 ? mix(0.4, 1.0, cu.y) : 1.0;
	// wind v2 (foliage_wind.gdshaderinc): trunk sway amplitude follows the bark's b_sway, flutter follows the leaf `sway`
	vec3 wv = wind_mode == 1 ? fol_wind_v2(VERTEX, COLOR.a, is_leaf, b_sway * 2.0, sway, MODEL_MATRIX, INSTANCE_CUSTOM, cam, TIME) : vec3(0.0);
	if (is_leaf > 0.5) {
		if (wind_mode == 0) {
			float ph = hash(floor(org * 0.5)) * 6.28;
			VERTEX.x += (sin(TIME * 1.1 + w.x * 0.19 + ph) * 0.5 + sin(TIME * 2.3 + w.z * 0.3)) * sway * 0.35 * k;
			VERTEX.z += cos(TIME * 0.9 + w.z * 0.17 + ph) * sway * 0.35 * k;
			VERTEX.y += sin(TIME * 1.7 + w.x * 0.25) * sway * 0.08 * k;
		} else {
			VERTEX += wv;
		}
		ctone = crown_tone(org.xz);
		var_t = clamp(0.5 + 0.5 * sin(org.x * 0.011 + org.z * 0.017 + hash(floor(org)) * 3.0) + 0.25 * (hash(floor(w * 0.4)) - 0.5), 0.0, 1.0);
		vec3 radial = normalize(VERTEX - crown_c + vec3(0.0, 0.0001, 0.0));
		NORMAL = normalize(mix(NORMAL, radial, round_normal));
	} else {
		if (wind_mode == 0) {
			VERTEX.x += sin(TIME * 0.9 + w.x * 0.07 + w.z * 0.05) * b_sway * k;
			VERTEX.z += cos(TIME * 0.7 + w.z * 0.06) * b_sway * 0.6 * k;
		} else {
			VERTEX += wv;
		}
		ctone = vec3(1.0);
		var_t = 0.0;
	}
	obj_y = VERTEX.y / max(length(MODEL_MATRIX[1].xyz), 0.001);
	wnor = normalize((MODEL_MATRIX * vec4(NORMAL, 0.0)).xyz);
	if (fol_lod_dead(lv)) {
		VERTEX = vec3(0.0);   // fully faded by the LOD dither: degenerate triangles, no fragment work
	}
}

void fragment() {
	if (fol_lod_drop(fol_lod, FRAGCOORD.xy)) {
		discard;
	}
	float cl0 = canopy_light_r(cn_w, cn_h, TIME, cn_cov, is_leaf > 0.5 ? roof_ramp : vec2(14.0, 32.0));
	vec3 shade_tint = canopy_shade_tint(cl0);
	float cl = cl0 * fol_ao;
	if (is_leaf > 0.5) {
		vec4 t = texture(tex_leaf, UV);
		ALPHA = t.a;
		float lum = dot(t.rgb, vec3(0.3333));
		vec3 tn = mix(tint, tint_alt, var_t * 0.6);
		vec3 base = mix(t.rgb * tn * ctone, vec3(lum) * 2.4 * tn, dry);
		float shade = 0.5 + 0.9 * tone;
		ALBEDO = base * shade * cl * shade_tint;
		ROUGHNESS = 0.85;
		SPECULAR = 0.0;
		BACKLIGHT = base * backlight * cl;
		if (ground > 0.5) {
			NORMAL = normalize((VIEW_MATRIX * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
		} else if (!FRONT_FACING) {
			NORMAL = -NORMAL;
		}
	} else {
		ALPHA = FRONT_FACING ? 1.0 : 0.0;   // the source bark shader culls back faces
		vec3 a = texture(tex_albedo, UV).rgb;
		vec3 nt = texture(tex_normal, UV).rgb * 2.0 - 1.0;
		nt.xy *= normal_strength;
		mat3 tbn = cotangent_frame(normalize(NORMAL), VERTEX, UV);
		NORMAL = normalize(tbn * normalize(nt));
		float low = 1.0 - smoothstep(0.0, moss_height, obj_y);
		float side = 0.5 + 0.5 * wnor.y;
		vec3 col = a * b_tint * (0.42 + 0.58 * tone);
		vec3 wp = (INV_VIEW_MATRIX * vec4(VERTEX, 1.0)).xyz;
		float mott = sin(wp.x * 1.7 + sin(wp.y * 0.9) * 2.0) * sin(wp.z * 1.3 + wp.y * 0.6) * 0.5 + 0.5;
		col *= mix(vec3(0.86, 0.9, 0.82), vec3(1.08, 1.05, 0.98), mott);
		col = mix(col, moss * (0.5 + 0.8 * dot(a, vec3(0.3333))), clamp(low * (0.25 + 0.5 * side), 0.0, 0.7));
		col *= mix(1.0 - 0.38 * foot_dark, 1.0, smoothstep(0.0, 1.6, obj_y));
		ALBEDO = col * mix(cl, 1.0, 0.12 * cn_cov) * shade_tint;   // bark keeps a little light in the shade: the buttress bases read black
		ROUGHNESS = mix(0.92, 0.62, low * 0.5);
		SPECULAR = 0.18;
		BACKLIGHT = vec3(0.0);
	}
	ALPHA_SCISSOR_THRESHOLD = scissor;
}
