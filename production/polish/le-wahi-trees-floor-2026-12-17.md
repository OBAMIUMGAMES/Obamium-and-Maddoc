# Le-Wahi pass 3: modelled trees, atlas impostors, forest floor (2026-12-17, follow-up to le-wahi-drawcalls-2026-12-17.md)

Scope: owner review 3. Replace the procedural giants with professionally modelled tropical trees, rebuild the distant impostors
from them, improve the forest floor (clusters, exposed roots, moss, litter, organic terrain variation), and tune the canopy light
mask (lit river margins, no hard edge). Keep the approved understory, logs, litter, eco rules and streaming. No villages.
Measured in the render harness (Godot 4.7.2, gl_compatibility, 1280x720, no shadows, desktop GPU under Xvfb).
**No device was used: draw and triangle counts are renderer facts; nothing here is an FPS claim.**

Evidence: `production/qa/evidence/reborn/le12/` (this build), against `le11m/` (previous approved build).

## 1. Trees

Sources: Sketchfab, CC BY 4.0, fetched by `tools/reborn/assets/fetch_sketchfab.py` (uid, URLs, author, licence, SHA-256 in
`tools/reborn/assets/sketchfab.json`; raw files git-ignored). Credits: `design/mata-nui-reborn/ASSET-REGISTRY.md` and the shipped
`native-godot/game/licenses/Sources.txt`. Each candidate was rendered with `tools/reborn/assets/tree_sheet.py` (eye level and
three-quarter, own materials, 1.8 m scale figure) and judged against `design/mata-nui-reborn/reference/photos/le/`.

| Candidate | Verdict |
|---|---|
| Ceiba Pentandra (Valery.Li) | **Accepted** → `rf_ceiba`, replaces `rf_kapok_a/b`. Flared buttressed bole, umbrella crown, lianas. |
| Chinese Banyan (Valery.Li) | **Accepted** → `rf_banyan`, replaces `rf_fig_a/b`. Aerial-root curtains. |
| Jungle Tree (gelmi.com.br) | **Accepted** → `rf_gelmi`, replaces `rf_dipter_a/b` (40-56 m) and `rf_canopy_a/b` (15-25 m). |
| Jungle Tree (kobaltsecond) | **Accepted, mid-storey only** → `rf_kobalt`, replaces `rf_canopy_c`. It is a bald cypress; its Spanish-moss and vine materials are dropped (they read as glowing panels). |
| Moreton Bay Fig 5 and 6 | Rejected: photogrammetry scenes ~900 units across with ground, one baked material; foliage not separable. |
| Jungle tree scan | Rejected for giants: a 3.6 m stump scan. |
| Ponga, Tropical Plants Pack | Not used: the approved understory is kept. |

Processing, `tools/reborn/props/process_tree.py` (rewritten):
- Leaf islands become cards: a least-squares UV→3D map flattens each island onto its own texture rectangle; LOD0 cards are trimmed to
  an 8-direction octagon around the texture's opaque texels (alpha overdraw). Further LODs use quads (cheaper than 6 triangles).
- Per LOD a spatially even card subset (one per voxel, groups kept together) grows to keep crown coverage (capped per LOD).
- Single-leaf models (Ceiba: 60k modelled leaves) use `cluster=`: leaves are grouped into voxels, the 8 densest are rasterised
  into cluster sprites from the model's own leaves, each voxel becomes three crossed cards. gelmi keeps its own leaf polygons at
  LOD0 (`raw=1`, its bent sprays shear when flattened) and clusters from LOD1, with both in one atlas.
- Wood: loose twig islands dropped (after welding split triangles), then collapse-decimated to the LOD budget.
- Output: one surface, vertex colour r tone, b leaf flag, a wind (the merged-plant convention, `reborn_plant.gdshader`), the model's
  bark texture (+ normal map) and one leaf atlas; `<kind>.json` carries the crown for the leaf shader.
- Never a high-poly scan: Ceiba source 1.62 M faces → LOD0 18.0k / LOD1 6.8k / LOD2 2.1k triangles.

| Kind | LOD0 / LOD1 / LOD2 triangles | Old kinds (LOD0 / LOD1 / LOD2) |
|---|---|---|
| rf_ceiba | 18.0k / 6.8k / 2.1k | rf_kapok 11.0-13.5k / 2.5-3.2k / 0.9-1.1k |
| rf_banyan | 17.6k / 5.2k / 2.0k | rf_fig 15.1-16.0k / 4.5k / 1.3k |
| rf_gelmi | 16.9k / 3.8k / 1.6k | rf_dipter 14.6-17.0k / 3.4-3.8k / 1.1-1.2k; rf_canopy_a/b 9.7-10.1k / 2.3-2.4k / 0.8k |
| rf_kobalt | 11.9k / 3.9k / 1.6k | rf_canopy_c 7.7k / 1.7k / 0.6k |

