// Mata Nui Reborn foliage - complementary-dither LOD crossfade for gl_compatibility (original code, no third-party material).
//
// Why a shader dither: probes (tests/reborn/multimesh_matrix_test.gd) show VISIBILITY_RANGE_FADE_SELF does NOT fade in
// gl_compatibility - coverage is strictly 0 or 1 and the margin only draws both tiers at full opacity until `end + margin`. Alpha-to-
// coverage and blending are avoided on purpose: the fade is a screen-space ordered threshold followed by `discard`, so every tier
// stays in the opaque / alpha-scissor pass (no sorting, no extra overdraw beyond the overlap of the two tiers inside the fade zone).
//
// Per instance the VERTEX stage turns the camera distance d into two levels:
//   out: 1 - s_out, s_out = clamp((d - lod_out.x) / (lod_out.y - lod_out.x), 0, 1)   (this tier fades OUT over lod_out; (0,0) = never)
//   in : s_in, the same ramp over lod_in                                              (this tier fades IN over lod_in; (0,0) = always in)
// The FRAGMENT stage compares a per-pixel threshold t in (0,1) with them:
//   keep the pixel when  t < out_level  AND  t >= 1 - in_level
// A tier fading out and the next tier fading in over the SAME (start, end) get out_level = 1 - s and 1 - in_level = 1 - s, the identical
// float, so a pixel is kept by exactly one of them: coverage sums to one at every distance, with no gap and no overlap (proved
// numerically in the test: red + green == every pixel). A tier with both a fade-in and a fade-out (a middle tier) keeps t in
// [1 - s_in, 1 - s_out) and still tiles with both neighbours.
//
// lod_mode 0: no dither, levels are (1, 1), nothing is evaluated; the node's visibility_range_* (FADE_DISABLED) cut the tiers and its
//   margins are the hysteresis (hides at end + margin walking away, shows again at end - margin walking back - measured).
// lod_mode 1: dither. The shader fade is a pure function of distance, so there is no threshold to chatter around: it needs no hysteresis
//   inside the zone. The node-level visibility range must contain the whole fade zone (begin <= lod_in.x - cell radius, end >= lod_out.y
//   + cell radius); its hysteresis then only toggles nodes that are already fully faded.
//
// Pattern: 4x4 Bayer from a const float[16] (one array fetch, integer bit-and, no trig). Exactly 16 coverage levels, exact complement,
// stable (no temporal shimmer). `#define FOL_DITHER_IGN` before the include switches to interleaved gradient noise (no array, continuous
// levels, grainier); not shipped as default.
#ifndef FOLIAGE_LOD_INC
#define FOLIAGE_LOD_INC
#include "res://reborn/shaders/foliage_common.gdshaderinc"

uniform int lod_mode : hint_range(0, 1) = 0;
// NOT `instance uniform`: in gl_compatibility every node whose material has instance uniforms reserves 16 slots of one 4096-item buffer
// ("Too many instances using shader instance variables", measured: ~256 nodes), and the scatter has thousands of MultiMeshInstance3D.
// So the fade zone is a plain material uniform and each LOD tier gets its own ShaderMaterial (same Shader resource: no extra program).
uniform vec2 lod_in = vec2(0.0);    // metres from the camera: this tier fades IN from start to end ((0,0) = no fade-in)
uniform vec2 lod_out = vec2(0.0);   // metres from the camera: this tier fades OUT from start to end ((0,0) = no fade-out)

varying flat vec2 fol_lod;                    // (out level, in level), constant over the instance

const float FOL_BAYER4[16] = float[16](0.0, 8.0, 2.0, 10.0, 12.0, 4.0, 14.0, 6.0, 3.0, 11.0, 1.0, 9.0, 15.0, 7.0, 13.0, 5.0);

// Vertex stage: origin = MODEL_MATRIX[3].xyz, cam = INV_VIEW_MATRIX[3].xyz. Returns (out level, in level); (1, 1) when lod_mode is 0.
vec2 fol_lod_level(vec3 origin, vec3 cam) {
	if (lod_mode == 0) {
		return vec2(1.0);
	}
	float d = distance(origin, cam);
	float s_out = lod_out.y > lod_out.x ? clamp((d - lod_out.x) / (lod_out.y - lod_out.x), 0.0, 1.0) : 0.0;
	float s_in = lod_in.y > lod_in.x ? clamp((d - lod_in.x) / (lod_in.y - lod_in.x), 0.0, 1.0) : 1.0;
	return vec2(1.0 - s_out, s_in);
}

// Vertex stage: true when the instance is completely faded (collapse VERTEX to the origin so its triangles are degenerate and cost nothing).
bool fol_lod_dead(vec2 lv) {
	return lv.x <= 0.0 || lv.y <= 0.0;
}

float fol_threshold(vec2 frag) {
#ifdef FOL_DITHER_IGN
	return fract(52.9829189 * fract(dot(frag, vec2(0.06711056, 0.00583715))));
#else
	int x = int(frag.x) & 3;
	int y = int(frag.y) & 3;
	return (FOL_BAYER4[y * 4 + x] + 0.5) / 16.0;
#endif
}

// Fragment stage: `if (fol_lod_drop(fol_lod, FRAGCOORD.xy)) { discard; }` - false without a fetch for every instance outside a fade zone.
bool fol_lod_drop(vec2 lv, vec2 frag) {
	if (lv.x >= 1.0 && lv.y >= 1.0) {
		return false;
	}
	float t = fol_threshold(frag);
	return t >= lv.x || t < 1.0 - lv.y;
}

#endif
