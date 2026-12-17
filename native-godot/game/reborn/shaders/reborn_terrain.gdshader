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
uniform sampler2DArray tex_albedo : source_color, filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2DArray tex_normal : hint_normal, filter_linear_mipmap_anisotropic, repeat_enable;
uniform float detail_end = 260.0;      // metres: scan detail fades out, the hand-set colour and baked normal take over
uniform float rock_tile_m = 5.0;       // one scan tile covers this many metres on cliffs
uniform float ground_tile_m = 3.2;
uniform float detail_albedo = 0.85;
uniform float detail_normal = 0.9;
const vec3 LAYER_MEAN[12] = vec3[12](vec3(0.0397, 0.0304, 0.0214), vec3(0.0596, 0.0504, 0.0359), vec3(0.2488, 0.1375, 0.0646), vec3(0.2341, 0.2011, 0.1713), vec3(0.1567, 0.1157, 0.0814), vec3(0.2992, 0.1805, 0.0544), vec3(0.2226, 0.1002, 0.0576), vec3(0.3865, 0.3861, 0.3963), vec3(0.1037, 0.0550, 0.0247), vec3(0.0461, 0.0210, 0.0061), vec3(0.0572, 0.0869, 0.0231), vec3(0.0878, 0.0684, 0.0351));
uniform float le_tile_m = 3.0;         // Le-Wahi floor scans (layers 8-11): one tile covers this many metres, a fallen leaf is about 12 cm
uniform float floor_fill = 0.18;       // lifts the roof-shaded floor so it reads dim, not black (art review 4: filtered light, not a void)
uniform float le_floor = 1.0;          // 0 = the old procedural Le floor (A/B switch), 1 = scanned litter / mud / moss / bank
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

// Rock face tone. `u` runs along the face, `y` up it. Beds dip and undulate with u, vary in thickness, pinch out
// sideways into their neighbours and leave weathered ledges; water-stain streaks run down the face and a fine pitting
// breaks the rest. Nothing here repeats on a regular interval, so a cliff reads as one rock mass, not a stack of stripes.
float rockfield(float u, float y, float thick, float seed, float tilt, float streak) {
	float yy = y + tilt * u + 7.0 * (vnoise(vec2(u * 0.012 + seed, y * 0.004)) - 0.5) + 1.8 * (vnoise(vec2(u * 0.06 + seed * 1.7, y * 0.05)) - 0.5);
	float t = yy / thick + 1.6 * vnoise(vec2(u * 0.017 + seed, yy * 0.02 + seed));
	float i = floor(t);
	float f = fract(t);
	float a = hash21(vec2(i, seed));
	float b = hash21(vec2(i - 1.0, seed));
	float pinch = smoothstep(0.30, 0.55, vnoise(vec2(u * 0.045 + seed * 3.0, i * 1.7)));
	float tone = mix(a, mix(b, a, pinch), 0.65);
	float ledge = smoothstep(0.0, 0.10, f) * (0.80 + 0.20 * smoothstep(0.55, 1.0, f));   // dark recess under each bed's lip
	float st = vnoise(vec2(u * 0.55 + seed, y * 0.030)) * 0.55 + vnoise(vec2(u * 2.1, y * 0.09 + seed)) * 0.45;
	float pit = vnoise(vec2(u * 4.3, y * 4.1)) * 0.6 + vnoise(vec2(u * 11.0, y * 9.0)) * 0.4;
	float v = 0.5 + (tone - 0.5) * 0.34 + (st - 0.5) * streak + (pit - 0.5) * 0.24;
	return clamp(v * ledge + 0.03 * (1.0 - ledge), 0.0, 1.0);
}