Impostors: `bake_impostor.py` from each processed LOD0 (8 azimuths × 3 rings, 256 px cells, albedo + normal), drawn by
`reborn_impostor_atlas.gdshader` as the last tier (`"imp": {"atlas": ...}` in scatter.gd; the instance keeps its yaw and scale).
The procedural dome impostors are no longer used by Le-Wahi.

Kinds: five model kinds replace nine procedural ones, densities summed, eco rules unchanged. The retired GLBs
(rf_kapok/dipter/fig/canopy, rf_fern_a/b, rf_herb_a) are removed from the game; `gen_rainforest.py` can still build them.

## 2. Forest floor and light

- **Colonies**: `rf_patch_a` (fern-led, 4-10 plants) and `rf_patch_b` (ginger clump with ferns), composed meshes from
  `gen_rainforest.py PATCHES`, replace the three single-plant kinds. About the same number of plants (counted in view at le_eye:
  ~517 before, ~510 after), in clusters; two draws per cell instead of three.
- **Exposed roots**: `rf_roots_a`, a root mat at the foot of every Ceiba and tall gelmi (new `follow` rule in scatter.gd: placed
  where those kinds' trees stand, sized from the tree's height, deterministic); `rf_roots_b`, rotted stumps with root plates,
  commonest in treefall gaps. Mossed by the log bark variant.
- **Terrain** (`reborn_terrain.gdshader`, Le only): domain-warped red-brown litter drifts, dark wet soil along drainage lines,
  moss carpets in damp hollows, leaf-scale mottle, and a hummock micro-relief normal (off on slopes over ~20 degrees).
  Specular is damped under the roof (the sky's blue specular showed as blotches on the dark floor).
- **Canopy light mask** (`canopy.gdshaderinc`): the roof opens over water and its banks for a crown's half-width (the baked water
  map's signed shore distance, published by `RebornScatter.publish_canopy` from `RebornWater.info_texture`); the gap rim is
  ragged (two noise octaves), not a contour line.

## 3. Measurements

Baseline = HEAD 1441d18 rendered in this environment (same rebuilt terrain data; it reproduces le11m's recorded 560 / 660k
within streaming noise).

| view | le11m recorded | baseline here | **le12** |
|---|---|---|---|
| le_eye draws / tris | 560 / 660 k | 553 / 660 k | **473 / 713 k** |
| le_eye2 | 576 / 653 k | 573 / 651 k | **481 / 738 k** |
| le_medium | 481 / 560 k | 456 / 550 k | **364 / 568 k** |
| le_aerial | 393 / 337 k | 394 / 337 k | **288 / 353 k** |
| le_kanae | 566 / 582 k | 563 / 576 k | **445 / 622 k** |

Draws fall 14-27 % (fewer kinds; the atlas impostor tier replaces two procedural impostor kinds per species). Triangles rise
3-13 %: the model LOD1/LOD2 tiers are heavier than the procedural ones (table above), plus the root mats. Census at le_eye
(scatter draws by group, baseline → le12): giants 49 → 49, mid-storey 66 → 42, ferns/herbs 65 → 58 (patches), logs 18 → 28,
litter 7 → 11, roots 0 → 19, tree ferns 48 → 49. The census does not attribute the atlas-impostor chunks (an unnamed quad mesh),
so its sum is not the frame total; the frame totals above come from the renderer.

## 4. Art review (art-director agent, le12e, before the last fixes) and what was done

Verdict: partial win. Distant crowns now read as individual trees (the "repeated green polygons" are gone); the floor and light
are not yet at the photos. Fixed after the review: glowing Spanish-moss panels (kobalt moss/vine materials dropped), grey
"dead" gelmi crowns (leaf and impostor tint), grey floor (red-brown litter palette), blue floor blotches (specular under the roof).
**Open** (next pass):
1. Near-camera leaf cards still show card planes when the camera is inside a crown (le_kanae): more, smaller LOD0 cards or a
   crossfade for cameras above the canopy.
2. Floor density: the photos show continuous litter with seedlings everywhere; ground cover needs 2-3x more around clusters.
3. The aerial canopy has gaps between crowns ("orchard" spacing): a sub-canopy impostor layer or a canopy-tinted ground.
4. Ceiba/gelmi trunks read as smooth cones at eye level; the Ceiba's own buttresses are partly lost in decimation (raise its
   LOD0 wood budget or keep the buttress islands undecimated).
5. The orange mid-storey crown (rf_under kinds) is oversaturated against the photos.

## 5. Not assessed

- Device cost (Mali-G68 / Galaxy S24): no device here.
- Texture memory on device: the new leaf atlases (up to 2048 × 1024) and impostor atlases (2048 × 768, albedo + normal) are
  imported with the project defaults; VRAM compression and mipmaps for them are not yet tuned.
- Shadow pass: the harness renders without shadows.
