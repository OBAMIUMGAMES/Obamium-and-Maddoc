# Environment art benchmark 1 — Po-Wahi and Le-Wahi (in-engine)

Owner brief: "SENIOR ENVIRONMENT ART DIRECTION REVIEW". Art-director critique: `production/levels/po-wahi/art-review-1.md`.
All pictures are real Godot renders (`native-godot/tests/reborn/terrain_render.gd`, Compatibility renderer, software GL in the
build container — aliasing and speed are not representative; **no FPS figure is claimed**; triangle and draw counts are the
renderer's own counts for that frame).

## Verdicts (art-director, review 1) and what changed after it
| Area | Review-1 verdict | Fixes applied since | Status now |
|---|---|---|---|
| Po-Wahi | APPROVED-AS-BENCHMARK-WITH-FIXES | P1 buttes coloured by the same bed column as the walls (shared `po_strata.gdshaderinc`, red held to thin beds); P4 sand de-cream'd, warped soft-edged pan/gravel patches, eye-level wind ripples; P5 scree/boulders take the bed colour + contact darkening; P6 emerald shrubs out of Po, quiver trees only in low wadis, Onu rainforest canopy no longer spills over the Po rim; P8 warm ~5000 K key at 34°, cooler/lower sky fill, deeper zenith, haze that keeps the zenith, sea-to-sky seam removed | **Benchmark** — remaining: P2 butte silhouettes (smooth-min too soft), P3 slot-wall stair-step (confirm on GPU), P7 terrace regularity |
| Le-Wahi | REJECTED | L2 per-tree crown tone shared by leaf cards and impostors (hue/value jitter, 7 % lime flush, 3 % bronze, 1.5 % flowering); L3 floor is brown leaf litter with moss in hollows, not lawn; L7 rivers and inland lakes tannin olive / tea-black with reflection (turquoise kept for the sea and lagoons); L6 bark −25 % value | **Not yet approved** — remaining: L1 emergent hierarchy from the air, L3 understory density and real fallen trunks, L4 proxy/impostor seam, L5 bare antler forks, L8 light shafts |

## Comparison sheets (`production/qa/evidence/reborn/benchmark1/`)
- `po_gate_before_after.jpg`, `po_basin_before_after.jpg`, `po_enclosure_in_before_after.jpg`, `po_enclosure_out_before_after.jpg`
  — v17 (ring of mesa/hoodoo/arch props on dunes) vs po12 (carved basin, one strata column, composed buttes).
- `le_medium_before_after.jpg` (v14 vs le8, similar framing), `le_medium_le6_le8.jpg`, `le_aerial_le6_le8.jpg` — the reviewed le6 vs le8.
- Full sets: `po12/` (7 views: gate, wall_mid, slot, slot_back, basin, enclosure_in, enclosure_out), `le8/` (aerial, medium, eye, eye2).

## Frame counts (software renderer, same views)
| View | tris | draws |
|---|---|---|
| po_gate (eye) | 497 k | 214 |
| po_wall_mid (medium) | 405 k | 286 |
| po_basin (aerial) | 442 k | 192 |
| le_aerial | 319 k | 354 |
| le_medium | 804 k | 549 |
| le_eye / le_eye2 | 1.07 M / 1.02 M | 695 / 726 |

Le eye-level is over any sensible phone budget: the next Le pass must take triangles **out** (impostor/proxy hand-over nearer,
fewer leaf cards per clump at LOD1) while adding understory, not add density. Device measurement is still owed (S24, Tab S9 FE).

## Le-Wahi pass 2 (le9) — what changed, and why
Comparison sheets: `production/qa/evidence/reborn/le9/compare_le_{eye,eye2,medium,aerial}.jpg` (le8 left, le9 right);
full renders `le9/le_{eye,eye2,medium,aerial,kanae}.png`; asset contact sheet `contact-sheets/rainforest_understory.jpg`;
`le9/isolation_le_eye.jpg` shows how the floor defects were traced (one kind rendered alone per strip).

- **Floor (L3).** The "white posts" were scanned `dead_trunk` snags and the silver patches were `anthurium` scans and the
  `fern_02` scan's far LODs, which collapse into flat grey rosettes. All three left Le, along with the scanned shrub, pebble and
  root-cluster pieces. In their place are kinds generated from one frond atlas (Poly Haven CC0 leaves): tree ferns, ground-fern rosettes,
  ginger clumps, wild banana, fallen logs with snapped ends and epiphytic ferns, and leaf-litter patches (flat fallen leaves
  and shed fronds, browned by a `dry`/`ground` mode in the leaf shader so they read as dead leaves lit from above).
- **Logs.** Fallen logs get their own bark variant (`foot_dark = 0`), because the damp-foot darkening meant for standing trees turned
  a whole lying trunk black.
- **Buttresses (L6).** Thicker, rounded planks that sweep out concavely; damp darker foot; world-space lichen mottling.
- **Antler forks (L5).** Leaf cards are kept by stride per limb at LOD1/2, so no limb loses all its foliage.
- **Impostors (L4).** Each far crown is a union of 7 sub-domes with per-blob value and real normals, desaturated 20 % to sit
  next to the leaf-card trees.
- **Cost.** Inner twigs hidden inside foliage were dropped from LOD0. Emergent and canopy LOD0 ranges are shorter (0.12 of
  fade). Eye level went from 1.07 M to 0.86 M triangles. Draws went from 695 to 910: there are more kinds per streamed sector, and each
  kind costs one MultiMesh draw per LOD tier per sector. Merging small understory kinds into shared MultiMeshes is the next cost
  task. No FPS figure is claimed until it is measured on a device.

| View (le9) | tris | draws |
|---|---|---|
| le_eye | 862 k | 910 |
| le_eye2 | 845 k | 911 |
| le_medium | 662 k | 712 |
| le_aerial | 337 k | 393 |
| le_kanae | 877 k | 785 |

**Art review 2 (`production/levels/le-wahi/art-review-2.md`): Le-Wahi le9 is NOT yet the benchmark.** L2, L3, L5 and L6 improved;
L1 (no emergents or treefall gaps from the air; crowns sit in rows) and L4 (the dome impostors read as clay next to leaf cards)
are not fixed. Also, the claim above that L7 (tannin-coloured river water) was done does not hold: the le_medium river still reads slate-blue. Resubmit
when the floor is lit under the canopy (canopy light mask), the base ground is litter with contact shading, the understory is
clustered with a 2-6 m screening layer and lianas, the roof is closed from the air with emergents and gaps, and a strangler fig
and a second kapok variant exist. Reusable now: the CC0 frond-atlas pipeline, the rule "a scan whose far LOD collapses leaves the
biome", crown tone shared by cards and impostors, and the damp-foot rule for standing trunks.

## Le-Wahi pass 3 (le12, owner review 3) — modelled trees and forest floor

Details and numbers: `production/polish/le-wahi-trees-floor-2026-12-17.md`. Evidence: `production/qa/evidence/reborn/le12/`.
- The procedural giants are replaced by Sketchfab CC BY models (Ceiba, banyan, two jungle trees), processed to leaf-card LODs and
  8 × 3 atlas impostors baked from their own LOD0. From the air the canopy now reads as individual trees (L4 dome impostors: fixed).
- Floor: fern/ginger colonies as composed patches, root mats at every emergent, rotted stumps in gaps, red-brown litter with
  moss hollows and micro-relief, canopy roof open over rivers and banks with a ragged gap rim.
- le_eye: 473 draws / 713 k triangles (le11m: 560 / 660 k).
- Still open (art review le12e): near-camera card planes inside crowns, floor ground-cover density, aerial gaps between crowns,
  smooth trunk cones at eye level, oversaturated orange mid-storey.

## Benchmark rules carried to Ga, Ta, Ko and Onu (from review 1 section 4)
1. One sun rig everywhere: warm key, cool sky fill, deep zenith; fog hazes land and horizon, not the zenith.
2. Saturation budget: large surfaces S ≤ 0.45; vivid accents (oxide beds, flush crowns, lagoon) ≤ 10 % of the frame.
3. Macro forms are authored (layout JSON + generator passes + composed hero meshes); scatter only dresses, by process
   (toe-of-cliff scree, wadi vegetation, moisture), clustered and sunk, with contact darkening.
4. One material truth per geology: terrain, hero meshes and debris read the same colour source (Po: the bed column).
5. No biome imports another biome's palette (no rainforest crowns on desert rims; turquoise only at the sea).
6. Every change is judged on in-game eye / medium / aerial renders against the previous set; Blender sheets are for asset review only.
