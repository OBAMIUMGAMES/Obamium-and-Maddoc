// Per-tree crown colour (art review 1, L2): one hash of the tree's world position, shared by the leaf-card shader and the
// impostor shader, so a tree keeps its colour when it swaps to its impostor. Most crowns jitter in hue and value; a few
// carry new-leaf flush (lime), bronze flush or pale flowering, as a real tropical canopy does from above.
float crown_hash(vec2 xz) {
	return fract(sin(dot(xz, vec2(12.9898, 78.233))) * 43758.5453);
}

vec3 crown_tone(vec2 xz) {
	float a = crown_hash(xz);
	float b = crown_hash(xz.yx + 17.3);
	if (a < 0.07) return vec3(1.22, 1.24, 0.62);         // lime flush
	if (a < 0.09) return vec3(1.12, 0.96, 0.70);         // bronze flush: olive-bronze, not orange (owner review: desaturate the orange crowns)
	if (a < 0.105) return vec3(1.30, 1.24, 1.02);        // pale flowering crown
	vec3 hue = mix(vec3(0.82, 0.98, 1.06), vec3(1.10, 1.06, 0.78), b);   // blue-green .. yellow-green
	return hue * (0.82 + 0.36 * crown_hash(xz + 5.1));  // +-18 % value
}
