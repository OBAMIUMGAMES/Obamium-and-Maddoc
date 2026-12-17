shader_type spatial;
render_mode blend_mix, depth_draw_never, cull_back, diffuse_lambert, specular_schlick_ggx;
// Mata Nui Reborn standing water: the open sea, lakes and the marsh film. One shader, three uses (uniform `body`).
// Shape comes from the baked water map (water_info.bin): R depth, G signed shore distance, B lava depth, A calm-water flag.
// No fluid simulation: a few travelling waves, a swash front that advances and retreats along every shore, foam lines,
// depth-based tint with the sea floor showing through the shallows.

uniform sampler2D winfo : filter_linear, repeat_disable;
uniform sampler2D wnrm : hint_normal, filter_linear_mipmap, repeat_enable;
uniform vec2 info_origin = vec2(-1536.0, -2352.0);
uniform vec2 info_size = vec2(3076.0, 4704.0);
uniform int body = 0;                      // 0 open sea, 1 calm water (lake, marsh)
uniform vec3 shallow_col : source_color = vec3(0.10, 0.58, 0.56);
uniform vec3 deep_col : source_color = vec3(0.012, 0.11, 0.27);
uniform vec3 sky_col : source_color = vec3(0.55, 0.70, 0.88);
uniform float wave_amp = 1.0;
uniform float swash_amp = 1.0;

varying vec3 wpos;
varying float whgt;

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

// returns (height, d/dx, d/dz); `n` waves, finer ones only for the pixel normal
vec3 waves(vec2 p, float t, int n) {
	vec3 r = vec3(0.0);
	const vec2 dir[4] = vec2[4](vec2(0.923, 0.385), vec2(-0.350, 0.937), vec2(0.623, -0.782), vec2(-0.80, -0.60));
	const float len[4] = float[4](62.0, 29.0, 13.0, 6.5);
	const float amp[4] = float[4](0.38, 0.19, 0.07, 0.03);
	for (int i = 0; i < 4; i++) {
		if (i >= n) break;
		float k = 6.2831853 / len[i];
		float w = sqrt(9.81 * k);
		float ph = k * dot(dir[i], p) - w * t;
		float a = amp[i];
		r.x += a * sin(ph);
		r.yz += a * k * cos(ph) * dir[i];
	}
	return r;
}

void vertex() {
	wpos = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	whgt = 0.0;
	if (body == 0) {
		vec2 iuv = (wpos.xz - info_origin) / info_size;
		float r = textureLod(winfo, iuv, 0.0).r;
		float depth = r * r * 40.0;
		float amp = wave_amp * clamp(depth / 7.0, 0.10, 1.0);
		float near = 1.0 - smoothstep(60.0, 220.0, length(wpos - CAMERA_POSITION_WORLD));
		vec3 w = waves(wpos.xz, TIME, 1);
		vec3 w2 = waves(wpos.xz, TIME, 2) - w;
		float h = (w.x + w2.x * near) * amp;
		VERTEX.y += h;
		whgt = h / 0.5;
	}
}

