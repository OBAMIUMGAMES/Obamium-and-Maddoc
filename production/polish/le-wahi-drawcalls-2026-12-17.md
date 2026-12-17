# Le-Wahi draw calls: why 695 became 910, and the fix (2026-12-17)

Scope: the owner's question on the Le-Wahi 9 review (commit 51684f9): "Investigate the increase from 695 to 910 draw calls
despite the reduction in triangle count. Evaluate shared foliage atlases, material consolidation, spatial batching and alpha
overdraw." Measured in the render harness (Godot 4.7.2, gl_compatibility, 1280x720, no shadows, desktop GPU under Xvfb).
**No device was used: draw-call counts are renderer facts, but nothing here is an FPS claim.**

## 1. Method

`native-godot/tests/reborn/terrain_render.gd` gained two diagnostics:

- `--census`: every geometry instance the camera frustum and its visibility range keep, grouped by mesh and LOD tier, with
  draws (one per surface), node count and instance count; plus the viewport's own visible/shadow draw split.
- `--overdraw`: the viewport's overdraw debug view.

Builds compared at the same camera (`le_eye`): ba798dc (Le-Wahi 8) vs 51684f9 (Le-Wahi 9), each in its own worktree.

## 2. Measurements

| view | ba798dc (le8) | 51684f9 (le9) | this change |
|---|---|---|---|
| le_eye  draws / tris | 665 / 1.06 M | 910 / 862 k | **560 / 660 k** |
| le_eye2 draws / tris | – | 911 / 845 k | **576 / 653 k** |
| le_medium draws / tris | 548 / 804 k | 712 / 662 k | **481 / 560 k** |
| le_aerial draws / tris | – | 393 / 337 k | 393 / 337 k |
| le_kanae draws / tris | – | 785 / 877 k | **566 / 582 k** |

(The 695 in the review was a different frame of the le8 set; at le_eye, le8 measures 665.)

Scatter draws at le_eye, by group (census; the remaining ~214 draws are terrain sectors and water, unchanged):

| group | le9 | this change |
|---|---|---|
| canopy trees (kapok, dipterocarp, fig, mid-storey, saplings) | 228 | 111 |
| tree ferns | 100 | 50 |
| herbs (ginger, wild banana) | 70 | 39 |
| ground ferns | 58 | 26 |
| fallen logs | 44 | 22 |
| litter | 7 | 11* |
| **scatter total** | **611** | **346** |

*litter and moss rocks move a few draws between frames (streaming order); they are single-surface already.

## 3. Root cause

Draws per kind ≈ (MultiMesh cells inside the tier's distance band and the frustum) × (surfaces per mesh), summed over LOD tiers.

1. **Nine new understory kinds × three LOD tiers.** Le-Wahi 9 added tree ferns (2), ground ferns (2), herbs (2), logs (2) and
   litter (2), replacing scanned props (dead trunk, anthurium, fern_02, shrub_03, rock_09, moss rocks, root cluster) that
   drew ~100. The new kinds drew ~280: +245 at le_eye with the camera inside the forest.
2. **Two surfaces per mesh.** Every generated plant has a bark surface and a leaf surface, so every MultiMesh cell costs two
   draw calls. In the census almost every group had draws = 2 × nodes.
3. **Few instances per draw.** Cells are 32 m for tiers that end under ~55 m (the grid follows the tier's reach so a cell
   never draws a detail level its far instances do not deserve). Sparse kinds then draw 1–3 instances per call:
   rf_log_b LOD1 17 logs in 11 cells, rf_kapok_a LOD1 6 trees in 6 cells.
4. Triangles fell because the scanned props (dense photogrammetry) left and the new kinds are light; triangles and draw calls
   are independent costs.

## 4. Options evaluated

| option | result | decision |
|---|---|---|
| **Material consolidation: bark + leaf in one surface** (`reborn_plant.gdshader`, `RebornScatter._merge_plant`) | −265 scatter draws at le_eye (−43 % of the scatter, −38 % of the frame); same instances, same LOD tiers, same density | **adopted** |
| Spatial batching: larger cells for sparse kinds, LOD chosen per instance in the vertex shader | tried and measured: **1069 draws (worse)** and 2.4 M submitted triangles. A large cell must stay visible over its tier's band padded by its own size, so more cells overlap each band; out-of-tier instances still pay vertex work | rejected, code removed |
| Shared foliage atlas across kinds | does not reduce draws by itself: a MultiMesh draws one mesh, so kinds stay separate calls. It pays off only together with merging kinds into composed cluster meshes (e.g. fern/herb floor patches as one kind) | next step with the floor rework (natural clusters), not done here |
| Fewer understory kinds (cluster meshes) | estimated −30 to −50 draws at le_eye (ferns + herb a into two patch kinds) | planned with the forest-floor rework |
| Alpha overdraw | `--overdraw` saturates over every canopy and understory region: alpha-tested cards stack many layers, and the compatibility renderer has no depth prepass, so each layer is shaded. Unchanged by this fix (same fragments). Mitigations: trim card outlines to the leaf alpha (cut-out polygons instead of quads, typically 30–50 % less transparent area), larger and fewer cards at far LODs (already done), and atlas impostors for distant crowns | card trimming belongs in the tree pipeline (process_tree.py) for the replacement models |

## 5. The adopted change

- `reborn_plant.gdshader`: the bark shader and the leaf shader in one program, chosen per vertex by the vertex colour's blue
  channel (0 bark, 1 leaf). Each half is the source shader's code. Bark keeps back-face culling by discarding back faces;
  leaves stay two-sided.
- `RebornScatter._merge_plant`: at kind load, a tree kind's two-surface meshes are merged into one surface (SurfaceTool, then
  `ImporterMesh.generate_lods` so the merged mesh keeps Godot's automatic mesh LODs, which the imported GLBs carry).
  Single-surface far LODs are left alone. `merge_plants` (default on) and the harness flag `--no-merge` give the A/B.
- One deliberate visual difference: the leaf half sets `SPECULAR = 0`. The old leaf shader disabled direct specular only,
  so leaves still picked up a blue sky reflection: the "navy" river-bank trees noted in review le10a. Bark is unchanged.
  Side-by-side: `production/qa/evidence/reborn/le11n/` (two surfaces) vs `le11m/` (merged).

## 6. Not assessed

- Real-device cost per draw call on the Mali-G68 / Galaxy S24: no device in this environment.
- Fragment cost of the merged shader's branch (bark vs leaf in one program). Expected small (the branch is coherent per
  triangle), unmeasured.
- Shadow-pass draws: the harness renders without shadows; the game's settings decide whether the sun casts them.
