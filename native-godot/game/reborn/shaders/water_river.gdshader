shader_type spatial;
render_mode blend_mix, depth_draw_never, cull_disabled, diffuse_lambert, specular_schlick_ggx;
// Mata Nui Reborn river ribbon. UV.x runs bank to bank (0..1), UV.y is metres along the flow, COLOR.r is the flow speed
// (0..1, from the carved slope) and COLOR.g fades the ribbon at a spring or where it joins another water body.
// Direction of flow is the ribbon's own: normal layers and foam streaks scroll along UV.y.

uniform sampler2D wnrm : hint_normal, filter_linear_mipmap, repeat_enable;
uniform vec3 shallow_col : source_color = vec3(0.25, 0.26, 0.15);   // tannin olive over a mud bed (art review 1, L7); turquoise is kept for the lagoons
uniform vec3 deep_col : source_color = vec3(0.07, 0.075, 0.04);    // tea-black pools
uniform vec3 sky_col : source_color = vec3(0.55, 0.70, 0.88);
uniform float flow_scale = 1.0;

varying float vspeed;
varying float vfade;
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

void vertex() {
	vspeed = COLOR.r;
	vfade = COLOR.g;
	wpos = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
}

void fragment() {
	float across = abs(UV.x * 2.0 - 1.0);
	float v = UV.y;
	float speed = mix(1.1, 6.0, vspeed) * flow_scale;
	// two normal layers sliding downstream at different rates
	vec2 p1 = vec2(UV.x * 2.0, v * 0.09 - TIME * speed * 0.09);
	vec2 p2 = vec2(UV.x * 4.7 + 0.37, v * 0.21 - TIME * speed * 0.17);
	vec3 n1 = texture(wnrm, p1).xyz * 2.0 - 1.0;
	vec3 n2 = texture(wnrm, p2).xyz * 2.0 - 1.0;
	vec3 nrm = normalize(vec3((n1.x + n2.x) * 0.45, 1.0, (n1.y + n2.y) * 0.45));

	float bank = smoothstep(0.50, 1.0, across);
	vec3 col = mix(shallow_col, deep_col, (1.0 - bank) * 0.85);
	// foam: along the banks, and in streaks where the water runs fast
	float st = vnoise(vec2(UV.x * 9.0, v * 0.24 - TIME * speed * 0.24)) * 0.65 + vnoise(vec2(UV.x * 21.0, v * 0.5 - TIME * speed * 0.45)) * 0.35;
	float rapids = smoothstep(0.35, 0.9, vspeed) * smoothstep(0.50, 0.78, st);
	float edgefoam = smoothstep(0.62, 0.95, across) * smoothstep(0.35, 0.70, st) * 0.85;
	float foam = clamp(max(rapids, edgefoam), 0.0, 1.0);

	float fres = pow(1.0 - clamp(dot(nrm, vec3(0.0, 1.0, 0.0)), 0.0, 1.0), 2.0);
	col = mix(col, sky_col * 0.8, 0.08 + fres * 0.45);   // dark water reads by its reflection
	ALBEDO = mix(col, vec3(0.95), foam);
	float a = mix(0.88, 0.30, bank) * (1.0 - smoothstep(0.88, 1.0, across)) * vfade;
	ALPHA = clamp(max(a, foam * vfade * (1.0 - smoothstep(0.9, 1.0, across))), 0.0, 1.0);
	ROUGHNESS = mix(0.07, 0.5, foam);
	SPECULAR = 0.6;
	NORMAL = normalize((VIEW_MATRIX * vec4(nrm, 0.0)).xyz);
}
