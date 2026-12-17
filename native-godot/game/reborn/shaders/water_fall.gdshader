shader_type spatial;
render_mode blend_mix, depth_draw_never, cull_disabled, diffuse_lambert, specular_schlick_ggx;
// A falling sheet of water, hung on the real cliff face. UV.x across the sheet (0..1), UV.y metres fallen from the lip.
// Streaks run DOWN the sheet at falling speed; the sheet is clear and glassy at the lip and turns white as it
// aerates on the way down. Edges break into strands. No simulation: scrolling noise on a draped mesh.

uniform vec3 clear_col : source_color = vec3(0.45, 0.72, 0.80);
uniform float sheet_width = 19.0;
uniform float fall_speed = 9.0;
uniform float fall_height = 30.0;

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

void fragment() {
	float u = UV.x;
	float v = UV.y;
	float t = clamp(v / max(fall_height, 1.0), 0.0, 1.0);
	float W = sheet_width;
	// accelerating fall: streaks stretch as the water speeds up
	float vv = v * 0.16 - TIME * fall_speed * 0.16;
	float n1 = vnoise(vec2(u * W * 0.85, vv));
	float n2 = vnoise(vec2(u * W * 2.4 + 17.0, v * 0.33 - TIME * fall_speed * 0.31));
	float n3 = vnoise(vec2(u * W * 5.7 + 3.0, v * 0.7 - TIME * fall_speed * 0.6));
	float strands = n1 * 0.5 + n2 * 0.33 + n3 * 0.17;
	float edge = smoothstep(0.0, 0.10, u) * smoothstep(1.0, 0.90, u);
	edge *= 0.65 + 0.35 * smoothstep(0.25, 0.65, vnoise(vec2(u * W * 1.3, v * 0.12)));
	float lip = smoothstep(0.0, 1.6, v);
	float aer = clamp(t * 1.3 + (strands - 0.35) * 0.9, 0.0, 1.0);          // white water builds with the drop
	vec3 col = mix(clear_col, vec3(0.97, 0.99, 1.0), aer);
	float a = edge * mix(0.50, 0.95, aer) * (0.55 + 0.45 * smoothstep(0.30, 0.65, strands));
	a *= mix(0.55, 1.0, lip);
	ALBEDO = col;
	EMISSION = col * 0.30;
	ALPHA = clamp(a, 0.0, 1.0);
	ROUGHNESS = 0.35;
	SPECULAR = 0.4;
}
