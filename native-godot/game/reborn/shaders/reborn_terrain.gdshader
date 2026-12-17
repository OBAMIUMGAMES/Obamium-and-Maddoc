shader_type spatial;
render_mode cull_back, diffuse_burley, specular_schlick_ggx;
// Mata Nui Reborn terrain. One shader for streaming sectors and the island-wide far layer.
// Heights come from an R32F texture sampled with texelFetch in the vertex stage, so the mesh needs no
// height data of its own. Normals and masks are baked offline. Colour here is a procedural stand-in that
// reads the geology (strata, scree, snow line, beaches); the scanned PBR ground layers are added per region.

uniform sampler2D hmap : filter_nearest, repeat_disable;
uniform sampler2D nmap : filter_linear, repeat_disable;
uniform sampler2D mmap : filter_linear, repeat_disable;
uniform sampler2D region_a : filter_linear, repeat_disable;   // ta ga po le
uniform sampler2D region_b : filter_linear, repeat_disable;   // ko onu
uniform sampler2D loaded_mask : filter_nearest, repeat_disable;
uniform vec2 tex_size = vec2(129.0, 129.0);
uniform vec2 island_origin = vec2(-1536.0, -2352.0);
uniform vec2 island_size = vec2(3072.0, 4704.0);
uniform vec2 sector_grid = vec2(12.0, 19.0);
uniform float sector_m = 256.0;
uniform float skirt_m = 6.0;
uniform bool is_far = false;
uniform float far_drop = 0.0;

varying vec3 wpos;
varying vec2 tuv;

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

// Beds of uneven thickness: each bed gets its own tone, the sequence dips and undulates across the landscape.
float beds(float y, vec2 xz, float thick, float seed) {
	float yy = y + 7.0 * (vnoise(xz * 0.011 + seed) - 0.5) + 1.6 * (vnoise(xz * 0.047 + seed * 1.7) - 0.5);
	float t = yy / thick;
	t += 1.1 * vnoise(vec2(t * 0.31, seed));
	float i = floor(t);
	float f = fract(t);
	float a = hash21(vec2(i, seed));
	float b = hash21(vec2(i - 1.0, seed));
	float tone = mix(b, a, smoothstep(0.0, 0.08, f));          // crisp bed boundary, weathered lip under it
	// compressed contrast, broken up along the bed and by fine weathering so a face reads as rock, not as stripes
	float broken = vnoise(xz * 0.9 + vec2(i * 3.1, 0.0)) * 0.5 + vnoise(xz * 3.7 + vec2(0.0, y * 0.6)) * 0.5;
	return clamp(0.5 + (tone - 0.5) * 0.52 + (broken - 0.5) * 0.30, 0.0, 1.0);
}

void vertex() {
	ivec2 ip = ivec2(floor(UV * tex_size));
	float h = texelFetch(hmap, ip, 0).r;
	VERTEX.y = h - COLOR.r * skirt_m - far_drop;
	wpos = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	tuv = UV;
}

