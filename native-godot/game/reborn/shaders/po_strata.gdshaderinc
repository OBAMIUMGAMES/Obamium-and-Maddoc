// Po-Wahi stratigraphy: ONE column for the whole region (tools/reborn/props/po_strata.py), indexed by height above the basin
// floor plus the bed dip toward SSE, so the terrain walls, the composed buttes and the scree all draw the same bed at the same
// world height. Included by reborn_terrain.gdshader and reborn_prop.gdshader (props opt in with the `po_strata` uniform).
const float PO_LO[19] = float[](-60.0, -22.0, -12.0, 0.0, 14.0, 32.0, 42.0, 54.0, 62.0, 80.0, 92.0, 112.0, 122.0, 146.0, 158.0, 184.0, 196.0, 230.0, 242.0);
// Saturation budget (art review 1, P1): the oxide red stays in thin beds and is held near S 0.5; the thick beds are buff and tan.
const vec3 PO_COL[19] = vec3[](vec3(0.60, 0.53, 0.43), vec3(0.40, 0.27, 0.21), vec3(0.80, 0.66, 0.48), vec3(0.56, 0.30, 0.23), vec3(0.70, 0.44, 0.29),
	vec3(0.60, 0.51, 0.43), vec3(0.80, 0.56, 0.34), vec3(0.55, 0.34, 0.27), vec3(0.84, 0.72, 0.54), vec3(0.52, 0.31, 0.25),
	vec3(0.78, 0.63, 0.46), vec3(0.60, 0.51, 0.43), vec3(0.83, 0.70, 0.52),
	vec3(0.55, 0.34, 0.27), vec3(0.80, 0.65, 0.48), vec3(0.60, 0.51, 0.43), vec3(0.80, 0.57, 0.35), vec3(0.52, 0.31, 0.25), vec3(0.83, 0.70, 0.52));

float po_hash(vec2 p) {
	return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

float po_vn(vec2 p) {
	vec2 i = floor(p);
	vec2 f = fract(p);
	f = f * f * (3.0 - 2.0 * f);
	return mix(mix(po_hash(i), po_hash(i + vec2(1.0, 0.0)), f.x), mix(po_hash(i + vec2(0.0, 1.0)), po_hash(i + vec2(1.0, 1.0)), f.x), f.y);
}

/// Height of world point [param w] in the column (metres above the basin floor, corrected for dip, contacts wobbled).
float po_rel_at(vec3 w) {
	float dip = -dot(w.xz - vec2(-140.0, -1316.0), vec2(0.45, 0.89)) * 0.0437;
	return w.y - 30.9 - dip + (po_vn(w.xz * 0.03) - 0.5) * 9.0 + (po_vn(w.xz * 0.13) - 0.5) * 3.0;
}

/// Bed colour at column height [param rel], toned for the scene lighting.
vec3 po_bed(float rel) {
	vec3 c = PO_COL[0];
	for (int i = 1; i < 19; i++) {
		c = mix(c, PO_COL[i], smoothstep(PO_LO[i] - 0.7, PO_LO[i] + 0.7, rel));
	}
	return mix(vec3(0.60, 0.40, 0.27), c * vec3(1.0, 0.94, 0.88), 0.72) * 0.78 * (1.0 - 0.16 * smoothstep(60.0, 200.0, rel));
}
