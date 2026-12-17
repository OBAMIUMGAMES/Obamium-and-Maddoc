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

## Benchmark rules carried to Ga, Ta, Ko and Onu (from review 1 section 4)
1. One sun rig everywhere: warm key, cool sky fill, deep zenith; fog hazes land and horizon, not the zenith.
2. Saturation budget: large surfaces S ≤ 0.45; vivid accents (oxide beds, flush crowns, lagoon) ≤ 10 % of the frame.
3. Macro forms are authored (layout JSON + generator passes + composed hero meshes); scatter only dresses, by process
   (toe-of-cliff scree, wadi vegetation, moisture), clustered and sunk, with contact darkening.
4. One material truth per geology: terrain, hero meshes and debris read the same colour source (Po: the bed column).
5. No biome imports another biome's palette (no rainforest crowns on desert rims; turquoise only at the sea).
6. Every change is judged on in-game eye / medium / aerial renders against the previous set; Blender sheets are for asset review only.