void fragment() {
	if (is_far) {
		vec2 s = (wpos.xz - island_origin) / sector_m / sector_grid;
		if (s.x > 0.0 && s.x < 1.0 && s.y > 0.0 && s.y < 1.0 && texture(loaded_mask, s).r > 0.5) {
			discard;
		}
	}
	vec2 nrg = texture(nmap, tuv).rg * 2.0 - 1.0;
	float ny = sqrt(max(0.0, 1.0 - dot(nrg, nrg)));
	vec3 wn = normalize(vec3(nrg.x, ny, nrg.y));
	NORMAL = normalize((VIEW_MATRIX * vec4(wn, 0.0)).xyz);

	vec4 m = texture(mmap, tuv);
	float slope = m.r * 90.0;             // degrees (stored as deg * 255 / 90)
	float moist = m.g;
	float sed = m.b;
	float cliff = m.a;
	vec2 ruv = (wpos.xz - island_origin) / island_size;
	vec4 ra = texture(region_a, ruv);
	vec4 rb = texture(region_b, ruv);
	float y = wpos.y;
	float nz = vnoise(wpos.xz * 0.045) * 0.6 + vnoise(wpos.xz * 0.21) * 0.3 + vnoise(wpos.xz * 1.3) * 0.1;
	float vd = length(VERTEX);
	float band_fade = 1.0 - smoothstep(180.0, 900.0, vd);   // fine beds alias at a distance: relax to the mean tone
	// irregular sedimentary / lava beds: random tone per bed, uneven thickness, gently dipping and undulating
	float strata = mix(0.5, beds(y, wpos.xz, 2.6, 3.0), band_fade);
	float strata2 = mix(0.5, beds(y + 11.0, wpos.xz, 5.5, 9.0), band_fade);

	float rockw = smoothstep(34.0, 52.0, slope + nz * 8.0);
	vec3 col;
	// ground (flat enough to hold soil)
	vec3 g_ta = mix(vec3(0.060, 0.055, 0.052), vec3(0.14, 0.10, 0.08), nz);
	vec3 g_ga = mix(vec3(0.10, 0.27, 0.08), vec3(0.16, 0.34, 0.11), nz);
	vec3 g_po = mix(vec3(0.74, 0.52, 0.30), vec3(0.86, 0.66, 0.40), nz);
	vec3 g_le = mix(vec3(0.05, 0.19, 0.06), vec3(0.09, 0.26, 0.08), nz);
	vec3 g_ko = mix(vec3(0.36, 0.40, 0.33), vec3(0.50, 0.52, 0.48), nz);
	vec3 g_on = mix(vec3(0.20, 0.23, 0.18), vec3(0.30, 0.31, 0.26), nz);
	vec3 ground = (g_ta * ra.r + g_ga * ra.g + g_po * ra.b + g_le * ra.a + g_ko * rb.r + g_on * rb.g) / max(ra.r + ra.g + ra.b + ra.a + rb.r + rb.g, 0.001);
	// bare rock, banded by strata
	vec3 r_ta = mix(vec3(0.05, 0.05, 0.055), vec3(0.16, 0.14, 0.13), strata);
	vec3 r_ga = mix(vec3(0.46, 0.43, 0.36), vec3(0.68, 0.64, 0.54), strata);
	vec3 r_po = mix(mix(vec3(0.62, 0.30, 0.16), vec3(0.88, 0.62, 0.38), strata), vec3(0.93, 0.80, 0.58), strata2 * strata2);
	vec3 r_le = mix(vec3(0.20, 0.20, 0.17), vec3(0.32, 0.30, 0.25), strata);
	vec3 r_ko = mix(vec3(0.30, 0.31, 0.34), vec3(0.50, 0.50, 0.52), strata);
	vec3 r_on = mix(vec3(0.24, 0.26, 0.24), vec3(0.40, 0.40, 0.36), strata);
	vec3 rock = (r_ta * ra.r + r_ga * ra.g + r_po * ra.b + r_le * ra.a + r_ko * rb.r + r_on * rb.g) / max(ra.r + ra.g + ra.b + ra.a + rb.r + rb.g, 0.001);
	col = mix(ground, rock, max(rockw, cliff));
	// Ko-Wahi snow line with slope shedding
	float snowline = 250.0 + nz * 60.0 + (1.0 - clamp(rb.r * 1.6, 0.0, 1.0)) * 900.0;
	float snow = smoothstep(snowline, snowline + 40.0, y) * (1.0 - smoothstep(38.0, 58.0, slope));
	col = mix(col, vec3(0.93, 0.95, 1.0), snow);
	// sediment and moisture darken and cool the ground
	col = mix(col, col * vec3(0.55, 0.52, 0.45), clamp(sed * 0.8, 0.0, 0.6));
	col *= 1.0 - 0.25 * moist * (1.0 - rockw);
	// shore: wet sand and dry sand
	float shore = 1.0 - smoothstep(0.4, 4.0, y + nz * 1.4);
	vec3 sand = mix(vec3(0.80, 0.72, 0.52), vec3(0.62, 0.55, 0.40), 1.0 - smoothstep(0.0, 1.2, y));
	col = mix(col, sand, shore * (1.0 - rockw) * (1.0 - cliff));
	// seabed: pale sand in the shallows, darker with depth
	float sub = 1.0 - smoothstep(-0.5, 0.2, y);
	col = mix(col, mix(vec3(0.56, 0.52, 0.38), vec3(0.20, 0.24, 0.24), smoothstep(-3.0, -30.0, y)), sub);

	ALBEDO = col;
	ROUGHNESS = mix(0.92, 0.7, snow);
	SPECULAR = 0.25;
}
