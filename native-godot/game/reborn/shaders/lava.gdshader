shader_type spatial;
render_mode cull_disabled, diffuse_lambert, specular_schlick_ggx;
// Mata Nui Reborn lava. Three uses (uniform `mode`):
//   0 river ribbon:  UV.x bank to bank, UV.y metres along the flow, COLOR.r flow speed, COLOR.g fade (unused here)
//   1 lava fall:     UV.x across the sheet, UV.y metres fallen from the lip, streaks run downward and stretch
//   2 pool (Lake of Fire): flat plane at the lava level, shape from the baked water map (B channel), slow drift
// Look: what real lava lakes and rivers show (Kilauea, Halema'uma'u): a black basalt crust broken into plates, with
// orange-yellow cracks between them. The plates are the cells of a Voronoi diagram whose points wander with time, so
// plates drift apart and push together and the cracks open and close; the whole pattern is also carried along the flow
// (river), pulled downward (fall) or drifts slowly (pool). Motion is sized to be seen from phone distance (metres per
// second, not centimetres), and the crack pattern fades to its average glow with distance so it never shimmers.
// No simulation; the light is added by pooled OmniLights.

uniform int mode = 0;
uniform sampler2D winfo : filter_linear, repeat_disable;
uniform vec2 info_origin = vec2(-1536.0, -2352.0);
uniform vec2 info_size = vec2(3076.0, 4704.0);
uniform float glow = 2.6;
uniform float fall_height = 24.0;

varying float vspeed;
varying vec3 wpos;
varying float vdist;

vec2 hash22(vec2 p) {
	vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
	q += dot(q, q.yzx + 33.33);
	return fract((q.xx + q.yz) * q.zy);
}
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
// Wandering Voronoi: returns (distance to the crack between plates, plate temperature 0..1).
vec2 plates(vec2 p, float t, float wander) {
	vec2 ip = floor(p);
	float d1 = 8.0;
	float d2 = 8.0;
	float temp = 0.0;
	for (int j = -1; j <= 1; j++) {
		for (int i = -1; i <= 1; i++) {
			vec2 c = ip + vec2(float(i), float(j));
			vec2 h = hash22(c);
			vec2 pt = c + 0.12 + 0.76 * h + wander * sin(t * (0.25 + 0.45 * h) + h.yx * 6.2831);
			float d = length(pt - p);
			if (d < d1) {
				d2 = d1;
				d1 = d;
				temp = h.x;
			} else if (d < d2) {
				d2 = d;
			}
		}
	}
	return vec2((d2 - d1) * 0.5, temp);
}

void vertex() {
	vspeed = COLOR.r;
	wpos = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	vdist = length((MODELVIEW_MATRIX * vec4(VERTEX, 1.0)).xyz);
}

void fragment() {
	float edge;      // distance from the nearest crack, in plate units
	float temp;      // plate temperature
	float bank = 0.0;
	float dens = 1.0;
	float fade = smoothstep(120.0, 700.0, vdist);   // far away the pattern is replaced by its average glow
	float wob = 0.30 * (1.0 - fade);
	float pulse = 0.5 + 0.5 * sin(TIME * 0.9 + wpos.x * 0.013 + wpos.z * 0.017);
	if (mode == 0) {
		float across = abs(UV.x * 2.0 - 1.0);
		float v = mix(1.6, 4.2, vspeed) * (1.0 - 0.7 * smoothstep(0.55, 1.0, across));   // faster in the middle, sluggish at the banks
		vec2 pp = vec2(UV.x * 2.6, (UV.y - TIME * v) / 7.0);
		pp += 0.35 * vec2(vnoise(pp * 1.7 + 3.0), vnoise(pp * 1.7 + 11.0)) - 0.17;
		vec2 r = plates(pp, TIME, wob);
		edge = r.x;
		temp = r.y;
		bank = smoothstep(0.55, 1.0, across);
		dens = 1.0 - 0.55 * bank;
	} else if (mode == 1) {
		float t = clamp(UV.y / max(fall_height, 1.0), 0.0, 1.0);
		float a = vnoise(vec2(UV.x * 9.0, UV.y * 0.30 - TIME * 7.0));
		float b = vnoise(vec2(UV.x * 17.0 + 3.0, UV.y * 0.55 - TIME * 12.0));
		float n = a * 0.55 + b * 0.45;
		bank = smoothstep(0.78, 1.0, abs(UV.x * 2.0 - 1.0));
		edge = mix(0.02, 0.3, smoothstep(0.30, 0.75, n));
		temp = 0.6 + 0.4 * b;
		dens = 1.0 - 0.6 * bank + t * 0.1;
	} else {
		vec2 iuv = (wpos.xz - info_origin) / info_size;
		vec4 wi = texture(winfo, iuv);
		float depth = wi.b * wi.b * 20.0;
		if (depth < 0.03) {
			discard;
		}
		vec2 pp = wpos.xz / 15.0 + vec2(TIME * 0.055, TIME * 0.032);   // plates drift ~0.8 m/s
		pp += 0.45 * vec2(vnoise(pp * 1.3 + 3.0), vnoise(pp * 1.3 + 17.0)) - 0.22;
		vec2 r = plates(pp, TIME * 0.8, wob);
		edge = r.x;
		temp = r.y;
		bank = 1.0 - smoothstep(0.03, 1.4, depth);                       // thicker, cooler crust where the pool meets the rock
		dens = 1.0 - 0.6 * bank;
	}
	// crack glow: thin core plus a soft halo; widths grow with distance so they stay at least a pixel or two wide.
	// Cracks are not equally hot along their length: slow noise cools some stretches to a dull red and flares others.
	float w = (0.05 + 0.05 * vnoise(wpos.xz * 0.21 + TIME * 0.15)) + vdist * 0.00022;
	float vary = 0.25 + 1.0 * vnoise(wpos.xz * 0.11 + vec2(TIME * 0.07, -TIME * 0.05));
	float crack = (1.0 - smoothstep(0.0, w, edge)) * clamp(vary, 0.0, 1.2);
	float halo = (1.0 - smoothstep(0.0, w * 6.0, edge)) * clamp(vary, 0.2, 1.0);
	float hotplate = smoothstep(0.80, 1.0, temp);                      // a thin-crusted plate glows through its whole face
	float heat = clamp((crack * (0.85 + 0.35 * pulse) + halo * 0.09 + hotplate * (0.16 + 0.14 * halo)) * dens, 0.0, 1.0);
	float avg = (0.30 + 0.10 * pulse) * dens;                          // distant average, in step with the near look
	heat = mix(heat, avg, fade);
	vec3 crust = mix(vec3(0.012, 0.011, 0.012), vec3(0.05, 0.036, 0.032), vnoise(wpos.xz * 0.9 + UV * 7.0));
	vec3 hot = mix(vec3(1.0, 0.22, 0.02), vec3(1.0, 0.72, 0.22), pow(crack, 2.0));
	ALBEDO = mix(crust, vec3(0.15, 0.04, 0.01), heat);
	EMISSION = hot * heat * glow;
	ROUGHNESS = mix(0.85, 0.4, heat);
	SPECULAR = 0.2;
}