// Basalt: tall hexagonal-ish joint columns with dark gaps, each column its own tone, broken by cross-joints.
float columns(float u, float y, float seed) {
	float cu = u / 1.5 + 0.7 * vnoise(vec2(u * 0.05, y * 0.03 + seed));
	float ci = floor(cu);
	float cf = fract(cu);
	float tone = hash21(vec2(ci, seed));
	float cj = floor(y / (3.0 + 4.0 * hash21(vec2(ci, seed + 5.0))) + hash21(vec2(ci, seed + 9.0)) * 9.0);
	float tj = hash21(vec2(ci, cj + seed));
	float gap = smoothstep(0.0, 0.09, cf) * smoothstep(1.0, 0.91, cf);
	float v = 0.42 + tone * 0.28 + tj * 0.14 + (vnoise(vec2(u * 3.0, y * 2.2)) - 0.5) * 0.18;
	return clamp(v * (0.35 + 0.65 * gap), 0.0, 1.0);
}


// Anti-tiled scan sample: the layer is read twice at different scales and rotations and the two are mixed by a slow noise,
// so no repeat period can be picked out on open ground.
// scan tone relative to the layer's own mean: mostly luminance (relief and variation), a little chroma
vec3 tone_ratio(vec3 c, vec3 mean_c) {
	vec3 r = c / max(mean_c, vec3(0.02));
	float l = dot(r, vec3(0.3333));
	return mix(vec3(l), r, 0.3);
}
vec3 scan_a(float layer, vec2 uv, float k) {
	vec2 uv2 = mat2(vec2(0.866, 0.5), vec2(-0.5, 0.866)) * uv * 0.37 + vec2(0.31, 0.77);
	vec3 a = texture(tex_albedo, vec3(uv, layer)).rgb;
	vec3 b = texture(tex_albedo, vec3(uv2, layer)).rgb;
	return mix(a, b, k);
}
vec3 scan_n(float layer, vec2 uv, float k) {
	vec2 uv2 = mat2(vec2(0.866, 0.5), vec2(-0.5, 0.866)) * uv * 0.37 + vec2(0.31, 0.77);
	vec3 a = texture(tex_normal, vec3(uv, layer)).rgb * 2.0 - 1.0;
	vec3 b = texture(tex_normal, vec3(uv2, layer)).rgb * 2.0 - 1.0;
	return mix(a, b, k);
}

#include "res://reborn/shaders/po_strata.gdshaderinc"
#include "res://reborn/shaders/canopy.gdshaderinc"

