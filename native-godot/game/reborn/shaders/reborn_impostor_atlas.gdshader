shader_type spatial;
render_mode cull_disabled, shadows_disabled, specular_disabled, diffuse_burley;
// Image impostor for a real tree model (tools/reborn/props/bake_impostor.py): the model was rendered orthographically from
// `cols` azimuths on `rows` elevation rings around the centre of its bounding sphere; one cell holds its base colour (with soft
// occlusion) and alpha, the other atlas its camera-space normal. A camera-facing quad picks the four cells nearest the actual
// view (two azimuths x two rings, relative to the instance's own yaw) and blends them, and is lit with the baked normals, so a
// far tree keeps its real silhouette, colours and light response instead of a generic dome.
// Instance transform (set by Scatter): yaw rotation about +Y, uniform scale = model scale, origin = the tree's foot.

uniform sampler2D tex_albedo : source_color, filter_linear_mipmap, repeat_disable;
uniform sampler2D tex_normal : hint_normal, filter_linear_mipmap, repeat_disable;
uniform float cols = 8.0;
uniform float rows = 3.0;
uniform vec3 elev_deg = vec3(0.0, 35.0, 70.0);  // the rings' elevations, ascending (rows == 3)
uniform float sphere_d = 10.0;                   // bounding sphere diameter of the model (model units)
uniform float centre_y = 5.0;                    // sphere centre height above the foot (model units)
uniform float near_cut = 0.0;                    // closer than this (m) the impostor collapses (the mesh LODs draw there)
uniform float scissor = 0.42;
uniform float backlight = 0.35;
uniform vec2 roof_ramp = vec2(14.0, 32.0);   // as reborn_plant: where this kind's crown goes from roof-shaded to lit
uniform vec3 tint : source_color = vec3(1.0);

#include "res://reborn/shaders/crown_tone.gdshaderinc"
#include "res://reborn/shaders/canopy.gdshaderinc"
#include "res://reborn/shaders/foliage_lod.gdshaderinc"

varying vec2 quv;
varying vec4 cells;      // azimuth column a, azimuth column b, ring row a, ring row b
varying vec2 blend;      // azimuth weight of b, ring weight of b
varying vec3 w_right;
varying vec3 w_up;
varying vec3 w_tocam;
varying vec3 ctone;
varying float cn_cov;
varying vec3 w_foot;
varying float scl;
varying float fol_ao;

void vertex() {
	vec3 foot = MODEL_MATRIX[3].xyz;
	float s = length(MODEL_MATRIX[0].xyz);
	vec3 ax = MODEL_MATRIX[0].xyz / max(s, 1e-6);
	vec3 az = MODEL_MATRIX[2].xyz / max(s, 1e-6);
	vec3 c = foot + vec3(0.0, centre_y * s, 0.0);
	float keep = step(near_cut, distance(CAMERA_POSITION_WORLD, foot));
	vec2 lv = fol_lod_level(foot, INV_VIEW_MATRIX[3].xyz);
	fol_lod = lv;
	keep *= fol_lod_dead(lv) ? 0.0 : 1.0;   // fully faded by the LOD dither: collapse the quad
	vec4 cu = fol_custom(INSTANCE_CUSTOM);
	vec3 to_cam = normalize(CAMERA_POSITION_WORLD - c + vec3(0.0001, 0.0, 0.0));
	vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0), to_cam) + vec3(0.0, 0.0, 0.0001));
	vec3 up = cross(to_cam, right);
	float dsz = sphere_d * s * keep;
	mat4 m = mat4(vec4(right * dsz, 0.0), vec4(up * dsz, 0.0), vec4(to_cam, 0.0), vec4(c - up * 0.5 * dsz, 1.0));
	MODELVIEW_MATRIX = VIEW_MATRIX * m;
	MODELVIEW_NORMAL_MATRIX = mat3(MODELVIEW_MATRIX);
	// the view direction in the model's own frame (Godot: azimuth 0 = from +X, increasing towards -Z, as baked)
	vec3 v = vec3(dot(to_cam, ax), to_cam.y, dot(to_cam, az));
	float a = atan(-v.z, v.x) / 6.2831853 * cols;
	a = mod(a + cols, cols);
	float a0 = floor(a);
	cells.x = a0;
	cells.y = mod(a0 + 1.0, cols);
	blend.x = a - a0;
	float e = degrees(asin(clamp(v.y, -1.0, 1.0)));
	float r = 0.0;
	if (e <= elev_deg.x) { r = 0.0; }
	else if (e < elev_deg.y) { r = (e - elev_deg.x) / (elev_deg.y - elev_deg.x); }
	else if (e < elev_deg.z) { r = 1.0 + (e - elev_deg.y) / (elev_deg.z - elev_deg.y); }
	else { r = rows - 1.0; }
	r = min(r, rows - 1.0);
	// rows == 1 is the 4-view layout (cols x 1): one ring, so only the two azimuth cells are used and the ring blend is off
	float r0 = max(min(floor(r), rows - 2.0), 0.0);
	cells.z = r0;
	cells.w = min(r0 + 1.0, rows - 1.0);
	blend.y = rows < 1.5 ? 0.0 : clamp(r - r0, 0.0, 1.0);
	quv = vec2(VERTEX.x + 0.5, VERTEX.y);
	w_right = right;
	w_up = up;
	w_tocam = to_cam;
	ctone = mix(vec3(1.0), crown_tone(foot.xz), 0.5);
	cn_cov = use_custom > 0.5 ? 1.0 - cu.x : canopy_cover(foot.xz);
	fol_ao = use_custom > 0.5 ? mix(0.4, 1.0, cu.y) : 1.0;
	w_foot = foot;
	scl = s;
}

