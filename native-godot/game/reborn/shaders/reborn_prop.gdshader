shader_type spatial;
render_mode cull_back, diffuse_burley, specular_schlick_ggx;
// Mata Nui Reborn natural props (authored geology, giant trees, scanned rocks). The surface is the same scanned layers the
// terrain uses, projected triplanar in world space, tinted by the mesh's vertex colour. Vertex alpha marks foliage (1) vs
// rock or bark (0). Foliage keeps its own leaf tone from the scan with a wind-stirred shimmer. One material per kind.

uniform sampler2DArray tex_albedo : source_color, filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2DArray tex_normal : hint_normal, filter_linear_mipmap_anisotropic, repeat_enable;
uniform float rock_layer = 1.0;
uniform float leaf_layer = 5.0;
uniform float tile_m = 4.5;
uniform vec3 tint : source_color = vec3(1.0);
uniform vec3 leaf_tint : source_color = vec3(0.16, 0.34, 0.09);
uniform float crown_y = -1.0;           // object-space height above which a tree mesh is foliage; < 0 means no foliage
uniform float tint_mix = 0.55;          // 0 keeps the scan's own colour, 1 paints with the vertex colour
uniform float normal_strength = 0.9;
uniform float sway = 0.0;               // metres of crown sway at 30 m, for trees

#include "res://reborn/shaders/po_strata.gdshaderinc"

uniform float po_strata = 0.0;        // 1: colour from the Po bed column by world height (buttes, scree), with contact darkening

varying vec3 wpos;
varying float oy;
varying vec3 wnor;
varying vec4 vcol;
varying float leafy;
varying float cn_cov;
varying float cn_h;

#include "res://reborn/shaders/canopy.gdshaderinc"

void vertex() {
	vec3 w = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	if (sway > 0.0 && crown_y > 0.0 && VERTEX.y > crown_y) {
		float k = clamp(VERTEX.y / 30.0, 0.0, 1.5);
		VERTEX.x += sin(TIME * 0.9 + w.x * 0.07 + w.z * 0.05) * sway * k;
		VERTEX.z += cos(TIME * 0.7 + w.z * 0.06) * sway * 0.6 * k;
	}
	wpos = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	wnor = normalize((MODEL_MATRIX * vec4(NORMAL, 0.0)).xyz);
	vcol = COLOR;
	oy = VERTEX.y;
	leafy = (crown_y > 0.0 && VERTEX.y > crown_y) ? 1.0 : 0.0;
	cn_h = wpos.y - MODEL_MATRIX[3].y;
	cn_cov = canopy_cover(MODEL_MATRIX[3].xz);
}

void fragment() {
	vec3 n = normalize(wnor);
	vec3 w = pow(abs(n), vec3(4.0));
	w /= (w.x + w.y + w.z);
	float layer = mix(rock_layer, leaf_layer, leafy);
	vec2 uvx = wpos.zy / tile_m;
	vec2 uvy = wpos.xz / tile_m;
	vec2 uvz = wpos.xy / tile_m;
	vec3 a = texture(tex_albedo, vec3(uvx, layer)).rgb * w.x + texture(tex_albedo, vec3(uvy, layer)).rgb * w.y + texture(tex_albedo, vec3(uvz, layer)).rgb * w.z;
	vec3 tx = texture(tex_normal, vec3(uvx, layer)).rgb * 2.0 - 1.0;
	vec3 ty = texture(tex_normal, vec3(uvy, layer)).rgb * 2.0 - 1.0;
	vec3 tz = texture(tex_normal, vec3(uvz, layer)).rgb * 2.0 - 1.0;
	vec3 pn = vec3(0.0, tx.y, tx.x) * w.x + vec3(ty.x, 0.0, ty.y) * w.y + vec3(tz.x, tz.y, 0.0) * w.z;
	vec3 wn = normalize(n + pn * normal_strength);
	NORMAL = normalize((VIEW_MATRIX * vec4(wn, 0.0)).xyz);
	float lum = dot(a, vec3(0.3333));
	vec3 t_use = mix(tint, leaf_tint, leafy);
	vec3 col = mix(a, vec3(lum) , 0.0);
	col = mix(a * t_use, t_use * (0.45 + 1.3 * lum), tint_mix) * vcol.rgb;
	if (po_strata > 0.5) {
		// the butte is cut from the wall: same bed at the same height, the scan only adds grain; baked vertex shade kept as relief AO
		float vl = dot(vcol.rgb, vec3(0.3333));
		col = po_bed(po_rel_at(wpos)) * (0.62 + 0.76 * lum) * clamp(0.55 + 0.9 * vl, 0.6, 1.15);
		col *= mix(0.62, 1.0, smoothstep(-0.6, 2.5, oy));     // contact darkening at the base
	}
	float cl0 = canopy_light(wpos, cn_h, TIME, cn_cov);
	col *= cl0 * canopy_shade_tint(cl0);
	ALBEDO = col;
	ROUGHNESS = 0.88;
	SPECULAR = 0.2;
}