// Signed distance to the nearest shore from the baked water map, metres: > 0 over water, < 0 on land, -99 where no map covers the point.
float shore_sd(vec2 xz) {
	vec2 wuv = (xz - canopy_water_rect.xy) / canopy_water_rect.zw;
	if (canopy_water_on > 0.5 && wuv.x > 0.0 && wuv.y > 0.0 && wuv.x < 1.0 && wuv.y < 1.0) {
		return (textureLod(canopy_water, wuv, 0.0).g * 2.0 - 1.0) * 32.0;
	}
	return -99.0;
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
	float band_fade = (1.0 - smoothstep(90.0, 480.0, vd)) * smoothstep(22.0, 48.0, slope);   // fine detail aliases at a distance: relax to the mean tone
	vec2 tdir = normalize(vec2(-wn.z, wn.x) + vec2(0.0001));
	float u = dot(wpos.xz, tdir) + nz * 6.0;
	float macro = vnoise(wpos.xz * 0.0065 + 11.0);            // slow patches of tone across whole regions

	// Colour assembly (perf recovery T1): every region term is weighted by its region weight, and a term whose weight is exactly 0 adds
	// exactly +0.0 - so it is skipped. The six rock-strata fields and the Po bed strata used to run for every pixel at every distance;
	// now each runs only where its region is present, and none run on flat ground (rockmix == 0), where they would be multiplied away.
	// The result is bit-identical to the unpruned form (see tests/reborn/terrain_t1_diff.py).
	float rockw = smoothstep(34.0, 52.0, slope + nz * 8.0);
	float rockmix0 = max(rockw, cliff);
	float rsum = max(ra.r + ra.g + ra.b + ra.a + rb.r + rb.g, 0.001);

	vec3 po_col = vec3(0.0);
	if (ra.b > 0.0) {
		po_col = po_bed(po_rel_at(wpos));
	}

	// Le organics are also read by the Le floor scans below (le_dr, le_wet, le_mm)
	float le_dr = 0.0;
	float le_wet = 0.0;
	float le_mm = 0.0;
	vec3 ground = vec3(0.0);
	if (ra.r > 0.0) {
		ground += mix(vec3(0.060, 0.055, 0.052), vec3(0.14, 0.10, 0.08), nz) * ra.r;
	}
	if (ra.g > 0.0) {
		ground += mix(vec3(0.10, 0.21, 0.07), vec3(0.16, 0.28, 0.10), nz) * (0.85 + 0.3 * vnoise(wpos.xz * 0.4)) * ra.g;
	}
	if (ra.b > 0.0) {
		vec3 g_po = mix(vec3(0.42, 0.28, 0.16), vec3(0.54, 0.37, 0.22), nz) * (0.9 + 0.2 * vnoise(wpos.xz * 0.6));
		// soft beds are slopes of their own weathered shale, not drifted sand: above the floor the ground takes the bed colour
		g_po = mix(g_po, po_col * (0.85 + 0.3 * vnoise(wpos.xz * 0.3)), smoothstep(5.0, 22.0, slope) * smoothstep(1.5, 7.0, y - 30.9));
		// Po floor: hard-pan, gravel wash and packed sand in broad irregular patches, so the basin is never one flat sheet
		vec2 po_wp = wpos.xz + vec2(vnoise(wpos.xz * 0.05), vnoise(wpos.xz * 0.05 + 7.0)) * 26.0;      // warped so patches have ragged, wash-like edges
		float po_pan = smoothstep(0.45, 0.80, vnoise(po_wp * 0.011 + 5.0)) * (0.7 + 0.3 * vnoise(wpos.xz * 0.4));
		float po_grv = smoothstep(0.50, 0.85, vnoise(po_wp * 0.027 + 9.0)) * (1.0 - po_pan) * (0.6 + 0.4 * vnoise(wpos.xz * 0.9));
		g_po = mix(g_po, vec3(0.55, 0.42, 0.30) * (0.9 + 0.2 * vnoise(wpos.xz * 1.7)), po_pan * 0.7);
		g_po = mix(g_po, vec3(0.40, 0.29, 0.21) * (0.8 + 0.4 * vnoise(wpos.xz * 2.6)), po_grv * 0.6);
		float po_rip = sin(dot(wpos.xz, vec2(0.83, 0.56)) * 2.1 + vnoise(wpos.xz * 0.3) * 6.0);
		g_po *= 1.0 - 0.06 * po_rip * (1.0 - smoothstep(4.0, 12.0, slope)) * (1.0 - po_grv) * (1.0 - smoothstep(25.0, 60.0, length(VERTEX)));
		ground += g_po * ra.b;
	}
	if (ra.a > 0.0) {
		// rainforest floor: brown leaf litter with moss in the wet hollows and on the banks (art review 1, L3), never lawn
		// organic variation (owner review 3): domain-warped patches so nothing reads as a noise texture: fresh pale litter drifts,
		// dark bare wet soil along drainage lines, moss carpets in the damp hollows, and a leaf-scale mottle near the camera
		vec2 le_wp = wpos.xz + vec2(vnoise(wpos.xz * 0.08 + 2.0), vnoise(wpos.xz * 0.08 + 9.0)) * 9.0;
		le_dr = smoothstep(0.52, 0.82, vnoise(le_wp * 0.045 + 1.3));                                 // litter drifts
		le_wet = clamp(smoothstep(0.35, 0.8, moist + sed * 0.6) * smoothstep(0.35, 0.65, vnoise(le_wp * 0.11 + 4.0)) * 1.2, 0.0, 1.0);
		float le_mot = vnoise(wpos.xz * 2.3) * 0.6 + vnoise(wpos.xz * 5.1 + 3.0) * 0.4;
		// red-brown leaf litter (Daintree / Semuliki photos), not grey soil (art review le12e)
		vec3 le_litter = mix(vec3(0.095, 0.058, 0.034), vec3(0.150, 0.088, 0.048), nz) * (0.8 + 0.4 * vnoise(wpos.xz * 0.5));
		le_litter = mix(le_litter, vec3(0.175, 0.105, 0.055) * (0.85 + 0.3 * le_mot), le_dr * 0.65);
		le_litter = mix(le_litter, vec3(0.045, 0.034, 0.026), le_wet * 0.7);
		vec3 le_moss = mix(vec3(0.050, 0.090, 0.035), vec3(0.085, 0.130, 0.045), nz) * (0.85 + 0.3 * le_mot);
		le_mm = clamp(smoothstep(0.48, 0.78, vnoise(le_wp * 0.06 + 3.0)) * 0.6 + moist * 0.45 - le_dr * 0.3, 0.0, 0.8);
		ground += mix(le_litter, le_moss, le_mm) * ra.a;
	}
	if (rb.r > 0.0) {
		ground += mix(vec3(0.36, 0.40, 0.33), vec3(0.50, 0.52, 0.48), nz) * rb.r;
	}
	if (rb.g > 0.0) {
		ground += mix(vec3(0.20, 0.23, 0.18), vec3(0.30, 0.31, 0.26), nz) * rb.g;
	}
	ground /= rsum;

	// bare rock, banded by strata: only where rock shows (slope or cliff), and only the regions present
	vec3 rock = vec3(0.0);
	if (rockmix0 > 0.0) {
		bool bands = band_fade > 0.0;     // beyond 480 m or under 22 degrees the strata relax to exactly the mean tone 0.5
		if (ra.r > 0.0) {
			float st_ta = 0.5;
			if (bands) {
				st_ta = mix(0.5, mix(rockfield(u, y, 3.4, 3.0, 0.04, 0.30), columns(u, y, 4.0), 0.75 * smoothstep(0.25, 0.75, slope / 90.0 + nz * 0.15)), band_fade);
			}
			rock += mix(vec3(0.035, 0.035, 0.04), vec3(0.15, 0.135, 0.125), st_ta) * (0.85 + 0.3 * macro) * ra.r;
		}
		if (ra.g > 0.0) {
			float st_ga = bands ? mix(0.5, rockfield(u, y, 5.0, 7.0, -0.03, 0.62), band_fade) : 0.5;
			vec3 r_ga = mix(vec3(0.36, 0.34, 0.29), vec3(0.62, 0.59, 0.50), st_ga) * (0.85 + 0.3 * macro);
			r_ga = mix(r_ga, r_ga * vec3(0.62, 0.78, 0.45), smoothstep(0.55, 0.30, st_ga) * clamp(moist * 1.6, 0.0, 1.0) * 0.7);   // moss in the wet fluting
			rock += r_ga * ra.g;
		}
		if (ra.b > 0.0) {
			float st_po = bands ? mix(0.5, rockfield(u, y, 2.1, 9.0, 0.07, 0.34), band_fade) : 0.5;
			float po_streak = 0.82 + 0.36 * vnoise(vec2(u * 0.9, y * 0.04));                              // desert varnish: vertical streaks
			rock += po_col * mix(0.82, 1.12, st_po) * po_streak * (0.84 + 0.32 * macro) * ra.b;
		}
		if (ra.a > 0.0) {
			float st_le = bands ? mix(0.5, rockfield(u, y, 6.0, 5.0, 0.02, 0.55), band_fade) : 0.5;
			rock += mix(vec3(0.16, 0.16, 0.13), vec3(0.30, 0.28, 0.23), st_le) * (0.85 + 0.3 * macro) * ra.a;
		}
		if (rb.r > 0.0) {
			float st_ko = bands ? mix(0.5, rockfield(u, y, 11.0, 2.0, -0.05, 0.70), band_fade) : 0.5;
			rock += mix(vec3(0.26, 0.27, 0.30), vec3(0.52, 0.52, 0.53), st_ko) * (0.85 + 0.3 * macro) * rb.r;
		}
		if (rb.g > 0.0) {
			float st_on = bands ? mix(0.5, rockfield(u, y, 3.2, 8.0, 0.05, 0.45), band_fade) : 0.5;
			rock += mix(vec3(0.22, 0.24, 0.22), vec3(0.40, 0.40, 0.36), st_on) * (0.85 + 0.3 * macro) * rb.g;
		}
		rock /= rsum;
	}
	vec3 col = mix(ground, rock, rockmix0);
	// Ko-Wahi snow line with slope shedding
	float snowline = 250.0 + nz * 60.0 + (1.0 - clamp(rb.r * 1.6, 0.0, 1.0)) * 900.0;
	float snow = smoothstep(snowline, snowline + 40.0, y) * (1.0 - smoothstep(38.0, 58.0, slope));
	col = mix(col, vec3(0.84, 0.87, 0.93), snow);
	// sediment and moisture darken and cool the ground
	col = mix(col, col * vec3(0.55, 0.52, 0.45), clamp(sed * 0.8, 0.0, 0.6));
	col *= 1.0 - 0.25 * moist * (1.0 - rockw);
	// shore: wet sand and dry sand
	float shore = 1.0 - smoothstep(0.4, 4.0, y + nz * 1.4);
	vec3 sand = mix(vec3(0.70, 0.62, 0.44), vec3(0.46, 0.41, 0.30), 1.0 - smoothstep(0.0, 1.2, y));
	col = mix(col, sand, shore * (1.0 - rockw) * (1.0 - cliff));
	// seabed: pale sand in the shallows, darker with depth
	float sub = 1.0 - smoothstep(-0.5, 0.2, y);
	col = mix(col, mix(vec3(0.56, 0.52, 0.38), vec3(0.20, 0.24, 0.24), smoothstep(-3.0, -30.0, y)), sub);

	// scanned PBR detail: relief and tone variation from real rock and ground, colour stays with the biome palette
	vec3 wn2 = wn;
	float le_ro_out = 0.92;
	if (vd < detail_end) {
		float dfade = 1.0 - smoothstep(detail_end * 0.35, detail_end, vd);
		float ak = smoothstep(0.35, 0.65, vnoise(wpos.xz * 0.021 + 3.7));
		// ground layer by dominant region
		float gl = 4.0; float rl = 1.0;
		float mx = ra.r; 
		if (ra.g > mx) { mx = ra.g; gl = 5.0; rl = 1.0; }
		if (ra.b > mx) { mx = ra.b; gl = 6.0; rl = 2.0; }
		if (ra.a > mx) { mx = ra.a; gl = 5.0; rl = 1.0; }
		if (rb.r > mx) { mx = rb.r; gl = 7.0; rl = 3.0; }
		if (rb.g > mx) { mx = rb.g; gl = 3.0; rl = 1.0; }
		if (ra.r >= mx) { rl = 0.0; }
		float rockmix = max(rockw, cliff);
		float lwt = (le_floor > 0.5) ? ra.a / max(ra.r + ra.g + ra.b + ra.a + rb.r + rb.g, 0.001) * (1.0 - rockmix) : 0.0;   // share of Le-Wahi floor
		vec3 dmul = vec3(1.0);
		vec3 npert = vec3(0.0);
		if (rockmix < 0.98 && lwt < 0.95) {
			vec2 guv = wpos.xz / ground_tile_m;
			vec3 gd = tone_ratio(scan_a(gl, guv, ak), LAYER_MEAN[int(gl)]);
			dmul = mix(dmul, clamp(gd, vec3(0.45), vec3(gl > 5.5 && gl < 6.5 ? 1.25 : 1.7)), 1.0 - rockmix);   // sand scan must not blow the desert out
			vec3 gn = scan_n(gl, guv, ak);
			npert += vec3(gn.x, 0.0, gn.y) * (1.0 - rockmix);
			dmul = mix(vec3(1.0), dmul, 1.0 - lwt);
			npert *= 1.0 - lwt;
		}
		if (rockmix > 0.02) {
			vec3 w = pow(abs(wn), vec3(5.0));
			w /= (w.x + w.y + w.z);
			vec2 uvx = wpos.zy / rock_tile_m;
			vec2 uvy = wpos.xz / rock_tile_m;
			vec2 uvz = wpos.xy / rock_tile_m;
			vec3 rd = vec3(0.0);
			vec3 rn = vec3(0.0);
			if (w.x > 0.04) {
				rd += scan_a(rl, uvx, ak) * w.x;
				vec3 t = scan_n(rl, uvx, ak);
				rn += vec3(0.0, t.y, t.x) * w.x;
			}
			if (w.y > 0.04) {
				rd += scan_a(rl, uvy, ak) * w.y;
				vec3 t = scan_n(rl, uvy, ak);
				rn += vec3(t.x, 0.0, t.y) * w.y;
			}
			if (w.z > 0.04) {
				rd += scan_a(rl, uvz, ak) * w.z;
				vec3 t = scan_n(rl, uvz, ak);
				rn += vec3(t.x, t.y, 0.0) * w.z;
			}
			rd /= max(w.x * float(w.x > 0.04) + w.y * float(w.y > 0.04) + w.z * float(w.z > 0.04), 0.001);
			rd = clamp(tone_ratio(rd, LAYER_MEAN[int(rl)]), vec3(0.4), vec3(1.9));
			dmul = mix(dmul, rd, rockmix);
			npert = mix(npert, rn, rockmix);
		}
		col *= mix(vec3(1.0), dmul, detail_albedo * dfade);
		// Le-Wahi floor from real scans (art review 4, forest-floor overhaul). Four layers blended by weights that follow the
		// ecology: leaf litter is the ground, black mud in the drainage lines, moss carpets in the damp hollows, pale gravel on
		// the river banks. The palette above stays as the far colour; the scans fade in with `dfade`.
		float le_ro = 0.92;
		if (lwt > 0.02 && dfade > 0.0) {
			float sd = shore_sd(wpos.xz);
			float w_b = smoothstep(-6.0, -1.2, sd) * (1.0 - smoothstep(0.0, 0.8, sd));
			float w_m = le_wet * (1.0 - w_b);
			float w_o = le_mm * (1.0 - w_m) * (1.0 - w_b);
			float w_l = max(0.0, 1.0 - w_m - w_o - w_b);
			vec2 luv = wpos.xz / le_tile_m;
			vec2 ldx = dFdx(luv);
			vec2 ldy = dFdy(luv);
			vec3 lc = vec3(0.0);
			vec3 ln = vec3(0.0);
			float wsum = 0.0;
			if (w_l > 0.02) {
				vec3 a = textureGrad(tex_albedo, vec3(luv, 8.0), ldx, ldy).rgb;
				vec3 n = textureGrad(tex_normal, vec3(luv, 8.0), ldx, ldy).rgb * 2.0 - 1.0;
				if (vd < 70.0) {
					vec2 luv2 = mat2(vec2(0.866, 0.5), vec2(-0.5, 0.866)) * luv * 0.37 + vec2(0.31, 0.77);
					a = mix(a, textureGrad(tex_albedo, vec3(luv2, 8.0), ldx * 0.37, ldy * 0.37).rgb, ak);
					n = mix(n, textureGrad(tex_normal, vec3(luv2, 8.0), ldx * 0.37, ldy * 0.37).rgb * 2.0 - 1.0, ak);
				}
				lc += a * (1.0 + 0.3 * le_dr) * w_l;       // fresh litter drifts read brighter
				ln += n * w_l;
				wsum += w_l;
			}
			if (w_m > 0.02) {
				vec2 uvm = luv * 0.8 + 0.37;
				lc += textureGrad(tex_albedo, vec3(uvm, 9.0), ldx * 0.8, ldy * 0.8).rgb * w_m;
				ln += (textureGrad(tex_normal, vec3(uvm, 9.0), ldx * 0.8, ldy * 0.8).rgb * 2.0 - 1.0) * w_m;
				wsum += w_m;
			}
			if (w_o > 0.02) {
				vec2 uvo = luv * 1.3 + 0.11;
				lc += textureGrad(tex_albedo, vec3(uvo, 10.0), ldx * 1.3, ldy * 1.3).rgb * w_o;
				ln += (textureGrad(tex_normal, vec3(uvo, 10.0), ldx * 1.3, ldy * 1.3).rgb * 2.0 - 1.0) * w_o;
				wsum += w_o;
			}
			if (w_b > 0.02) {
				vec2 uvb = luv * 1.1 + 0.53;
				lc += textureGrad(tex_albedo, vec3(uvb, 11.0), ldx * 1.1, ldy * 1.1).rgb * w_b;
				ln += (textureGrad(tex_normal, vec3(uvb, 11.0), ldx * 1.1, ldy * 1.1).rgb * 2.0 - 1.0) * w_b;
				wsum += w_b;
			}
			lc /= max(wsum, 0.001);
			ln /= max(wsum, 0.001);
			// scan colour replaces the palette on Le ground; a slow patch noise keeps large areas from reading as one tile
			lc *= 0.85 + 0.3 * vnoise(wpos.xz * 0.02 + 5.0);
			float fl = lwt * dfade;
			col = mix(col, lc, fl);
			npert = mix(npert, vec3(ln.x, 0.0, ln.y), fl);
			le_ro = mix(0.92, (0.88 * w_l + 0.92 * w_m + 0.88 * w_o + 0.80 * w_b) / max(w_l + w_m + w_o + w_b, 0.001), fl);
		}
		le_ro_out = le_ro;
		// rainforest floor micro-relief: root humps, litter mounds and hollows a metre or two across (below the 2 m height grid)
		float lw = ra.a / max(ra.r + ra.g + ra.b + ra.a + rb.r + rb.g, 0.001) * (1.0 - rockmix);
		if (lw > 0.05) {
			float e = 0.35;
			vec2 hp = wpos.xz * 0.8 + vec2(vnoise(wpos.xz * 0.3), vnoise(wpos.xz * 0.3 + 5.0)) * 0.8;
			float h0 = vnoise(hp) + 0.5 * vnoise(hp * 2.3 + 5.0);
			float hx = vnoise(hp + vec2(e, 0.0)) + 0.5 * vnoise((hp + vec2(e, 0.0)) * 2.3 + 5.0);
			float hz = vnoise(hp + vec2(0.0, e)) + 0.5 * vnoise((hp + vec2(0.0, e)) * 2.3 + 5.0);
			npert += vec3(h0 - hx, 0.0, h0 - hz) * (0.7 * lw) * (1.0 - smoothstep(14.0, 30.0, slope));
			col *= 1.0 - 0.14 * lw * smoothstep(0.9, 0.4, h0);           // hollows hold the dark wet litter
		}
		wn2 = normalize(wn + npert * detail_normal * dfade);
		NORMAL = normalize((VIEW_MATRIX * vec4(wn2, 0.0)).xyz);
	}

	// under the rainforest roof the floor gets little light, broken by sun-flecks (not on cliffs: no roof over a rock face)
	float cn_cov = canopy_cover(wpos.xz) * (1.0 - smoothstep(30.0, 46.0, slope)) * (1.0 - cliff);
	float cl_f = canopy_light(wpos, 0.0, TIME, cn_cov);
	col *= mix(cl_f, 1.0, floor_fill * cn_cov) * canopy_shade_tint(cl_f);
	ALBEDO = col;
	ROUGHNESS = mix(le_ro_out, 0.7, snow);
	// under the roof there is no open sky to reflect: the sky's blue specular showed as blotches on the dark floor
	SPECULAR = 0.25 * (1.0 - 0.85 * cn_cov);
}
