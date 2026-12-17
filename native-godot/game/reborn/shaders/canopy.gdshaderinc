// Rainforest canopy light (art review 2, fix 1). Under a closed roof the floor, the trunks and the understory get a small
// fraction of the open-sky light, broken by sun-flecks a few metres wide where light slips through. The roof is where Le-Wahi
// is dominant and the treefall-gap noise is below the scatter's gap threshold (Scatter bakes the same noise into
// canopy_gap, so the dark floor stops exactly where the trees stop). Things high in the crown (h above ~32 m) are the roof
// itself and stay lit. Globals are set by Scatter.publish_canopy(); canopy_on stays 0 until then.

global uniform sampler2D canopy_gap;      // r: gap noise 0..1 (0.65 = the scatter's gap threshold)
global uniform sampler2D canopy_reg_a;    // biome weights ta ga po le
global uniform sampler2D canopy_reg_b;    // biome weights ko onu
global uniform vec4 canopy_rect;          // island origin xz, size xz (metres)
global uniform float canopy_on;
global uniform sampler2D canopy_water;     // the baked water map: g = signed shore distance, (sd / 32) * 0.5 + 0.5, sd > 0 in water
global uniform vec4 canopy_water_rect;    // its origin xz, size xz (metres)
global uniform float canopy_water_on;

float cn_hash(vec2 p) {
	p = fract(p * vec2(123.34, 456.21));
	p += dot(p, p + 45.32);
	return fract(p.x * p.y);
}
float cn_noise(vec2 p) {
	vec2 i = floor(p);
	vec2 f = fract(p);
	f = f * f * (3.0 - 2.0 * f);
	return mix(mix(cn_hash(i), cn_hash(i + vec2(1, 0)), f.x), mix(cn_hash(i + vec2(0, 1)), cn_hash(i + vec2(1, 1)), f.x), f.y);
}

// 0 in the open, 1 under a closed rainforest roof.
float canopy_cover(vec2 xz) {
	vec2 uv = (xz - canopy_rect.xy) / canopy_rect.zw;
	if (canopy_on < 0.5 || uv.x <= 0.0 || uv.y <= 0.0 || uv.x >= 1.0 || uv.y >= 1.0) {
		return 0.0;
	}
	vec4 a = textureLod(canopy_reg_a, uv, 0.0);
	vec4 b = textureLod(canopy_reg_b, uv, 0.0);
	float le = a.a / max(a.r + a.g + a.b + a.a + b.r + b.g, 0.001);
	if (le <= 0.40) {
		return 0.0;   // smoothstep(0.40, 0.75, le) is exactly 0 here, so the gap, noise and water terms below cannot change the result
	}
	float g = textureLod(canopy_gap, uv, 0.0).r;
	// the gap's rim is ragged, not a contour line: crowns overhang it by a few metres here and fall short there (owner review 3:
	// the lit/dark boundary read as a hard edge)
	float rag = cn_noise(xz * 0.09) * 0.6 + cn_noise(xz * 0.31 + 7.0) * 0.4 - 0.5;
	float cover = smoothstep(0.40, 0.75, le) * (1.0 - smoothstep(0.555, 0.69, g + rag * 0.09));
	vec2 wuv = (xz - canopy_water_rect.xy) / canopy_water_rect.zw;
	if (canopy_water_on > 0.5 && wuv.x > 0.0 && wuv.y > 0.0 && wuv.x < 1.0 && wuv.y < 1.0) {
		// no tree stands in a river: the roof opens over the water and its banks are lit for a crown's half-width, ragged
		float sd = (textureLod(canopy_water, wuv, 0.0).g * 2.0 - 1.0) * 32.0;
		cover *= smoothstep(3.0, 19.0, -sd + rag * 10.0);
	}
	return cover;
}

// Light left in the deep shade of a closed roof (a fraction of open-sky light). It was 0.26; at that level the buttresses and the floor
// read black (5-17 / 255 in the le24 renders) and the brief asks for filtered light, not a dark forest.
const float SHADE_FLOOR = 0.34;

// Shade under a rainforest roof is leaf-filtered skylight: warmer and greener than the open sky's blue fill, so shaded bark and
// litter read olive-brown rather than blue-black. cl is the canopy light multiplier (1 in a fleck or in the open = no tint).
vec3 canopy_shade_tint(float cl) {
	return mix(vec3(1.14, 1.05, 0.74), vec3(1.0), smoothstep(SHADE_FLOOR, 0.92, cl));
}

// Light multiplier for a surface at world position wp, h metres above its own base (0 for the ground), at time t.
// cover comes from canopy_cover (callers may compute it per vertex).
float canopy_light_r(vec3 wp, float h, float t, float cover, vec2 ramp) {
	float c = cover * (1.0 - smoothstep(ramp.x, ramp.y, h));
	if (c <= 0.001) {
		return 1.0;
	}
	// fleck pattern projected down the (nominal) sun direction, so it lands on trunks as on the floor, drifting as leaves move
	vec2 p = (wp.xz - wp.y * vec2(0.42, 0.30)) * 0.22 + vec2(sin(t * 0.21), cos(t * 0.17)) * 0.12;
	float f = cn_noise(p) * 0.62 + cn_noise(p * 2.7 + 3.1) * 0.38;
	float fleck = smoothstep(0.66, 0.72, f);
	return mix(1.0, mix(SHADE_FLOOR, 1.0, fleck), c);
}

// The default roof ramp (crowns above 32 m are the roof). Secondary-canopy kinds pass their own ramp to canopy_light_r: their
// crowns ARE the roof for the understory below, so they are lit from about half their height up while their trunks stay dark.
float canopy_light(vec3 wp, float h, float t, float cover) {
	return canopy_light_r(wp, h, t, cover, vec2(14.0, 32.0));
}
