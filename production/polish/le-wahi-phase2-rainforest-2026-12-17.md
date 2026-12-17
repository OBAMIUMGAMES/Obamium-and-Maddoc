# Le-Wahi Phase 2: rainforest realism and vegetation overhaul (2026-12-17)

Branch `godot/mata-nui-reborn`. Scope: Le-Wahi only; no village content (markers and the placement registry only); no other biome.
Status: **desktop-verified, device-unverified.** Every number below is a desktop software-GL (llvmpipe, no shadows) figure.
No Galaxy S24 / Tab S9 FE measurement exists, so **no frame-rate claim is made** and the 30 FPS target is **not** declared met.

## 1. What changed, by brief section

| Brief | Change | Where |
|---|---|---|
| 1 Giant trees / buttresses | Sketchfab trees kept. Ceiba reprocessed with a base-zone wood budget (`basezone`, `basebark` options) so the root flare keeps real geometry across LOD0-2 (17,146 / 8,507 / 3,296 tris) without a global poly increase. | `tools/reborn/props/process_tree.py`, `402cef9` |
| 2 Forest floor | 4x3 = 12-layer ground atlas (4096x3072): `le_litter`, `le_mud`, `le_moss`, `le_bank` added to the 8 existing layers; blended by moisture, shore distance and canopy cover. New kinds: `rf_grass_a` (only near water, gaps, edges), `rf_gfern_a/b` (ground ferns), `rf_patch_seed` (seedling patches), `rf_fungi_a`; warmer litter cards; mossy rocks. | `reborn_terrain.gdshader`, `scatter.gd`, `247e4b8` |
| 3 Layering | Height bands from seedlings to giants exist as kinds; clustering by moisture / clump noise / baked canopy sun / gap / water (`eco` keys). | `scatter.gd` |
| 4 Canopy | Roof ramp per kind (secondary-canopy crowns are lit from about half height: Kanae dark masses became leafy green); bronze flush desaturated and rarer (orange crown gone in le_medium); aerial look preserved. | `canopy.gdshaderinc`, `reborn_plant.gdshader`, `crown_tone.gdshaderinc`, `4bf8f99` |
| 5 Lighting | Shade floor 0.26 -> 0.34 and a leaf-filtered warm shade tint (floor, litter, bark, props, impostors): buttress bases and floor read olive-brown instead of blue-black. | `canopy.gdshaderinc` + shaders |
| 6 Mobile engineering | Reusable foliage system (cells, density-weighted scatter, canopy bake, dither LOD, 4-view impostors, wind v2, per-instance colour, conservative AABB, bulk upload), flag-gated; default flipped only for `aabb=conservative`. | `FOLIAGE-SYSTEM.md`, `ea05440` |
| 7 Compatibility | Terrain, rivers, routes, collision and POIs untouched. Decorative kinds add no collision. | n/a |

## 2. Before / after (identical cameras, FOV, 1280x720, same lighting)

Evidence: `production/qa/evidence/reborn/le26base/` (baseline code `9c850bb`) and `le26/` (this work), contact sheets
`le26/compare_sheet_1.png` and `compare_sheet_2.png`. Cameras are the `GROUND` table in `native-godot/tests/reborn/terrain_render.gd`.
`le_clear` was moved: the old camera sat on a 114 m hillside and looked down a bare slope; the new one is a treefall gap on flat floor
found with `--locate` (`GAP` lines). The baseline `le_clear` in this table was re-rendered at the new camera on the old code.

| View | Draws before -> after | Tris before -> after | Critical read |
|---|---|---|---|
| le_eye (ground interior) | 488 -> 397 | 721,894 -> 657,284 | Floor went from black to warm litter with seedlings; mid layers read. Floor still thin in the near 3 m. |
| le_buttress | 552 -> 409 | 732,866 -> 611,578 | Real flare with root volume and bark relief; reads as one sloping mass more than separate plank buttresses. |
| le_under (dense undergrowth) | 453 -> 382 | 719,921 -> 692,554 | Much better floor and a visible Ceiba; the near floor is still the sparsest area and the weakest result of this phase. |
| le_river (riverbank) | 570 -> 484 | 741,277 -> 656,445 | Strongest result: grass clumps and mossy rocks at the bank, litter, seedlings. |
| le_clear (clearing) | 513 -> 443 | 729,617 -> 606,090 | Open gap with lit litter floor; reads as a rainforest gap. |
| le_kanae (lookout) | 451 -> 396 | 617,958 -> 547,280 | Dark flat masses became leafy green. One faint plus-shaped card artefact remains at the upper right. |
| le_medium | 432 -> 376 | 639,420 -> 555,482 | Orange crown gone; tree-fern crowns at the camera still look soft/cotton-like (present before). |
| le_aerial | 291 -> 266 | 353,586 -> 334,946 | Preserved: dark gaps, river and lake openings kept. |