void fragment() {
	vec2 iuv = (wpos.xz - info_origin) / info_size;
	vec4 wi = texture(winfo, iuv);
	float depth = wi.r * wi.r * 40.0;
	float calm = wi.a;
	float sd = (wi.g * 2.0 - 1.0) * 32.0;      // metres into the water from the shore
	if (body == 0 && (calm > 0.02 || wi.b > 0.02)) {
		discard;
	}
	if (body == 1 && calm < 0.5) {
		discard;
	}

	float vdist = length(CAMERA_POSITION_WORLD - wpos);
	float nfade = 1.0 - smoothstep(60.0, 700.0, vdist);       // fine normals alias into moire far away: relax to a flat sea
	vec3 nrm = vec3(0.0, 1.0, 0.0);
	if (nfade > 0.0) {
		// Exact early-out: beyond 700 m nfade is exactly 0, so the wave slope and the detail normals are multiplied by 0 and the normal is
		// exactly (0, 1, 0). Skipping the 4 wave terms (sin + cos each) and the two normal-map taps there removes the cost on the far sea,
		// where almost every pixel of the island's surrounding water lies. The branch is coherent over large screen regions.
		float amp = ((body == 0) ? wave_amp * clamp(depth / 7.0, 0.10, 1.0) : 0.12) * nfade;
		vec3 w = waves(wpos.xz, TIME, 4);
		nrm = normalize(vec3(-w.y * amp, 1.0, -w.z * amp));
		vec2 uv1 = wpos.xz * 0.05 + vec2(TIME * 0.011, TIME * 0.017);
		vec2 uv2 = wpos.xz * 0.19 - vec2(TIME * 0.021, TIME * 0.009);
		vec3 n1 = texture(wnrm, uv1).xyz * 2.0 - 1.0;
		vec3 n2 = texture(wnrm, uv2).xyz * 2.0 - 1.0;
		float detail = ((body == 0) ? 0.30 : 0.18) * nfade;
		nrm = normalize(nrm + vec3(n1.x + n2.x, 0.0, n1.y + n2.y) * detail);
	}

	// tint: turquoise shallows into deep blue; the bed shows through while it is shallow
	float dk = smoothstep(0.2, 15.0, depth);
	vec3 col = mix(shallow_col, deep_col, dk);
	float alpha = mix(0.34, 0.97, smoothstep(0.0, 3.2, depth));
	if (body == 1) {
		alpha = mix(0.5, 0.95, smoothstep(0.0, 1.6, depth));
	}

	// foam: a swash front that advances and retreats, wave lines running up the shore, whitecaps in deep water
	float sw = 0.5 + 0.5 * sin(TIME * 0.8 + wpos.x * 0.011 + wpos.z * 0.017);
	float front = mix(0.5, 3.4, sw) * swash_amp;
	// The foam noise only matters where a foam term can be non-zero: the swash edge (sd in (-0.3, front + 1.3)), the shore lines
	// (sd in (0.3, 9)) and the whitecaps (whgt > 0.5). Everywhere else every term it multiplies is exactly 0, so the two noise
	// evaluations are skipped (open sea beyond 9 m from the shore is the common case).
	float fn = 0.0;
	if ((sd > -0.3 && sd < max(front + 1.3, 9.0)) || whgt > 0.5) {
		fn = vnoise(wpos.xz * 0.8 + TIME * 0.15) * 0.6 + vnoise(wpos.xz * 2.7 - TIME * 0.2) * 0.4;
	}
	float edge = smoothstep(front + 1.3, front, sd) * smoothstep(-0.3, 0.5, sd);
	float lines = smoothstep(9.0, 2.5, sd) * smoothstep(0.3, 1.6, sd) * (0.5 + 0.5 * sin(sd * 1.15 - TIME * 1.4));
	float foam = clamp(edge * (0.50 + fn) + lines * 0.6 * smoothstep(0.38, 0.8, fn), 0.0, 1.0);
	float caps = smoothstep(0.50, 0.95, whgt) * smoothstep(5.0, 14.0, depth) * smoothstep(0.35, 0.75, fn) * 0.55;
	foam = max(foam, caps);
	if (body == 1) {
		foam *= 0.35;
	}

	float fres = pow(1.0 - clamp(dot(nrm, normalize(CAMERA_POSITION_WORLD - wpos)), 0.0, 1.0), 4.0);
	col = mix(col, sky_col, fres * 0.55);
	alpha = max(alpha, fres * 0.9);
	ALBEDO = mix(col, vec3(0.96), foam);
	ALPHA = clamp(max(alpha, foam), 0.0, 1.0);
	ROUGHNESS = mix(0.05, 0.55, foam);
	SPECULAR = 0.7;
	NORMAL = normalize((VIEW_MATRIX * vec4(nrm, 0.0)).xyz);
}
