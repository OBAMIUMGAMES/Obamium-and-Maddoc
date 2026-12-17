// Mata Nui Reborn foliage - shared per-instance data helper (original code, no third-party material).
// Per-instance contract (design/mata-nui-reborn/foliage/FOLIAGE-SYSTEM.md): INSTANCE_CUSTOM = (baked canopy sun, baked AO, wind phase,
// stiffness jitter). Buffers written without custom data leave INSTANCE_CUSTOM at zero, so `use_custom` (material uniform, 0 or 1,
// no recompile) swaps in the neutral block (1, 1, 0, 0.5) and the shaders behave exactly as they did before custom data existed.
#ifndef FOLIAGE_COMMON_INC
#define FOLIAGE_COMMON_INC

uniform float use_custom : hint_range(0.0, 1.0) = 0.0;

// ic = INSTANCE_CUSTOM (vertex stage only: built-ins cannot be read inside helpers, so the caller passes it in)
vec4 fol_custom(vec4 ic) {
	return use_custom > 0.5 ? ic : vec4(1.0, 1.0, 0.0, 0.5);
}

#endif