Draw/triangle counts are deterministic for a given camera order but depend on streaming state. They are **not** an FPS result: the
floor atlas adds up to about 4 albedo + 4 normal taps per fragment inside `detail_end`, and that fragment cost is invisible to
these counters. Reference points from the brief: le_eye 473 draws / 713k tris (this branch: 397 / 657k; a comparison point, not a budget).

## 3. Measured on desktop, and what is not measured

| Item | Result |
|---|---|
| Draws, triangles | table above (llvmpipe, no shadows) |
| Texture memory (estimate, not measured) | ground atlas albedo + normal at 4096x3072 with `import_etc2_astc=true`: about 34 MB with mips at ASTC 4x4 (was about 22 MB at 4096x2048): roughly +11 MB. New grass and fungi atlases 1024x1024 each. |
| Shadow cost | not measured (the harness renders without shadows) |
| Overdraw | `--overdraw` exists; not run for the final set |
| FPS / frame times on the S24 and Tab S9 FE | **not measured, no device** |
| Foliage flag matrix (desktop, llvmpipe) | see `production/polish/foliage-bench-2026-12-17.md` (perf analyst). Headline from its raw runs: uniform `cell_m` 32/64/128 is worse than the default per-tier grid (draws 2620 / 1241 / 537 against 474), so `cell_m` stays 0; `aabb=conservative` cut draws to 349. |

## 4. Architecture decisions

- Everything stays inside the existing scatter: one MultiMeshInstance3D per (sector, kind, LOD tier, cell). No Terrain3D, no third-party foliage code.
  The duffrecords repos and Terrain3D were read as idea-only references (`reference/FOLIAGE-REFERENCES.md`).
- Floor detail is mostly material (atlas layers), with 3D litter cards, ferns, seedlings and grass only where the eco rules allow it.
- Canopy light is a build-time-baked ramp plus fleck pattern, not runtime shadows. The harness has no shadows; shadow cost is unmeasured.
- Experimental techniques stay behind `--foliage=` flags (`imp_views=4`, `lod_fade=dither`, `custom_data`, `wind=v2`, `tint=ground`).
  Proven default: `aabb=conservative` (`aabb=legacy` selectable for A/B).
- Four-view impostors (`imp_views=4`): looked right for banyan and kobalt, wrong for gelmi, and only usable at the far tier for ceiba; they stay opt-in.

## 5. Remaining limitations (honest list)

1. No device numbers. The APK is a **test build for the S24 and Tab S9 FE**; the owner should check frame time at the eye-level cameras first.
2. Near floor in `le_under` is still sparse; density, clustering and a ground-decal-style litter layer would help (Decals are not usable in Compatibility).
3. Ceiba trunk shaft is a coarse prism in the source model at every LOD; the 8x3 impostor was baked from an earlier mesh. Not re-baked.
4. One faint plus-shaped card is visible at the Kanae lookout (upper right).
5. Close tree-fern crowns look soft in `le_medium`.
6. Poly Haven `mud_forest` is CC0 per the library, but `polyhaven.com` is not an approved network host, so the licence text was not read on a Poly Haven page.
   Owner check requested at polyhaven.com/license (see `ASSET-REGISTRY.md`). The other three new layers are ambientCG CC0, quoted in `FLOOR2-ASSETS.md`.
7. Fungi were not specifically inspected in the final eight views (they do not appear in them).
8. The terrain fragment cost (up to about 8 texture taps) is flag-free; `le_floor=0` restores the old floor for A/B on device.

## 6. Process disclosures

- A fast-forward merge was applied to the local `/home/user/mnr` (to the already-pushed `9c850bb`) to bring child-session work in; it was a fast-forward of this branch's own pushed work.
- The perf analyst's live matrix was contaminated once by tracked edits in `/home/user/mnr`; that run was reverted and the affected runs
  (`cur_default_r1/r2`, `cell32`) were discarded and re-run. All later development happened in a separate worktree.
- During the aabb A/B a script edit was made while a render was queued; it was reverted before the second render started, so the A/B ran both sides on the same code.
- Sketchfab models: CC BY (credited in `ASSET-REGISTRY.md`); the Sketchfab token was never read or printed.
