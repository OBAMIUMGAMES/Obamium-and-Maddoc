shader_type spatial;
render_mode cull_back, diffuse_lambert, specular_disabled;
// DIAGNOSTIC ONLY (never the production terrain look). Same vertex stage as reborn_terrain.gdshader (height texture fetch, skirt,
// far-layer drop) and the same far-layer discard, but the fragment is one baked-normal fetch and a constant colour. Swapping this in
// for the real terrain material removes the procedural noise and the scanned-texture taps and leaves everything else equal
// (geometry, vertex work, lighting by the sun and the omni lights, shadow receive, overdraw), so the frame-time difference is the cost
// of the terrain fragment shader itself.

uniform sampler2D hmap : filter_nearest, repeat_disable;
uniform sampler2D nmap : filter_linear, repeat_disable;
uniform sampler2D loaded_mask : filter_nearest, repeat_disable;
uniform vec2 tex_size = vec2(129.0, 129.0);
uniform vec2 island_origin = vec2(-1536.0, -2352.0);
uniform vec2 sector_grid = vec2(12.0, 19.0);
uniform float sector_m = 256.0;
uniform float skirt_m = 6.0;
uniform bool is_far = false;
uniform float far_drop = 0.0;

varying vec3 wpos;
varying vec2 tuv;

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
	NORMAL = normalize((VIEW_MATRIX * vec4(normalize(vec3(nrg.x, ny, nrg.y)), 0.0)).xyz);
	ALBEDO = vec3(0.30, 0.28, 0.25);
	ROUGHNESS = 1.0;
}
