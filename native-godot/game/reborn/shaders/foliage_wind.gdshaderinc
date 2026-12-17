// Mata Nui Reborn foliage - GPU wind v2 (original code, no third-party material).
//
// wind_mode 0: legacy per-shader sin() sway, left exactly as it was (the shaders keep their own code in that branch).
// wind_mode 1: v2 below.   wind_mode 2: no motion.
//
// v2 in one vertex-stage call, fol_wind_v2():
//  * height-dependent bend: the whole stem leans by (height / wind_h)^2, so the foot (height 0, and anything below it) never moves and the
//    crown moves most. wind_h is the kind's height in metres (object space, before the instance scale).
//  * coordinated gusts: the sway oscillation is a plane wave travelling along wind_dir (phase = dot(position, wind_dir)), so a gust front
//    crosses the forest instead of every tree moving in unison; its strength is wind_speed x (0.45 + wind_gust x wind_gust_amt) where
//    wind_gust (0..1) is the slow travelling noise the scatter advances. Displacement is mostly downwind with a little cross-wind sway.
//  * per-instance phase: INSTANCE_CUSTOM.z (use_custom = 1) or, without custom data, a hash of MODEL_MATRIX[3].xz; offsets each stem by up
//    to a quarter period of the main sway and fully for the flutter.
//  * species stiffness: wind_stiff (material) divides the bend; INSTANCE_CUSTOM.w jitters it by +-25 percent (0.5 = neutral).
//  * leaf flutter on top of the stem sway: small high-frequency motion weighted by the vertex wind weight (COLOR.a) and ramped in over
//    the first quarter of wind_h, so it is also zero at the foot.
//  * distance cut-off: wind_fade = (full strength distance, zero distance) in metres; beyond the second the function returns before any
//    trigonometry (no motion cost at range). The distance is per instance, so the branch is coherent.
// Output is an OBJECT-space displacement to add to VERTEX; amplitudes are world metres (uniform instance scale assumed).
#ifndef FOLIAGE_WIND_INC
#define FOLIAGE_WIND_INC
#include "res://reborn/shaders/foliage_common.gdshaderinc"

global uniform vec2 wind_dir;          // unit vector, world xz, direction the wind blows TOWARDS
global uniform float wind_speed;       // m/s
global uniform float wind_gust;        // 0..1, slow travelling noise
global uniform float wind_enabled;     // 0 / 1

uniform int wind_mode : hint_range(0, 2) = 0;
uniform float wind_h = 20.0;
uniform float wind_stiff = 1.0;
uniform vec2 wind_fade = vec2(70.0, 150.0);
uniform float wind_gust_amt = 0.6;

float fol_hash2(vec2 p) {
	p = fract(p * vec2(0.1031, 0.1030));
	p += dot(p, p.yx + 33.33);
	return fract((p.x + p.y) * p.x);
}

// vtx: VERTEX (object space)   weight: COLOR.a   leaf: 1 for leaf cards, 0 for wood   trunk_amp: metres of stem sway at height wind_h
// leaf_amp: leaf flutter scale (the legacy `sway`)   mm: MODEL_MATRIX   cu: INSTANCE_CUSTOM   cam: INV_VIEW_MATRIX[3].xyz   t: TIME
vec3 fol_wind_v2(vec3 vtx, float weight, float leaf, float trunk_amp, float leaf_amp, mat4 mm, vec4 cu, vec3 cam, float t) {
	vec3 org = mm[3].xyz;
	float on = wind_enabled * (1.0 - smoothstep(wind_fade.x, wind_fade.y, distance(org, cam)));
	if (on <= 0.0) {
		return vec3(0.0);
	}
	vec4 c = fol_custom(cu);
	float ph = use_custom > 0.5 ? c.z : fol_hash2(org.xz);
	float ph6 = ph * 6.2831853;
	float flex = (1.25 - 0.5 * c.w) / max(wind_stiff, 0.05);
	float hr = clamp(vtx.y / max(wind_h, 0.1), 0.0, 1.5);   // 0 at and below the foot
	vec2 wd = wind_dir / max(length(wind_dir), 0.0001);
	float strength = clamp(wind_speed * 0.2, 0.0, 2.0) * (0.45 + wind_gust * wind_gust_amt);
	// travelling gust front: the same wave phase for neighbours, offset per stem by a quarter period at most
	float osc = sin(t * (0.55 + 0.05 * wind_speed) - dot(org.xz, wd) * 0.035 + ph6 * 0.25);
	float along = (0.55 + 0.45 * osc) * strength;
	float cross_w = sin(t * 0.83 + ph6) * 0.22 * strength;
	vec2 disp = (wd * along + vec2(-wd.y, wd.x) * cross_w) * trunk_amp * (hr * hr) * flex * on;
	float droop = -dot(disp, disp) * 0.5 / max(wind_h, 1.0);      // a bent stem's tip also drops a little
	// leaf flutter, world axes
	float fw = weight * leaf * smoothstep(0.0, 0.25, hr);
	vec3 fp = vtx * 1.9;
	float f1 = sin(t * 3.1 + fp.x + fp.z + ph6);
	float f2 = sin(t * 4.3 + fp.y * 1.3 + ph6 * 1.7);
	float f3 = sin(t * 3.7 + fp.z * 1.1 - fp.x * 0.7 + ph6 * 0.6);
	vec3 flut = vec3(f1, f2 * 0.4, f3) * leaf_amp * 0.12 * fw * (0.35 + strength) * flex * on;
	vec3 wdisp = vec3(disp.x, droop, disp.y) + flut;
	// world -> object (rotation and uniform scale of the instance)
	float s2 = max(dot(mm[0].xyz, mm[0].xyz), 0.000001);
	return vec3(dot(mm[0].xyz, wdisp), dot(mm[1].xyz, wdisp), dot(mm[2].xyz, wdisp)) / s2;
}

#endif
