shader_type spatial;
render_mode cull_disabled, diffuse_lambert, specular_schlick_ggx;
// Mata Nui Reborn lava. Three uses (uniform `mode`):
//   0 river ribbon:  UV.x bank to bank, UV.y metres along the flow, COLOR.r flow speed, COLOR.g fade (unused here)
//   1 lava fall:     UV.x across the sheet, UV.y metres fallen from the lip, streaks run downward and stretch
//   2 pool (Lake of Fire): flat plane at the lava level, shape from the baked water map (B channel), slow drift
// Emission is a dark crust cracked open by scrolling noise: orange cracks, a yellow-white core where it is hottest,
// cooler crust at the banks and at the edge of the pool. No simulation; the light is added by pooled OmniLights.

uniform int mode = 0;
uniform sampler2D winfo : filter_linear, repeat_disable;
uniform vec2 info_origin = vec2(-1536.0, -2352.0);
uniform vec2 info_size = vec2(3076.0, 4704.0);
uniform float glow = 2.6;
uniform float fall_height = 24.0;

varying float vspeed;
varying vec3 wpos;

float hash21(vec2 p) {
	p = fract(p * vec2(123.34, 456.21));
	p += dot(p, p + 45.32);
	return fract(p.x * p.y);
}
float vnoise(vec2 p) {
	vec2 i = floor(p);
	vec2 f = fract(p);
	f = f * f * (3.0 - 2.0 * f);
	return mix(mix(hash21(i), hash21(i + vec2(1, 0)), f.x), mix(hash21(i + vec2(0, 1)), hash21(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) {
	return vnoise(p) * 0.55 + vnoise(p * 2.1 + 5.3) * 0.30 + vnoise(p * 4.3 + 11.7) * 0.15;
}

void vertex() {
	vspeed = COLOR.r;
	wpos = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
}

void fragment() {
	float heat;
	float bank = 0.0;
	if (mode == 0) {
		float across = abs(UV.x * 2.0 - 1.0);
		float sp = mix(0.5, 2.6, vspeed);
		float a = fbm(vec2(UV.x * 4.0, UV.y * 0.14 - TIME * sp * 0.07));
		float b = fbm(vec2(UV.x * 8.0 + 7.0, UV.y * 0.30 - TIME * sp * 0.13));
		float n = a * 0.6 + b * 0.4;
		bank = smoothstep(0.5, 1.0, across);
		heat = smoothstep(0.58, 0.30, n) * (1.0 - bank * 0.85) + 0.28 * (1.0 - bank);
	} else if (mode == 1) {
		float t = clamp(UV.y / max(fall_height, 1.0), 0.0, 1.0);
		float a = fbm(vec2(UV.x * 9.0, UV.y * 0.16 - TIME * 3.2));
		float b = fbm(vec2(UV.x * 17.0 + 3.0, UV.y * 0.34 - TIME * 6.0));
		float n = a * 0.55 + b * 0.45;
		bank = smoothstep(0.78, 1.0, abs(UV.x * 2.0 - 1.0));
		heat = smoothstep(0.62, 0.28, n) * 0.9 + 0.30;
		heat = clamp(heat * (1.0 - bank * 0.7) + t * 0.1, 0.0, 1.0);
	} else {
		vec2 iuv = (wpos.xz - info_origin) / info_size;
		vec4 wi = texture(winfo, iuv);
		float depth = wi.b * wi.b * 20.0;
		if (depth < 0.03) {
			discard;
		}
		float a = fbm(wpos.xz * 0.045 + vec2(TIME * 0.012, TIME * 0.007));
		float b = fbm(wpos.xz * 0.11 - vec2(TIME * 0.02, -TIME * 0.015) + 9.1);
		float n = a * 0.55 + b * 0.45;
		bank = 1.0 - smoothstep(0.03, 1.2, depth);                       // a cooling crust where the pool meets the rock
		heat = smoothstep(0.55, 0.28, n) * (1.0 - bank * 0.75) + 0.22 * (1.0 - bank);
	}
	heat = clamp(heat, 0.0, 1.0);
	vec3 crust = mix(vec3(0.025, 0.02, 0.02), vec3(0.09, 0.045, 0.03), vnoise(UV * 23.0 + wpos.xz * 0.3));
	vec3 hot = mix(vec3(1.0, 0.26, 0.03), vec3(1.0, 0.78, 0.25), pow(heat, 3.0));
	ALBEDO = mix(crust, vec3(0.2, 0.05, 0.01), heat);
	EMISSION = hot * heat * glow;
	ROUGHNESS = mix(0.9, 0.45, heat);
	SPECULAR = 0.2;
}