vec2 cell_uv(float col, float row, vec2 p) {
	// rows are stored bottom-up in the image (row 0 = lowest ring at the image bottom)
	return vec2((col + p.x) / cols, 1.0 - (row + p.y) / rows);
}

void fragment() {
	if (fol_lod_drop(fol_lod, FRAGCOORD.xy)) {
		discard;
	}
	vec2 p = clamp(quv, vec2(0.002), vec2(0.998));
	vec4 alb;
	vec3 nc;
	if (rows < 1.5) {
		// 4-view atlas: blend the two nearest azimuths, 2 + 2 fetches instead of 4 + 4
		vec2 ua = cell_uv(cells.x, 0.0, p);
		vec2 ub = cell_uv(cells.y, 0.0, p);
		alb = mix(texture(tex_albedo, ua), texture(tex_albedo, ub), blend.x);
		if (alb.a < scissor) {
			discard;
		}
		nc = mix(texture(tex_normal, ua).rgb, texture(tex_normal, ub).rgb, blend.x) * 2.0 - 1.0;
	} else {
		vec4 a00 = texture(tex_albedo, cell_uv(cells.x, cells.z, p));
		vec4 a10 = texture(tex_albedo, cell_uv(cells.y, cells.z, p));
		vec4 a01 = texture(tex_albedo, cell_uv(cells.x, cells.w, p));
		vec4 a11 = texture(tex_albedo, cell_uv(cells.y, cells.w, p));
		alb = mix(mix(a00, a10, blend.x), mix(a01, a11, blend.x), blend.y);
		if (alb.a < scissor) {
			discard;
		}
		vec3 n00 = texture(tex_normal, cell_uv(cells.x, cells.z, p)).rgb;
		vec3 n10 = texture(tex_normal, cell_uv(cells.y, cells.z, p)).rgb;
		vec3 n01 = texture(tex_normal, cell_uv(cells.x, cells.w, p)).rgb;
		vec3 n11 = texture(tex_normal, cell_uv(cells.y, cells.w, p)).rgb;
		nc = mix(mix(n00, n10, blend.x), mix(n01, n11, blend.x), blend.y) * 2.0 - 1.0;
	}
	vec3 wn = normalize(w_right * nc.x + w_up * nc.y + w_tocam * max(nc.z, 0.05));
	// height above the foot for the canopy light: the quad spans the bounding sphere around its centre
	vec3 wpos = (INV_VIEW_MATRIX * vec4(VERTEX, 1.0)).xyz;
	float cl0 = canopy_light_r(wpos, wpos.y - w_foot.y, TIME, cn_cov, roof_ramp);
	float cl = cl0 * fol_ao;
	vec3 col = alb.rgb * tint * ctone * COLOR.rgb * cl * canopy_shade_tint(cl0);
	ALBEDO = col;
	BACKLIGHT = col * backlight;
	ROUGHNESS = 0.9;
	NORMAL = normalize((VIEW_MATRIX * vec4(wn, 0.0)).xyz);
}
