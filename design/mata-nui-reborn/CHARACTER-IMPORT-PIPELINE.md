# MATA NUI REBORN — Character import and retarget pipeline

**Status: documented, nothing replaced.** The owner will supply higher-quality Toaku, Super Tahu and Dreadnought models.
The current models stay in place until those files arrive. This note records how the present characters are wired so a new
model can be dropped in without touching gameplay.

## Where each concern lives today (verified in `native-godot/game/`)

| Concern | Location | Notes |
|---|---|---|
| Mesh + skeleton + baked clips | `generated/<kind>.scn` (`toaku`, `tahu`, `dreadnought`, Bohrok), built by `tools/actors.gd` from `build/interchange/*.glb` | One scene per character: `Skeleton3D`, skinned `MeshInstance3D`s, one `AnimationPlayer` with every clip. |
| Loading | `actor.gd` `model = load("res://generated/"+kind+".scn")`, finds the `AnimationPlayer` and the first `Skeleton3D` by type | No bone names are hard-coded in the loader. |
| Gameplay numbers | `generated/tuning.json` keys `toaku`, `tahu`, `dreadnought`: `height` (3.6 / 3.0 / 5.2 m), `radius`, `sourceHeight`, `clips`, `rootMotion*`, `groundAnchor`, `poses`, `loops`, `punch/kick/grab/...` timings | Data-driven. A new model only needs `sourceHeight` and a clip map; `height` keeps the in-world size. |
| Collision | Capsule built from `height` / `radius` in `actor.gd` | Independent of the mesh, so a new mesh never changes collision. |
| Materials | `tuning.json` `material` (colour, metalness, roughness) applied per surface override | Replaceable per character. |
| Weapon sockets | Dreadnought `sword` block in `tuning.json` (hand frames, grips) | Re-fit when the skeleton changes. |

## Replacement procedure (when the owner supplies a model)

1. **Inspect** the new GLB: skeleton bone names and hierarchy, rest pose (T/A pose), unit scale, forward axis, triangle and material count, texture sizes. Record it in `ASSET-REGISTRY.md` (licence, topology, dimensions, texture memory, mobile suitability).
2. **Keep the clip library.** The animation library is authored against the current skeletons (Mixamo-style names). Retarget it onto the new skeleton in Blender with a per-character bone map (the Three.js pipeline's `tools/traversal/*` bone maps are the reference); bake the retargeted clips to the same clip names listed in `tuning.json` so no gameplay code changes.
3. **Normalise**: scale to the character's `height` (Toaku 3.6 m, Dreadnought 5.2 m, Tahu 3.0 m), origin at the feet, +Z forward in Godot, Y up. Verify with a ruler render against the old model.
4. **Re-fit the data**: `sourceHeight`, `groundAnchor`, `rootMotion` flags, weapon grips, hit-volume bones (any bone referenced by name in `fighter.gd` / `tuning.json` must exist in the new skeleton or be mapped).
5. **Build** with `tools/actors.gd` into `generated/<kind>.scn`; keep the old scene as `<kind>_legacy.scn` until the new one passes review.
6. **Verify**: run the animation sheet (every clip, both models side by side), collision capsule overlay, weapon attachment, then a device test.

## Hard rules
- Do not replace Toaku, Super Tahu or Dreadnought until the owner provides the upgraded assets.
- Gameplay (hit timing, cooldowns, collision) never reads the mesh; keep it that way.
- Never ship the original high-poly source in the APK; bake LODs (characters currently have none: a future task).
- Parity gaps found on the S24 (sprint, vault and traversal clips, jump animation) are gameplay work and are tracked in `FEATURE-PARITY-MATRIX.md`, not here.
