shader_type spatial;
render_mode blend_mix, depth_draw_never, cull_disabled, unshaded;
// Plunge-pool foam under a waterfall: a boiling disc with rings spreading outward. UV is the quad's 0..1 square.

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
	vec2 c = UV * 2.0 - 1.0;
	float r = length(c);
	float n = vnoise(c * 7.0 + vec2(TIME * 0.4, -TIME * 0.3)) * 0.6 + vnoise(c * 15.0 - vec2(TIME * 0.7, TIME * 0.5)) * 0.4;
	float rings = 0.5 + 0.5 * sin(r * 14.0 - TIME * 3.0);
	float body = smoothstep(1.0, 0.25, r);
	float f = body * (0.35 + 0.65 * smoothstep(0.30, 0.75, n)) * (0.6 + 0.4 * rings);
	f += smoothstep(0.55, 0.0, r) * 0.35;
	ALBEDO = vec3(0.95, 0.98, 1.0);
	ALPHA = clamp(f, 0.0, 0.9) * smoothstep(1.0, 0.8, r);
}
