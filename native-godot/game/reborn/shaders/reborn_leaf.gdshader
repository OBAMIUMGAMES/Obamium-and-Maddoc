shader_type spatial;
render_mode cull_disabled, diffuse_burley, specular_disabled;
// Mata Nui Reborn foliage cards. Each card samples a 2x2 atlas of real leaf clumps (composited offline from Poly Haven leaf
// scans). The card's own flat normal is blended toward a rounded crown normal (object-space direction from the crown's centre)
// so a canopy shades as one soft mass instead of a pile of lit rectangles; light is also let through the leaf (backlight), and
// the tone varies per tree. Vertex colour: rgb baked inner-to-outer tone, alpha wind weight.

uniform sampler2D tex_leaf : source_color, filter_linear_mipmap, repeat_disable;
uniform vec3 tint : source_color = vec3(0.82, 0.92, 0.7);
uniform vec3 tint_alt : source_color = vec3(0.98, 0.94, 0.62);   // sun-bleached / young-leaf variation mixed in by a per-tree and per-cluster noise
uniform vec3 crown_c = vec3(0.0, 30.0, 0.0);                  // object-space crown centre, metres (before the instance scale)
uniform float crown_r = 12.0;
uniform float round_normal = 0.75;                            // 0 flat card normals, 1 fully rounded crown normals
uniform float scissor = 0.46;
uniform float sway = 0.9;
uniform float backlight = 0.55;
uniform float dry = 0.0;                                      // 1 = fallen litter: the green scan is re-coloured by its luminance (brown, not olive-black)
uniform float ground = 0.0;                                   // 1 = lying on the floor: lit with the up normal whichever side faces the camera
uniform float b_sway = 0.35;                                  // wind v2 only: stem sway of the bark material of the same tree (keep equal)

varying float tone;
varying float var_t;
varying vec3 up_n;
varying vec3 ctone;
varying float cn_cov;
varying float cn_h;
varying vec3 cn_w;
varying float fol_ao;

#include "res://reborn/shaders/crown_tone.gdshaderinc"
#include "res://reborn/shaders/canopy.gdshaderinc"
#include "res://reborn/shaders/foliage_lod.gdshaderinc"
#include "res://reborn/shaders/foliage_wind.gdshaderinc"

float hash(vec3 p) {
	p = fract(p * 0.3183099 + vec3(0.1, 0.2, 0.3));
	p *= 17.0;
	return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}

void vertex() {
	vec3 org = MODEL_MATRIX[3].xyz;
	vec3 cam = INV_VIEW_MATRIX[3].xyz;
	vec3 w = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	float k = clamp(VERTEX.y / 30.0, 0.0, 1.5) * COLOR.a;
	vec4 cu = fol_custom(INSTANCE_CUSTOM);
	vec2 lv = fol_lod_level(org, cam);
	fol_lod = lv;
	if (wind_mode == 0) {
		float ph = hash(floor(org * 0.5)) * 6.28;
		VERTEX.x += (sin(TIME * 1.1 + w.x * 0.19 + ph) * 0.5 + sin(TIME * 2.3 + w.z * 0.3)) * sway * 0.35 * k;
		VERTEX.z += cos(TIME * 0.9 + w.z * 0.17 + ph) * sway * 0.35 * k;
		VERTEX.y += sin(TIME * 1.7 + w.x * 0.25) * sway * 0.08 * k;
	} else if (wind_mode == 1) {
		VERTEX += fol_wind_v2(VERTEX, COLOR.a, 1.0, b_sway * 2.0, sway, MODEL_MATRIX, INSTANCE_CUSTOM, cam, TIME);
	}
	tone = COLOR.r;
	ctone = crown_tone(org.xz);
	var_t = clamp(0.5 + 0.5 * sin(org.x * 0.011 + org.z * 0.017 + hash(floor(org)) * 3.0) + 0.25 * (hash(floor(w * 0.4)) - 0.5), 0.0, 1.0);
	vec3 radial = normalize(VERTEX - crown_c + vec3(0.0, 0.0001, 0.0));
	vec3 flat_n = NORMAL;
	vec3 mixed = normalize(mix(flat_n, radial, round_normal));
	NORMAL = mixed;
	up_n = vec3(0.0, 1.0, 0.0);
	cn_w = w;
	cn_h = w.y - org.y;
	cn_cov = use_custom > 0.5 ? 1.0 - cu.x : canopy_cover(org.xz);
	fol_ao = use_custom > 0.5 ? mix(0.4, 1.0, cu.y) : 1.0;
	if (fol_lod_dead(lv)) {
		VERTEX = vec3(0.0);
	}
}

void fragment() {
	if (fol_lod_drop(fol_lod, FRAGCOORD.xy)) {
		discard;
	}
	vec4 t = texture(tex_leaf, UV);
	ALPHA = t.a;
	ALPHA_SCISSOR_THRESHOLD = scissor;
	float lum = dot(t.rgb, vec3(0.3333));
	vec3 tn = mix(tint, tint_alt, var_t * 0.6);
	vec3 base = mix(t.rgb * tn * ctone, vec3(lum) * 2.4 * tn, dry);
	float shade = 0.5 + 0.9 * tone;
	float cl0 = canopy_light(cn_w, cn_h, TIME, cn_cov);
	vec3 shade_tint = canopy_shade_tint(cl0);
	float cl = cl0 * fol_ao;
	if (ground > 0.5) {
		cl = mix(cl, 1.0, 0.18 * cn_cov);   // the same shade lift as the terrain floor (floor_fill), so litter cards match the ground they lie on
	}
	ALBEDO = base * shade * cl * shade_tint;
	if (ground > 0.5) {
		// Litter lies in the blue skylight of the shade: a dark brown albedo there reads grey-lilac next to the saturated floor
		// (bisected in the le22 renders). So the card keeps a clearly warm, mid-bright albedo, varied per card.
		ALBEDO = tn * mix(0.8, 1.5, var_t) * (0.7 + lum * 3.0) * shade * cl * shade_tint;
	}
	ROUGHNESS = 0.85;
	BACKLIGHT = (ground > 0.5) ? vec3(0.0) : base * backlight * cl;   // litter lies on the floor: nothing to transmit, and the sky-lit backlight read dark blue
	if (ground > 0.5) {
		NORMAL = normalize((VIEW_MATRIX * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
	} else if (!FRONT_FACING) {
		NORMAL = -NORMAL;
	}
}
