shader_type spatial;
render_mode cull_back, diffuse_burley, specular_schlick_ggx;
// Mata Nui Reborn tree bark (trunks, buttresses, roots, limbs). UV-mapped scanned bark (v runs along the length), with a
// derivative-built tangent frame so the scan's normal map works on meshes that carry no tangents. The vertex colour's rgb is
// the baked tone (crown limbs darker, base lighter) and its alpha is the wind weight (0 at the bole, 1 at the twig tips).
// Wet bark: a darker, glossier lower trunk where the terrain is wet, a lichen/moss wash on the shaded side near the ground.

uniform sampler2D tex_albedo : source_color, filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2D tex_normal : hint_normal, filter_linear_mipmap_anisotropic, repeat_enable;
uniform vec3 tint : source_color = vec3(1.0);
uniform vec3 moss : source_color = vec3(0.22, 0.27, 0.08);
uniform float moss_height = 4.0;        // metres above the root plane where moss thins out
uniform float normal_strength = 1.1;
uniform float foot_dark = 1.0;        // 0 for fallen logs: the whole log lies at the foot height
uniform float sway = 0.35;              // metres of tip sway at 30 m

varying float obj_y;
varying vec3 wnor;
varying float tone;
varying float cn_cov;
varying float cn_h;
varying float fol_ao;

#include "res://reborn/shaders/canopy.gdshaderinc"
#include "res://reborn/shaders/foliage_lod.gdshaderinc"
#include "res://reborn/shaders/foliage_wind.gdshaderinc"

void vertex() {
	vec3 w = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	vec3 cam = INV_VIEW_MATRIX[3].xyz;
	float k = clamp(VERTEX.y / 30.0, 0.0, 1.5) * COLOR.a;
	vec4 cu = fol_custom(INSTANCE_CUSTOM);
	vec2 lv = fol_lod_level(MODEL_MATRIX[3].xyz, cam);
	fol_lod = lv;
	if (wind_mode == 0) {
		VERTEX.x += sin(TIME * 0.9 + w.x * 0.07 + w.z * 0.05) * sway * k;
		VERTEX.z += cos(TIME * 0.7 + w.z * 0.06) * sway * 0.6 * k;
	} else if (wind_mode == 1) {
		VERTEX += fol_wind_v2(VERTEX, COLOR.a, 0.0, sway * 2.0, sway, MODEL_MATRIX, INSTANCE_CUSTOM, cam, TIME);
	}
	obj_y = VERTEX.y / max(length(MODEL_MATRIX[1].xyz), 0.001);
	wnor = normalize((MODEL_MATRIX * vec4(NORMAL, 0.0)).xyz);
	tone = COLOR.r;
	cn_h = w.y - MODEL_MATRIX[3].y;
	cn_cov = use_custom > 0.5 ? 1.0 - cu.x : canopy_cover(MODEL_MATRIX[3].xz);
	fol_ao = use_custom > 0.5 ? mix(0.4, 1.0, cu.y) : 1.0;
	if (fol_lod_dead(lv)) {
		VERTEX = vec3(0.0);
	}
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

void fragment() {
	if (fol_lod_drop(fol_lod, FRAGCOORD.xy)) {
		discard;
	}
	vec3 a = texture(tex_albedo, UV).rgb;
	vec3 nt = texture(tex_normal, UV).rgb * 2.0 - 1.0;
	nt.xy *= normal_strength;
	mat3 tbn = cotangent_frame(normalize(NORMAL), VERTEX, UV);
	NORMAL = normalize(tbn * normalize(nt));
	float low = 1.0 - smoothstep(0.0, moss_height, obj_y * 1.0);
	float side = 0.5 + 0.5 * wnor.y;                      // moss sits on up-facing surfaces
	vec3 col = a * tint * (0.42 + 0.58 * tone);
	// lichen / algae mottling at metre scale: wet tropical bark is never one flat grey (art review 1, L5/L6)
	vec3 wp = (INV_VIEW_MATRIX * vec4(VERTEX, 1.0)).xyz;
	float mott = sin(wp.x * 1.7 + sin(wp.y * 0.9) * 2.0) * sin(wp.z * 1.3 + wp.y * 0.6) * 0.5 + 0.5;
	col *= mix(vec3(0.86, 0.9, 0.82), vec3(1.08, 1.05, 0.98), mott);
	col = mix(col, moss * (0.5 + 0.8 * dot(a, vec3(0.3333))), clamp(low * (0.25 + 0.5 * side), 0.0, 0.7));
	col *= mix(1.0 - 0.38 * foot_dark, 1.0, smoothstep(0.0, 1.6, obj_y));     // damp, darker foot where the bark meets the litter
	float cl0 = canopy_light(wp, cn_h, TIME, cn_cov);
	col *= mix(cl0 * fol_ao, 1.0, 0.12 * cn_cov) * canopy_shade_tint(cl0);
	ALBEDO = col;
	ROUGHNESS = mix(0.92, 0.62, low * 0.5);
	SPECULAR = 0.18;
}
