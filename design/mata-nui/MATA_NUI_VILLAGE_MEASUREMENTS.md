# MATA NUI — Village Measurements

**BIONICLE ITALIA: BRAWLERS**, game version **0.27.0**, measured on commit `7f38a94` (2026-12-10).
This is an inspection-only audit: nothing in the game was changed.

Read `MATA_NUI_WORLD_SCALE.md` first: it gives the units, the axes, the Blender conversion, the fighters and the
traversal rules. `MATA_NUI_ASSET_CREATION_GUIDELINES.md` covers how to build replacements.
`MATA_NUI_VILLAGE_MEASUREMENTS.json` holds every number below in machine-readable form, under `villages.<id>` and
`kini_nui`.

**Tags.** Every value is tagged:
- **[M]** measured: read from the game's data or the running game.
- **[C]** calculated: derived from measured values by a stated method.
- **[R]** recommended: a design limit, not a property of the game.

A feature the game does not have is written **ABSENT**.

**Frame.** 1 unit = 1 m. Positions are game (x, y, z), with +x east, +y up and **+z south**. Bearings are compass
degrees (0 = north, 90 = east). For Blender, use `(X, Y, Z) = (x, −z, y)`.

**Where the numbers come from:**
- `assets/world/matanui/island.json`: the pieces placed in each village (`structures.sites`), the collision
  obstacles, the walkable decks, the landmarks and the routes.
- The structure kits `assets/world/kits/koro_*.glb` and `kini_nui.glb`: lod0 vertex bounds and triangle counts.
- The terrain and fluid grids.

**Kit-local axes.** "Kit size" is a model's own lod0 bounding box in its local axes: x across, y up, z depth. The
origin is the middle of the piece on the ground; the foot goes below it. "Solid" leaves out light and halo quads
that do not collide. A piece's placed size is its kit size × its scale.

**What "planned ground" and "built" mean:**
- **Planned ground** is the village's authored ground ellipse (`island.json sites`): the levelled area the terrain
  pipeline made for it.
- **Built** extents are the bounds of the pieces actually placed, transformed into the world.

## 1. Consolidated comparison of the six villages

### 1.1 Location, ground and size

| Measure | Ta-Koro | Ga-Koro | Le-Koro | Po-Koro | Ko-Koro | Onu-Koro |
|---|---|---|---|---|---|---|
| Centre (x, z) [M] (the village landmark) | (858.4, 103.6) | (473.6, -669) | (-213.1, 1,041.9) | (-133.2, -1,346.8) | (-843.6, 0) | (-592, -843.6) |
| Structure-site middle (x, z) [M] | (858.4, 103.6) | (473.6, -669) | (-213.1, 1,041.9) | (-133.2, -1,346.8) | (-843.6, 0) | (-632, -803.6) |
| Ground y at the centre [M] | 14 | -6.21 (sea floor; surface 0) | 4.7 | 41.3 | 138.83 | 48.86 |
| Planned ground, long × short axis [M] | 180 × 150 m | 200 × 180 m | 220 × 220 m | 250 × 200 m | 180 × 150 m | 250 × 200 m |
| Long-axis bearing [C] | 104.5° | 90° | 90° | 90° | 90° | 90° |
| Planned ellipse area [C] | 21,205 m² | 28,274 m² | 38,012 m² | 39,269 m² | 21,205 m² | 39,269 m² |
| Planned rectangle area [C] | 27,000 m² | 36,000 m² | 48,400 m² | 50,000 m² | 27,000 m² | 50,000 m² |
| Terrain inside planned ground, min – max y [C] | 14 – 14 | -18.52 – 0.2 | 0.2 – 20.22 | 40.08 – 42.76 | 137.22 – 140.1 | 12.54 – 61.5 |
| Terrain slope p50 / p90 (rise/run) [C] | 0 / 0 | 0.117 / 0.257 | 0.053 / 0.473 | 0.014 / 0.024 | 0.021 / 0.04 | 0.197 / 0.646 |
| Fluid share inside planned ground [C] | none 1 | sea 0.986, none 0.014 | none 0.568, water 0.432 | none 1 | none 1 | none 1 |
| Built extent x × y × z [C] | 178.91 × 34.99 × 244.98 m | 184.16 × 27.35 × 197.1 m | 144.35 × 75.55 × 136.94 m | 265.76 × 37.37 × 218.28 m | 193.16 × 41.49 × 168.77 m | 341.97 × 58.18 × 227.39 m |
| Built min (x, y, z) [C] | (769.06, 1.01, -65.29) | (386.51, -15.4, -748.01) | (-282.72, -0.62, 974.91) | (-266.99, 36.57, -1,456.71) | (-940, 133.9, -83.65) | (-765, -25.53, -934.99) |
| Built max (x, y, z) [C] | (947.97, 36, 179.69) | (570.67, 11.95, -550.91) | (-138.37, 74.93, 1,111.85) | (-1.23, 73.94, -1,238.43) | (-746.84, 175.39, 85.12) | (-423.03, 32.65, -707.6) |
| Built bounding-box area (x × z) [C] | 43,829 m² | 36,298 m² | 19,767 m² | 58,010 m² | 32,600 m² | 77,761 m² |
| Built convex hull area [C] | 29,564 m² | 22,932 m² | 15,407 m² | 44,716 m² | 25,000 m² | 62,138 m² |
| Roofed or covered area [C] | 7,926 m² | 10,069 m² | 12,943 m² | 10,466 m² | 7,313 m² | 48,012 m² |

### 1.2 Buildings, spacing, collision and cost

| Measure | Ta-Koro | Ga-Koro | Le-Koro | Po-Koro | Ko-Koro | Onu-Koro |
|---|---|---|---|---|---|---|
| Pieces placed [M] | 119 | 362 | 225 | 250 | 102 | 313 |
| Distinct kit models used [M] | 16 | 15 | 16 | 12 | 14 | 32 |
| Dwellings (free-standing) [M] | 23 (+21 in wall segments) | 11 | 12 | 42 | 18 | 69 |
| Dwelling clear gap min / median [C] | 1.98 / 5.46 m | 33.51 / 37.99 m | 0 / 11.78 m | 4.49 / 8.36 m | 5.86 / 8.57 m | 0.5 / 3.33 m |
| Dwelling centre distance min / median [C] | 12.99 / 18.23 m | 40.65 / 45.44 m | 3.75 / 17.17 m | 10.68 / 15.85 m | 11.52 / 15 m | 8.38 / 12.57 m |
| Tallest piece over its own origin [C] | 22 m (gate) | 10.5 m (gate) | 70.24 m (tree_great) | 31.7 m (pinnacle_a) | 36.74 m (slab_a) | 28.18 m (column_a) |
| Highest structure point y [C] | 36 | 11.95 | 74.93 | 73.94 | 175.39 | 32.65 |
| Collision obstacles [M] | 825 | 164 | 477 | 1,382 | 889 | 421 |
| Collision footprint union [C] | 3,449 m² | 232 m² | 1,089 m² | 8,086 m² | 2,484 m² | 3,165 m² |
| Walkable decks [M] | 1 | 34 | 16 | 0 | 3 | 10 |
| Triangles, all pieces, lod0 / lod1 / lod2 [C] | 27,398 / 18,562 / 9,497 | 21,240 / 9,234 / 4,547 | 22,632 / 9,832 / 5,010 | 31,170 / 16,444 / 9,615 | 14,916 / 7,042 / 3,611 | 53,138 / 53,022 / 53,002 |
| Kit file [M] | `koro_ta.glb` 1,303,580 B, 16 models | `koro_ga.glb` 685,780 B, 15 models | `koro_le.glb` 816,712 B, 16 models | `koro_po.glb` 484,752 B, 12 models | `koro_ko.glb` 475,332 B, 16 models | `koro_onu.glb` 1,241,600 B, 32 models |
| In-game draw calls / triangles, "both" shot [M, desktop SwiftShader] | 142 / 218,580 | 243 / 395,438 | 231 / 582,303 | 122 / 172,947 | 225 / 414,812 | 69 / 91,850 |

### 1.3 Surroundings, expansion and access

| Measure | Ta-Koro | Ga-Koro | Le-Koro | Po-Koro | Ko-Koro | Onu-Koro |
|---|---|---|---|---|---|---|
| Structure-site radius [M] | 220 m | 200 m | 110 m | 190 m | 150 m | 140 m |
| Ground within that radius [C] | 152,046 m² | 125,685 m² | 38,034 m² | 113,391 m² | 70,578 m² | 61,551 m² |
| Gentle (≤ 0.25), dry, unbuilt ground within it [C] | 59,472 m² | 20,547 m² | 7,758 m² | 48,177 m² | 38,295 m² | 7,992 m² |
| Same within 1.5 × half the planned long side [C] | 16,452 m² (r 135) | 7,776 m² (r 150) | 12,654 m² (r 165) | 47,925 m² (r 187.5) | 35,361 m² (r 135) | 28,350 m² (r 187.5) |
| Way-out bearing [M] | 14.5° | 181.8° | 358.4° | 94.7° | 158.6° | 90° at the tunnel mouth (`onu_gate`); cavern site 0° |
| Entrances [M] | 1: the bridge, then the gate | 1: the shore walkway, then the gate | 1: the ramp round the great tree | 1: a gap in the rock ring, east | 2: a gap in the ice slabs (front), the ice vault (back) | 1: the tunnel mouth by Tiro Canyon, then 162 m of tunnel |

- **Expansion.** gentle_dry_m2: grid samples (9 m2 each) within the radius of the site's middle that are dry (no water, lava or sea), at or over sea level, and of slope <= 0.25 (14 deg); gentle_dry_free_m2: the same minus the footprints of the pieces already built. Onu-Koro: the surface over the cavern (its cavern floor is the onu_cavern deck, 35,050 m2, fully used). This is ground that could be levelled and built on, not a recommendation to fill it.
- **Triangle sums by level** count a model that lacks a level at its coarsest existing level. Such a model is not
  drawn from that far, so Onu-Koro's lod1 and lod2 sums (31 of its 32 models have only lod0) overstate what is drawn.
- **Draw calls and triangles** were measured in the running game on desktop with SwiftShader (software WebGL), at
  the "both" camera of section 9. They are a relative cost of each place, not a phone frame rate.
- **Onu-Koro** is underground:
  - Its "centre" is the landmark on the surface. The cavern site's middle is (−632.0, −803.6), with floor y 4.47.
  - Its terrain values are the surface above the cavern.

### 1.4 Feature presence (the brief's village checklist)

| Feature | Ta-Koro | Ga-Koro | Le-Koro | Po-Koro | Ko-Koro | Onu-Koro |
|---|---|---|---|---|---|---|
| Perimeter | 35 wall segments, 10.0 m to the ledge, 12.98–13.2 m overall | ABSENT (open water) | ABSENT | ring of 84 rock pinnacles (13–24 m × scale) and 82 rocks | ring of 54 ice slabs (13–24 m × scale) | the cavern wall |
| Gate | gatehouse 16.9 × 8.32 m, clear 6.65 m wide × 8.0 m high | gate 13.5 × 3.9 m, clear 6.06–7.0 m wide × 8.6 m high | ABSENT (a ramp) | ABSENT (a gap, east) | ABSENT (a gap at 158.6°); back-way ice vault 6.5 × 7.5 m | 2 portals, opening 7.0 × 7.6 m |
| Towers | 34 pylons, tops 17.0 / 20.5 m, not enterable | ABSENT | ABSENT (12 trees, 55.7–70.2 m) | ABSENT | 6 towers, tops 12 / 17 m × scale | 27 columns, 23.5 m |
| Walkable battlements | ABSENT | ABSENT | ABSENT | ABSENT | ABSENT | ABSENT |
| Bridges | 1 deck 75.2 × 9 m over lava, railed | ABSENT (75 walkway leaves join the pads) | 6 m walkways, 10.8–23.84 m long | ABSENT | ABSENT (a crevasse span is planned, not built) | ABSENT (a 6.6 × 3.8 m slab over the stream) |
| Stairs | ABSENT | ABSENT | ABSENT (an 82.13 m ramp) | 6 terraces, 5 steps of 0.55 m | 2 flights, 6 steps of 0.25 m | ABSENT (9 ladders, 3.9 m) |
| Elevated platforms | 6 bridge platforms | 12 pads, deck y 0.6 | 7 decks at y 28.69 | ABSENT | 1 terrace, 3.0 m | mine ring and terraces (below the floor) |
| Docks | ABSENT | shore walkway, 382.1 m² | ABSENT | ABSENT | ABSENT | ABSENT |
| Sanctum / temple | ABSENT | ABSENT | ABSENT | ABSENT | hall_a, 20 × 10 m, top 10.5 m | ABSENT |
| Building interiors | ABSENT | ABSENT | ABSENT | ABSENT | ABSENT | ABSENT |
| Doorways | flat glowing quads 1.5 × 2.3–2.45 m | open arch 7.89 m wide (hut_leaf_a); painted door 1.9 × 2.45 m | ABSENT: no doors on the huts (kit sheet `kits-ga-le.md`) | door shapes 1.19–1.52 × 1.8–2.3 m | 1.5 × 2.4 m; sanctum 2.2 × 3.4 m | round, decorative, 1.8–3.0 m |

How the matrix was filled [M]:
- Each cell comes from the village sections below and the JSON's `features`.
- **Battlements** are ABSENT everywhere: no wall or slab carries a deck on its top.
- **Interiors** are ABSENT everywhere: every building is a closed solid. No village has a deck inside a building, and
  none has a floor or roof deck except Ko-Koro's terrace.
- **Doorways** in the game are surface paint or light quads, except the open arch of Ga-Koro's `hut_leaf_a`. The arch
  is still a solid obstacle in the collision.

## 2. Connections: routes between the villages

The terrain pipeline (`tools/matanui/01_terrain.py`) cuts **routes** into the ground: graded floors **13 m wide**,
with a grade of at most **0.36** (rise/run).
- Their world polylines are in `island.json routes` [M]. The lengths below are the sums of the polyline segments [C].
- Each end is matched to its nearest landmark [C].

| Route | Length (m) | Start (x, z) | Nearest landmark to start | End (x, z) | Nearest landmark to end | Start → end bearing |
|---|---|---|---|---|---|---|
| `ta_beach` | 71.8 | (899.8, -59.2) | `ta_beach` (96 m) | (920, -122.9) | `ta_beach` (37 m) | 18° |
| `ta_forest` | 349.9 | (899.8, -59.2) | `ta_beach` (96 m) | (595.5, 54.2) | `charred_forest` (4 m) | 250° |
| `pala_ta` | 750.5 | (497.3, 615.7) | `lake_pala` (46 m) | (593.2, 58.6) | `charred_forest` (3 m) | 10° |
| `ta_ga` | 570 | (918.9, -132.5) | `ta_beach` (35 m) | (650.2, -572.5) | `ga_beach` (62 m) | 329° |
| `ga_west` | 699.8 | (645.3, -577.2) | `ga_beach` (56 m) | (21.1, -684.2) | `onu_kini` (126 m) | 280° |
| `ga_po` | 892.6 | (17.8, -686.7) | `onu_kini` (125 m) | (203.9, -1,403.3) | `po_junction` (3 m) | 15° |
| `po_path` | 359.8 | (-133.2, -1,346.8) | `po_koro` (0 m) | (200.5, -1,403.9) | `po_junction` (4 m) | 80° |
| `po_leva` | 377.9 | (204.2, -1,406) | `po_junction` (0 m) | (546.3, -1,543.7) | `po_dock` (30 m) | 68° |
| `po_quarry` | 162 | (204.2, -1,406) | `po_junction` (0 m) | (348.2, -1,333.7) | `quarry` (97 m) | 117° |
| `po_tiro` | 286 | (-88.8, -1,272.8) | `po_koro` (86 m) | (-175.8, -1,009.3) | `tiro_canyon` (34 m) | 198° |
| `tiro_onu` | 343.5 | (-438.1, -899.8) | `onu_koro` (164 m) | (-731.8, -1,048.2) | `onu_beach` (14 m) | 297° |
| `onu_ko` | 959.8 | (-526.9, -888) | `onu_koro` (79 m) | (-843.8, -27.8) | `ko_koro` (28 m) | 200° |
| `ko_beach` | 165.9 | (-769.6, -526.9) | `ko_beach` (182 m) | (-879.5, -404.8) | `ko_beach` (19 m) | 222° |
| `ko_le` | 633.9 | (-843.6, 23.7) | `ko_koro` (24 m) | (-381.2, 413.5) | `kini_nui` (56 m) | 130° |
| `kini_le` | 530 | (-319.7, 479.5) | `kini_nui` (65 m) | (-214, 996.3) | `le_koro` (46 m) | 168° |
| `kini_ta` | 819.7 | (-260.5, 438.1) | `kini_nui` (69 m) | (433.7, 676.2) | `lake_pala` (94 m) | 109° |
| `ihu_pass` | 723.7 | (-260.5, 390.7) | `kini_nui` (69 m) | (229, -84.6) | `hura_mafa` (280 m) | 46° |
| `hura_ga` | 469.7 | (230.9, -88.8) | `hura_mafa` (276 m) | (366.7, -517.1) | `naho_falls` (99 m) | 18° |
| `le_south` | 698 | (-213.1, 1,083.4) | `le_koro` (42 m) | (-265.9, 1,772.4) | `kumu_islets` (510 m) | 184° |
| `le_east` | 1,155.2 | (-88.8, 1,124.8) | `lake_kanae` (124 m) | (740.2, 534.9) | `lava_falls` (150 m) | 55° |

**Routes that end within 250 m of each village's centre** [C]:

| Village | Route ends near it (distance from the centre to the route's end) |
|---|---|
| Ta-Koro | `ta_beach` 168 m; `ta_forest` 168 m; `ta_ga` 244 m |
| Ga-Koro | `hura_ga` 186 m; `ga_west` 195 m; `ta_ga` 201 m |
| Le-Koro | `le_south` 42 m; `kini_le` 46 m; `le_east` 149 m |
| Po-Koro | `po_path` 0 m; `po_tiro` 86 m |
| Ko-Koro | `ko_le` 24 m; `onu_ko` 28 m |
| Onu-Koro | `onu_ko` 79 m; `tiro_onu` 164 m |
| Kini-Nui | `ko_le` 56 m; `kini_le` 65 m; `ihu_pass` 69 m; `kini_ta` 69 m |

- The straight distances between the villages are in `MATA_NUI_WORLD_SCALE.md` §8.
- Ta-Koro's routes start at its bridge head on the lake shore (899.8, −59.2), 168 m from the village centre: the
  bridge is the only way onto the rock.
- Ga-Koro is reached by the shore walkway from the south.
- Onu-Koro's routes start at the tunnel mouth (−458.4, −923.5) and on the surface above.

## 3. Ta-Koro

The fortress on a rock island in the Lake of Fire. The rock's top is a level 14.0 m platform. Lava at y 5.0 surrounds it. A railed bridge 75.2 m long leads from the north-north-east shore (bearing 14.5°) to a great gatehouse. Inside a ring of wall segments with pylons, the huts stand on paving.

### 3.1 Location, size and ground

| Item | Value |
|---|---|
| Centre (x, z) [M] | (858.4, 103.6); recorded ground y 14 |
| Structure site `ta_koro` [M] | middle (858.4, 103.6), radius 220 m, way-out direction (0.25, -0.97) = bearing 14.5° |
| Planned ground [M] | 180 × 150 m ellipse, long axis (0.97, 0.25) = bearing 104.5° |
| Planned area [C] | ellipse 21,205 m²; rectangle 27,000 m²; by samples 21,168 m² (2,352 samples of 9 m²) |
| Terrain at the centre [M] | y 14; dry |
| Terrain inside the planned ground [C] | y 14 – 14 (mean 14, range 0); slope p50 0, p90 0; fluid share none 1 |
| Built min / max (x, y, z) [C] | (769.06, 1.01, -65.29) / (947.97, 36, 179.69) |
| Built size x × y × z [C] | 178.91 × 34.99 × 244.98 m; middle (x, z) (858.51, 57.2) |
| Built areas [C] | bounding box 43,829 m²; convex hull 29,564 m²; roofed or covered 7,926 m² |
| Maximum practical expansion [C] | within the site radius 220 m: 152,046 m², of which gentle and dry 66,447 m² and still free 59,472 m²; within 135 m: free 16,452 m² |
| Kept-clear circles [M] (no piece or prop: ways in) | (900.6, -60.1) r 16; (905.6, -79.4) r 12 |

### 3.2 Buildings and pieces

119 pieces [M]. By role: gate 1, wall 14, tower 34, wall+dwelling 21, bridge 6, gatehouse 1, dwelling 23, brazier 10, pillar 9.

| Model | Role | Count | Kit size x × y × z (m) | Solid size (m) | Top over origin (m) | Foot below origin (m) | Scale | Max top over terrain (m) | Triangles lod0/1/2 |
|---|---|---|---|---|---|---|---|---|---|
| `koro_ta/brazier_a` | brazier | 10 | 16 × 5.5 × 15.6 | 2 × 3.6 × 1.9 | 4.9 | 0.6 | 1 | 4.91 | 148 / 86 / 54 |
| `koro_ta/bridge_a` | bridge | 3 | 16.48 × 13.57 × 11 | 16.48 × 13.57 × 11 | 0.57 | 13 | 1 | 12.15 | 214 / 162 / 70 |
| `koro_ta/bridge_b` | bridge | 3 | 17.29 × 13.55 × 11.34 | 17.29 × 13.55 × 11.34 | 0.55 | 13 | 1 | 12.11 | 214 / 162 / 70 |
| `koro_ta/fort_a` | gatehouse | 1 | 16.9 × 15.9 × 9.2 | 16.9 × 15.9 × 8.32 | 14.3 | 1.6 | 1 | 14.3 | 918 / 534 / 214 |
| `koro_ta/gate` | gate | 1 | 16.9 × 23.6 × 9.2 | 16.9 × 23.6 × 8.32 | 22 | 1.6 | 1 | 22 | 1,080 / 672 / 252 |
| `koro_ta/house_a` | dwelling | 1 | 8.45 × 9.08 × 6.64 | 7.2 × 9.08 × 6.53 | 7.88 | 1.2 | 1 | 7.88 | 155 / 105 / 55 |
| `koro_ta/hut_a` | dwelling | 12 | 7.93 × 4.93 × 13.21 | 7.93 × 4.93 × 8.12 | 4.13 | 0.8 | 1 | 4.11 | 492 / 284 / 86 |
| `koro_ta/hut_b` | dwelling | 9 | 9.76 × 5.74 × 14.87 | 9.76 × 5.74 × 9.78 | 4.94 | 0.8 | 1 | 4.92 | 492 / 284 / 86 |
| `koro_ta/hut_c` | dwelling | 1 | 6.1 × 4.12 × 6.45 | 6.1 × 4.12 × 6.45 | 3.32 | 0.8 | 1 | 3.3 | 462 / 266 / 84 |
| `koro_ta/pillar_a` | pillar | 9 | 1.2 × 7.05 × 1.2 | 1.2 × 7.05 × 1.2 | 6.45 | 0.6 | 1 | 6.45 | 130 / 90 / 50 |
| `koro_ta/pylon_a` | tower | 23 | 4.6 × 18.6 × 4.6 | 4.6 × 18.6 × 4.6 | 17 | 1.6 | 1 | 17 | 76 / 68 / 53 |
| `koro_ta/pylon_b` | tower | 11 | 5.2 × 22.1 × 5.2 | 5.2 × 22.1 × 5.2 | 20.5 | 1.6 | 1 | 20.5 | 76 / 68 / 53 |
| `koro_ta/wall_a` | wall | 7 | 12.77 × 14.58 × 3.44 | 12.77 × 14.58 × 3.44 | 12.98 | 1.6 | 1 | 12.98 | 177 / 131 / 93 |
| `koro_ta/wall_b` | wall+dwelling | 10 | 12.74 × 14.8 × 6.09 | 12.74 × 14.8 × 5.98 | 13.2 | 1.6 | 1 | 13.2 | 268 / 188 / 121 |
| `koro_ta/wall_c` | wall | 7 | 12.5 × 14.74 × 5.52 | 12.5 × 14.74 × 5.52 | 13.14 | 1.6 | 1 | 13.14 | 179 / 145 / 110 |
| `koro_ta/wall_d` | wall+dwelling | 11 | 12.82 × 14.67 × 10.07 | 12.82 × 14.67 × 6.77 | 13.07 | 1.6 | 1 | 13.07 | 251 / 205 / 113 |

- Kit size and solid size are at scale 1 [M]; for a scaled piece multiply by the scale [C].

### 3.3 Distances between structures [C]

Nearest neighbour of each piece among the pieces of the same role:
- *Clear gap* is between the solid footprints.
- *Centre distance* is between the piece origins.

| Role | Count | Clear gap min / median / max (m) | Centre distance min / median / max (m) |
|---|---|---|---|
| brazier | 10 | 0 / 5.48 / 5.76 | 14.4 / 21.42 / 21.44 |
| bridge | 6 | 0.2 / 0.2 / 0.5 | 11.49 / 11.49 / 11.5 |
| dwelling | 23 | 1.98 / 5.46 / 103.46 | 12.99 / 18.23 / 111.31 |
| pillar | 9 | 0.24 / 12.85 / 13.03 | 1.67 / 14.39 / 14.41 |
| tower | 34 | 8.5 / 8.68 / 9.03 | 13.92 / 13.93 / 13.95 |
| wall | 14 | 1.06 / 27.87 / 28.5 | 13.91 / 40.8 / 41.44 |
| wall+dwelling | 21 | 0.95 / 1.01 / 14.68 | 13.84 / 13.89 / 27.7 |

### 3.4 Walkable decks (platforms, bridges, walkways, ramps, floors) [M]

| id | Shape | Size | Top y | Rail | Other |
|---|---|---|---|---|---|
| `ta_koro_bridge` | path | 9 m wide × 75.2 m, heading 14.5°, ends (876.07, 14, 35.04) → (894.84, 14.1, -37.78) | 14 → 14.1 | yes | thick 13 |

- `rail: yes` keeps bodies on the deck at its edge, an invisible wall.
- `roof` is a ceiling height the camera and bodies keep under.
- `under` marks the underground layer.
- `thick` is the solid depth below the top.

### 3.5 Collision [M]

- 825 obstacles.
- Their footprints cover 3,449 m² [C].
- The highest obstacle top is y 36.
- Obstacles are vertical prisms (`poly` with a `top`), fitted by `tools/matanui/solids.py` to each piece's solid geometry, in the band 0.3–1.8 m over the feet.
- Bodies stop at them and vault the low ones (see the world-scale document §5). No structure obstacle is ever climbed.

### 3.6 Village-specific features

- **Perimeter wall** [M] — source: design/mata-nui/scale-reference/kits/kits-ta-kini.md (section: shared wall body)
  - models: wall_a, wall_b, wall_c, wall_d
  - segments: 35
  - segment width (m): 12.5 – 12.82
  - height to top ledge (m): 10
  - overall top above ground (m): 12.98 – 13.2
  - thickness at foot (m): 3.2
  - thickness at ground (m): 3.02
  - foot buried (m): 1.6
  - note: the top 2.5 m are crags over the ledge; wall_b and wall_d carry dwelling fronts (21 of the 35)
- **Walkable battlements** [M]: ABSENT: the walls have no parapet and no walkway; they are solid obstacles to their top, not decks — source: design/mata-nui/scale-reference/kits/kits-ta-kini.md
- **Towers** [M] — source: design/mata-nui/scale-reference/kits/kits-ta-kini.md (section: pylon_a and pylon_b)
  - pylon a:
    - count: 23
    - footprint (m): 4.6 × 4.6
    - top (m): 17
  - pylon b:
    - count: 11
    - footprint (m): 5.2 × 5.2
    - top (m): 20.5
  - centre spacing median (m): 13.93
  - clear gap median (m): 8.68
  - enterable: no
- **Gate** [M] — source: design/mata-nui/scale-reference/kits/kits-ta-kini.md (section: gate the great gatehouse)
  - model: koro_ta/gate
  - solid footprint (m): 16.9 × 8.32
  - top (m): 22
  - clear width (m):
    - at buried foot: 6.5
    - at ground: 6.65
    - between jambs: 6.58
    - at passage torches y 5.88: 5.7
  - clear height (m):
    - under lintel: 8
    - under lifted slab: 7.1
    - under slab teeth lod0 1: 6.6
  - collision gap (m): 6.3
- **Gatehouse bridge head** [M] — source: design/mata-nui/scale-reference/kits/kits-ta-kini.md (section: fort_a the bridge head on the shore)
  - model: koro_ta/fort_a
  - solid footprint (m): 16.9 × 8.32
  - top (m): 14.3
  - passage clear height (m): 8
- **Access bridge** [M] — source: island.json decks; design/mata-nui/scale-reference/kits/kits-ta-kini.md (section: bridge_a and bridge_b bridge platforms)
  - deck: ta_koro_bridge
  - width (m): 9
  - length (m): 75.2
  - bearing (°): 14.5
  - deck (y): 14 – 14.1
  - rail: yes
  - platform models:
    - bridge a: 3
    - bridge b: 3
  - platform deck (m): 11 × 10.8
  - platform depth below deck (m): 13
  - height over lava (m): 9
  - note: the only way onto the rock; height over lava = deck 14.0 - lava level 5.0 (calculated)
- **Lava moat** [M] — source: island.json lakeOfFire; measure.py water_bodies
  - body: Lake of Fire
  - lava level (y): 5
  - rock top (y): 14
  - rock size (m): 198 × 168
  - usable (m): 180 × 150
  - lava area (m²): 50,634
  - lava extent (m): 339 × 294
  - lava max depth (m): 2.5
- **Dwellings** [M] — source: kit GLB lod0 bounds without light quads
  - hut a:
    - count: 12
    - solid (m): 7.93 × 8.12
    - top (m): 4.13
  - hut b:
    - count: 9
    - solid (m): 9.76 × 9.78
    - top (m): 4.94
  - hut c:
    - count: 1
    - solid (m): 6.1 × 6.45
    - top (m): 3.32
  - house a:
    - count: 1
    - solid (m): 7.2 × 6.53
    - top (m): 7.88
  - wall dwellings:
    - wall b: 10
    - wall d: 11
- **Doorways** [M] — source: design/mata-nui/scale-reference/kits/kits-ta-kini.md
  - wall door (m): 1.5 × 2.45
  - hut door (m): 1.5 × 2.3
  - hut door sill (m): 0.64
  - kind: flat glowing quads (no opening)
- **Interiors** [M]: ABSENT: no building has an interior; doors and windows are painted or glowing panes
- **Sanctum** [M]: ABSENT: the koro_ta kit has no temple or sanctum model (house_a is the closed "winch room")
- **Stairs** [M]: ABSENT: the rock is level (14.0 m everywhere inside the planned ground)
- **Elevated platforms** [M]: ABSENT apart from the six bridge platforms
- **Braziers** [M]
  - count: 10
  - solid (m): 2 × 1.9
  - solid top (m): 3
  - flame top (m): 4.9
- **Pillars** [M]
  - count: 9
  - footprint (m): 1.2 × 1.2
  - top (m): 6.45
- **Ground material** [M]: paving (ground material 16, noClimb) inside the building ground, toned (0.70, 0.68, 0.68) — source: tools/matanui/layout.py PAVED
- **Entrances** [M]
  - count: 1
  - way: the bridge from the north shore (bearing 14.5 deg) to the gate
  - kept clear circles: site.keep

### 3.7 Reference pictures

Orthographic views. Each carries a 1 m grid, 10 m and 50 m lines with world coordinates, a compass, a scale bar with marks at 3, 5, 10, 25 and 50 m, the walkable decks, the planned ground and the built extent, plus scale objects that are NOT in the game: Toaku, Dreadnought and villager capsules, and banded poles 3, 5, 10, 25 and 50 m tall.

| View | File | Pixels | Metres per pixel |
|---|---|---|---|
| top | `scale-reference/ta_koro/ta_koro_top.jpg` | 2,400 × 3,166 | 0.0862 |
| front | `scale-reference/ta_koro/ta_koro_front.jpg` | 2,400 × 536 | 0.0862 |
| side | `scale-reference/ta_koro/ta_koro_side.jpg` | 2,400 × 406 | 0.1137 |
| iso | `scale-reference/ta_koro/ta_koro_iso.jpg` | 2,400 × 1,632 | 0.1422 |
| detail | `scale-reference/ta_koro/ta_koro_detail.jpg` | 2,000 × 1,400 | 0.03 |

In-game pictures, captured in the running game:
- Toaku, Dreadnought, and both together, beside `koro_ta/hut_a`.
- The building is 4.13 m tall, at (831.38, 13.98, 129.57).
- Each picture has a 10 m ruler at the figures' depth, height brackets and 3 m axes.
- Camera at (820.66, 16.48, 153.46), looking at (828.8, 17.18, 131.91), FOV 50°.
- Desktop SwiftShader stats for the "both" picture: 142 draw calls, 218,580 triangles.

- toaku: `scale-reference/ta_koro/ta_koro_ingame_toaku.jpg`
- dreadnought: `scale-reference/ta_koro/ta_koro_ingame_dreadnought.jpg`
- both: `scale-reference/ta_koro/ta_koro_ingame_both.jpg`

## 4. Ga-Koro

The water village in Naho Bay. Twelve fixed lily-pad platforms (deck y 0.6, sea level 0) are joined by leaf walkways. Leaf huts stand on the pads. The way in is the shore walkway from the south, through a gate.

### 4.1 Location, size and ground

| Item | Value |
|---|---|
| Centre (x, z) [M] | (473.6, -669); recorded ground y -6.21 |
| Structure site `ga_koro` [M] | middle (473.6, -669), radius 200 m, way-out direction (-0.03, 1) = bearing 181.8° |
| Planned ground [M] | 200 × 180 m ellipse, long axis (1, 0) = bearing 90°; flags water |
| Planned area [C] | ellipse 28,274 m²; rectangle 36,000 m²; by samples 28,179 m² (3,131 samples of 9 m²) |
| Terrain at the centre [M] | y -6.21; sea at level 0, depth 6.21 |
| Terrain inside the planned ground [C] | y -18.52 – 0.2 (mean -5.25, range 18.72); slope p50 0.117, p90 0.257; fluid share sea 0.986, none 0.014 |
| Built min / max (x, y, z) [C] | (386.51, -15.4, -748.01) / (570.67, 11.95, -550.91) |
| Built size x × y × z [C] | 184.16 × 27.35 × 197.1 m; middle (x, z) (478.59, -649.46) |
| Built areas [C] | bounding box 36,298 m²; convex hull 22,932 m²; roofed or covered 10,069 m² |
| Maximum practical expansion [C] | within the site radius 200 m: 125,685 m², of which gentle and dry 20,763 m² and still free 20,547 m²; within 150 m: free 7,776 m² |
| Kept-clear circles [M] (no piece or prop: ways in) | (470, -553.1) r 15; (469.4, -535.1) r 15; (468.9, -517.1) r 12 |

### 4.2 Buildings and pieces

362 pieces [M]. By role: platform 12, walkway 75, gate 1, rail 225, deck mat 10, dwelling 11, other 28.

| Model | Role | Count | Kit size x × y × z (m) | Solid size (m) | Top over origin (m) | Foot below origin (m) | Scale | Max top over terrain (m) | Triangles lod0/1/2 |
|---|---|---|---|---|---|---|---|---|---|
| `koro_ga/bamboo_a` | other | 8 | 3.23 × 7.23 × 2.44 | 3.23 × 7.23 × 2.44 | 6.93 | 0.3 | 1 | 15.62 | 216 / 84 |
| `koro_ga/flax_a` | other | 13 | 3.72 × 3.14 × 3.95 | 3.72 × 3.14 × 3.95 | 3.14 | -0 | 1 | 19.3 | 144 / 72 |
| `koro_ga/gate` | gate | 1 | 13.5 × 12.1 × 3.9 | 13.5 × 12.1 × 3.9 | 10.5 | 1.6 | 1 | 10.49 | 326 / 166 / 94 |
| `koro_ga/hut_leaf_a` | dwelling | 6 | 8.35 × 5.06 × 7.42 | 8.35 × 5.06 × 7.42 | 5.06 | -0 | 1 | 14.94 | 464 / 212 / 41 |
| `koro_ga/hut_leaf_b` | dwelling | 3 | 6.76 × 4.1 × 6 | 6.76 × 4.1 × 6 | 4.1 | -0 | 1 | 19 | 464 / 212 / 41 |
| `koro_ga/hut_rib_a` | dwelling | 2 | 5.46 × 2.81 × 5.59 | 5.46 × 2.81 × 5.59 | 2.81 | -0 | 1 | 8.02 | 225 / 69 / 25 |
| `koro_ga/loom_a` | other | 7 | 2.1 × 2.7 × 1.02 | 2.1 × 2.7 × 1.02 | 2.5 | 0.2 | 1 | 16.34 | 100 / 68 |
| `koro_ga/mat_a` | deck mat | 9 | 6.4 × 0 × 7.88 | 6.4 × 0 × 7.88 | 0.05 | -0.05 | 1 | 15.06 | 342 / 30 |
| `koro_ga/mat_b` | deck mat | 1 | 9 × 0 × 11.08 | 9 × 0 × 11.08 | 0.05 | -0.05 | 1 | 6.86 | 342 / 30 |
| `koro_ga/pad_a` | platform | 1 | 44.74 × 16.02 × 44.21 | 44.74 × 16.02 × 44.21 | 0.02 | 16 | 1 | 6.83 | 264 / 124 / 50 |
| `koro_ga/pad_b` | platform | 6 | 30.27 × 16.02 × 30.29 | 30.27 × 16.02 × 30.29 | 0.02 | 16 | 1 | 10.29 | 264 / 124 / 50 |
| `koro_ga/pad_c` | platform | 2 | 24.66 × 16.02 × 24.25 | 24.66 × 16.02 × 24.25 | 0.02 | 16 | 1 | 4.88 | 264 / 124 / 50 |
| `koro_ga/pad_d` | platform | 3 | 19.13 × 16.02 × 19.04 | 19.13 × 16.02 × 19.04 | 0.02 | 16 | 1 | 15.05 | 264 / 124 / 50 |
| `koro_ga/rim_a` | rail | 225 | 3.12 × 0.47 × 0.42 | 3.12 × 0.47 × 0.42 | 0.32 | 0.15 | 1 | 16.75 | 4 / 4 |
| `koro_ga/walk_a` | walkway | 75 | 6.91 × 0.04 × 12.9 | 6.91 × 0.04 × 12.9 | 0.04 | -0 | 1 | 15.63 | 60 / 30 / 2 |

- Kit size and solid size are at scale 1 [M]; for a scaled piece multiply by the scale [C].
- Ga-Koro's "max top over terrain" is measured from the sea floor under the piece. The deck walked on is y 0.6.

### 4.3 Distances between structures [C]

Nearest neighbour of each piece among the pieces of the same role:
- *Clear gap* is between the solid footprints.
- *Centre distance* is between the piece origins.

| Role | Count | Clear gap min / median / max (m) | Centre distance min / median / max (m) |
|---|---|---|---|
| deck mat | 10 | 32.89 / 37.86 / 39.27 | 39.74 / 44.64 / 47.4 |
| dwelling | 11 | 33.51 / 37.99 / 46.66 | 40.65 / 45.44 / 53.79 |
| other | 28 | 10.35 / 12.24 / 21.24 | 13.02 / 15.26 / 24.28 |
| platform | 12 | 5.26 / 8.82 / 23.94 | 37.73 / 41.79 / 51.09 |
| rail | 225 | 0 / 0 / 8.47 | 2.89 / 2.98 / 11.32 |
| walkway | 75 | 0 / 0 / 0 | 4.8 / 5.75 / 6.94 |

### 4.4 Walkable decks (platforms, bridges, walkways, ramps, floors) [M]

| id | Shape | Size | Top y | Rail | Other |
|---|---|---|---|---|---|
| `ga_pad_0` | disc | r 21.75 (Ø 43.5), 1,486.2 m², at (473.6, -669) | 0.6 | yes | over sea 6.21 m deep |
| `ga_pad_1` | disc | r 14.75 (Ø 29.5), 683.5 m², at (472.23, -624.9) | 0.6 | yes | over sea 3.34 m deep |
| `ga_pad_2` | disc | r 14.75 (Ø 29.5), 683.5 m², at (431.45, -650.36) | 0.6 | yes | over sea 9.67 m deep |
| `ga_pad_3` | disc | r 14.75 (Ø 29.5), 683.5 m², at (435.59, -698.15) | 0.6 | yes | over sea 6.13 m deep |
| `ga_pad_4` | disc | r 14.75 (Ø 29.5), 683.5 m², at (471.83, -712.58) | 0.6 | yes | over sea 2.6 m deep |
| `ga_pad_5` | disc | r 14.75 (Ø 29.5), 683.5 m², at (511.19, -691.79) | 0.6 | yes | over sea 3.13 m deep |
| `ga_pad_6` | disc | r 14.75 (Ø 29.5), 683.5 m², at (508.84, -645.06) | 0.6 | yes | over sea 3.44 m deep |
| `ga_pad_7` | disc | r 9.25 (Ø 18.5), 268.8 m², at (396.19, -665.22) | 0.6 | yes | over sea 14.43 m deep |
| `ga_pad_8` | disc | r 11.75 (Ø 23.5), 433.7 m², at (435.16, -735.88) | 0.6 | yes | over sea 2.63 m deep |
| `ga_pad_9` | disc | r 9.25 (Ø 18.5), 268.8 m², at (512.13, -734.17) | 0.6 | yes | over sea 2.6 m deep |
| `ga_pad_10` | disc | r 11.75 (Ø 23.5), 433.7 m², at (558.52, -656.99) | 0.6 | yes | over sea 4.26 m deep |
| `ga_pad_11` | disc | r 9.25 (Ø 18.5), 268.8 m², at (505.54, -596.94) | 0.6 | yes | over sea 2.6 m deep |
| `ga_walk_0_1` | poly | polygon 92.8 m², bounds x 469.26…476.44, z -652.38…-637.3 | 0.6 | yes |  |
| `ga_walk_0_2` | poly | polygon 98.5 m², bounds x 442.81…458.84, z -664.2…-653.65 | 0.6 | yes |  |
| `ga_walk_0_3` | poly | polygon 135.3 m², bounds x 441.69…461.8, z -693.72…-677.55 | 0.6 | yes |  |
| `ga_walk_0_4` | poly | polygon 117.4 m², bounds x 469…476.24, z -703.85…-682.08 | 0.6 | yes |  |
| `ga_walk_0_5` | poly | polygon 118.5 m², bounds x 484.36…504.07, z -688.15…-674.85 | 0.6 | yes |  |
| `ga_walk_0_6` | poly | polygon 114.2 m², bounds x 483.77…502.48, z -662.49…-648.99 | 0.6 | yes |  |
| `ga_walk_1_2` | poly | polygon 191.7 m², bounds x 438.45…467.59, z -646.44…-627.36 | 0.6 | yes |  |
| `ga_walk_1_6` | poly | polygon 138.9 m², bounds x 477.12…499.01, z -641.06…-626.85 | 0.6 | yes |  |
| `ga_walk_1_11` | poly | polygon 169.4 m², bounds x 478.29…501.49, z -620.1…-600.05 | 0.6 | yes |  |
| `ga_walk_2_3` | poly | polygon 165 m², bounds x 429.19…437.6, z -685.97…-659.81 | 0.6 | yes |  |
| `ga_walk_2_7` | poly | polygon 146.9 m², bounds x 399.21…423.29, z -664.81…-652.18 | 0.6 | yes |  |
| `ga_walk_3_4` | poly | polygon 124.4 m², bounds x 441.21…463.19, z -710.17…-699.36 | 0.6 | yes |  |
| `ga_walk_3_7` | poly | polygon 230.5 m², bounds x 400.66…431.34, z -694.96…-668.31 | 0.6 | yes |  |
| `ga_walk_3_8` | poly | polygon 134.6 m², bounds x 431.82…438.87, z -730.41…-707.71 | 0.6 | yes |  |
| `ga_walk_4_5` | poly | polygon 149.7 m², bounds x 476.94…500.77, z -710.48…-696.07 | 0.6 | yes |  |
| `ga_walk_4_8` | poly | polygon 157 m², bounds x 440.39…464.56, z -732.99…-716.33 | 0.6 | yes |  |
| `ga_walk_4_9` | poly | polygon 205.4 m², bounds x 477…509.03, z -733.28…-714.58 | 0.6 | yes |  |
| `ga_walk_5_6` | poly | polygon 158.2 m², bounds x 506.26…513.86, z -685.26…-658.43 | 0.6 | yes |  |
| `ga_walk_5_9` | poly | polygon 164.7 m², bounds x 508.01…515.37, z -727.32…-701.4 | 0.6 | yes |  |
| `ga_walk_6_10` | poly | polygon 217.3 m², bounds x 517.91…552.9, z -657.4…-644.83 | 0.6 | yes |  |
| `ga_walk_6_11` | poly | polygon 216 m², bounds x 503.01…511.23, z -638.56…-601.38 | 0.6 | yes |  |
| `ga_walk_shore` | poly | polygon 382.1 m², bounds x 466.95…475.19, z -618.44…-555.8 | 0.6 | yes |  |

- `rail: yes` keeps bodies on the deck at its edge, an invisible wall.
- `roof` is a ceiling height the camera and bodies keep under.
- `under` marks the underground layer.
- `thick` is the solid depth below the top.

### 4.5 Collision [M]

- 164 obstacles.
- Their footprints cover 232 m² [C].
- The highest obstacle top is y 12.1.
- Obstacles are vertical prisms (`poly` with a `top`), fitted by `tools/matanui/solids.py` to each piece's solid geometry, in the band 0.3–1.8 m over the feet.
- Bodies stop at them and vault the low ones (see the world-scale document §5). No structure obstacle is ever climbed.

### 4.6 Village-specific features

- **Floating platforms** [M] — source: design/mata-nui/scale-reference/kits/kits-ga-le.md (section: pad_a pad_b pad_c pad_d the pad builder)
  - pad a:
    - count: 1
    - radius (m): 22
    - deck radius (m): 21.75
  - pad b:
    - count: 6
    - radius (m): 15
    - deck radius (m): 14.75
  - pad c:
    - count: 2
    - radius (m): 12
    - deck radius (m): 11.75
  - pad d:
    - count: 3
    - radius (m): 9.5
    - deck radius (m): 9.25
  - deck top (y): 0.6
  - edge thickness (m): 0.42
  - stem depth (m): 16
  - moving: no
  - note: the pads are the lily pads: there is no separate lily-pad model
- **Lily pads** [M]: see floating_platforms (pad_a..pad_d are the lily pads)
- **Huts** [M] — source: design/mata-nui/scale-reference/kits/kits-ga-le.md
  - hut leaf a:
    - count: 6
    - across (m): 8.4
    - height (m): 5.06
    - open arch width (m): 7.89
  - hut leaf b:
    - count: 3
    - across (m): 6.8
    - height (m): 4.1
  - hut rib a:
    - count: 2
    - across (m): 5.2
    - height (m): 2.81
    - painted door (m): 1.9 × 2.45
- **Walkways** [M] — source: design/mata-nui/scale-reference/kits/kits-ga-le.md (section: walk_a ga)
  - model: walk_a
  - count: 75
  - leaf (m): 6.9 × 12.9
  - leaf pitch (m): 7
  - deck polys: 23
  - rails: no
  - deck top (y): 0.6
  - note: decks have rail: true (bodies stay on them); the leaves themselves have no rail models
- **Pad rims** [M]
  - model: rim_a
  - count: 225
  - height (m): 0.47
- **Bridges** [M]: ABSENT as separate models: the leaf walkways join the pads
- **Docks** [M]
  - deck: ga_walk_shore
  - area (m²): 382.1
  - note: the shore walkway is the landing; no dock model
- **Gate** [M] — source: design/mata-nui/scale-reference/kits/kits-ga-le.md (section: gate)
  - model: koro_ga/gate
  - size (m): 13.5 × 3.9
  - top (m): 10.5
  - clear width (m): 6.06 – 7
  - clear height under lintel (m): 8.6
  - clear height under grille (m): 6.85
- **Water depth under pads (m)** [C]: 6.21, 3.34, 9.67, 6.13, 2.6, 3.13, 3.44, 14.43, 2.63, 2.6, 4.26, 2.6
  - note: sea level 0 minus the terrain under each pad's middle (order: ga_pad_0..11)
- **Walls** [M]: ABSENT: no perimeter wall
- **Towers** [M]: ABSENT
- **Stairs** [M]: ABSENT
- **Entrances** [M]
  - count: 1
  - way: the shore walkway from the south (bearing 181.8 deg) through the gate

### 4.7 Reference pictures

Orthographic views. Each carries a 1 m grid, 10 m and 50 m lines with world coordinates, a compass, a scale bar with marks at 3, 5, 10, 25 and 50 m, the walkable decks, the planned ground and the built extent, plus scale objects that are NOT in the game: Toaku, Dreadnought and villager capsules, and banded poles 3, 5, 10, 25 and 50 m tall.

| View | File | Pixels | Metres per pixel |
|---|---|---|---|
| top | `scale-reference/ga_koro/ga_koro_top.jpg` | 2,400 × 2,546 | 0.0884 |
| front | `scale-reference/ga_koro/ga_koro_front.jpg` | 2,400 × 458 | 0.0884 |
| side | `scale-reference/ga_koro/ga_koro_side.jpg` | 2,400 × 431 | 0.0938 |
| iso | `scale-reference/ga_koro/ga_koro_iso.jpg` | 2,400 × 1,632 | 0.1172 |
| detail | `scale-reference/ga_koro/ga_koro_detail.jpg` | 2,000 × 1,400 | 0.03 |

In-game pictures, captured in the running game:
- Toaku, Dreadnought, and both together, beside `koro_ga/hut_leaf_a`.
- The building is 5.06 m tall, at (464.53, 0.6, -620.45).
- Each picture has a 10 m ruler at the figures' depth, height brackets and 3 m axes.
- Camera at (465.47, 3.1, -644.29), looking at (462.41, 3.8, -622.71), FOV 50°.
- Desktop SwiftShader stats for the "both" picture: 243 draw calls, 395,438 triangles.

- toaku: `scale-reference/ga_koro/ga_koro_ingame_toaku.jpg`
- dreadnought: `scale-reference/ga_koro/ga_koro_ingame_dreadnought.jpg`
- both: `scale-reference/ga_koro/ga_koro_ingame_both.jpg`

## 5. Le-Koro

The tree village over the Fau marsh, rebuilt in 0.44.0. Le-Koro stands on nine giant jungle trees: one great tree and eight carriers, each modelled after the Quaternius MegaKit, with buttressed trunks and open, clumped crowns. Seven platforms are joined by rope-and-wood bridges, and no two of them are at the same height. A spiral stair winds round the great tree. It stops 9 m above the marsh, and you reach its first landing by climbing the great tree's strangler roots. An open-top lift pod, big enough for the Dreadnought, waits at the foot of the plaza. It is static for now (§5.6, Lift).

### 5.1 Location, size and ground

| Item | Value |
|---|---|
| Centre (x, z) [M] | (-213.1, 1,041.9); recorded ground y 4.69 |
| Structure site `le_koro` [M] | middle (-213.1, 1,041.9), radius 110 m, way-out direction (-0.03, -1) = bearing 358.4° |
| Planned ground [M] | 220 × 220 m ellipse, long axis (1, 0) = bearing 90° |
| Planned area [C] | ellipse 38,012 m²; rectangle 48,400 m²; by samples 38,034 m² (4,226 samples of 9 m²) |
| Terrain at the centre [M] | y 4.7; dry |
| Terrain inside the planned ground [C] | y 0.2 – 20.22 (mean 4.51, range 20.02); slope p50 0.053, p90 0.473; fluid share none 0.568, water 0.432 |
| Built min / max (x, y, z) [C] | (-282.72, -0.62, 974.91) / (-138.37, 74.93, 1,111.85) |
| Built size x × y × z [C] | 144.35 × 75.55 × 136.94 m; middle (x, z) (-210.55, 1,043.38) |
| Built areas [C] | bounding box 19,767 m²; convex hull 15,407 m²; roofed or covered 12,943 m² |
| Maximum practical expansion [C] | within the site radius 110 m: 38,034 m², of which gentle and dry 17,181 m² and still free 7,758 m²; within 165 m: free 12,654 m² |
| Kept-clear circles [M] (no piece or prop: ways in) | (-266.6, 1,039.1) r 12 |

### 5.1a Storeys [M]

| Storey | Deck id | Top y | Over the ground (m) | Carried by | On it |
|---|---|---|---|---|---|
| Climb landing | `le_landing` | 13.89 | 9.0 | the great tree (strangler roots) | the stair's foot |
| Lower | `le_lower` | 17.59 | ≈ 13 | giant_lk_tree_a, and the stair | `le_hut3`, door toward the stair |
| Lower 2 | `le_lower_2` | 19.59 | ≈ 15 | giant_lk_tree_b | `le_hut` |
| Hut deck 7 | `le_deck_7` | 25.62 | ≈ 21 | giant_lk_tree_b | `le_hut` |
| Hut deck 5 | `le_deck_5` | 26.67 | ≈ 22 | giant_lk_tree_b | `le_hut` |
| Plaza | `le_plaza` | 28.69 | 24.0 | three giant_lk_tree_a and the stair | Suva drums (8 m from the Suva; the drummers' place behind them kept clear), 6 lanterns, 2 huts hung under it |
| Hut deck 3 | `le_deck_3` | 31.83 | ≈ 27 | giant_lk_tree_b | `le_hut3` |
| Upper | `le_upper` | 37.94 | ≈ 33 | the great tree | Turaga Matau's house, the Gukko perch |
| Lift floor (parked) | `le_lift` | 5.15 | 0.45 | the pod, on the marsh floor | — |

Every walkable platform top is distinct. The smallest step between two of them is 1.05 m (25.62 → 26.67).

### 5.2 Buildings and pieces

185 pieces [M] plus 9 trees from the flora set. Every piece is a landmark in `production/landmarks/candidates/le_*`. It is baked by `tools/landmarks/village_le.py` with 1024 textures (small props 256–512) and instanced as copies, with three LODs.

| Model | Count | Role | Notes |
|---|---|---|---|
| `giant_lk_great` (flora) | 1 | tree | 71.2 m tall, trunk radius 3.8 m, a 38° climb gap of strangler roots. Tris 14,131 / 5,495 / 1,224, impostor 6 |
| `giant_lk_tree_a` (flora) | 4 | tree | trunk radius 2.8 m. Tris 12,110 / 5,056 / 1,228, impostor 6 |
| `giant_lk_tree_b` (flora) | 4 | tree | trunk radius 2.5 m. Tris 11,488 / 4,732 / 1,199, impostor 6 |
| `lm/le_deck` | 6 | platform | round deck of 7.5 m radius on braces, scaled r/7.5 (the upper deck 1.2) |
| `lm/le_sector`, `lm/le_sector_b` | 5 + 3 | platform | the plaza's eight 45° sectors |
| `lm/le_stair` | 13 | stair | a quarter turn each, radius 3.9–6.5 m, rise 1.85 m |
| `lm/le_stair_rail` | 21 | rail | eighths of a turn, left out where a deck meets the stair |
| `lm/le_climb` | 1 | climb | strangler-root pillar 4 × 2.6 × 9 m with its landing, the owner's vine hanging over its climbable face |
| `lm/le_bridge_s`, `lm/le_bridge_l` | 2 + 2 | bridge | 11 m / 17 m, sag 0.4 / 0.6 m, rise 2 / 3 m, scaled 0.85–1.18 |
| `lm/le_hut`, `lm/le_hut3` | 3 + 2 | dwelling | gourd huts of ribbed withies. An arched doorway (1.5 × 2.45 m on `le_hut`) with a withy frame and a rolled mat, and round windows with withy rims. Doorways and windows are blind black recesses 0.6 m and 0.4 m deep, as at Po-Koro and Ta-Koro, not ways in. A thatch of the owner's banana leaves is draped over the crown and kept clear of the doorway and windows. Every door faces a deck edge or a bridge. Tris (LOD0) `le_hut` 8.6k, `le_hut3` 11.8k |
| `lm/le_hut_hang` | 2 | dwelling | hung under the plaza; a blind arched doorway over a ledge |
| `lm/le_matau` | 1 | dwelling | Turaga Matau's house: three gourds with blind doorways (2.0 × 2.9 m) and windows. The Mahiki (owner's model, thing:5357876), 1.6 m tall and carved in dark hardwood, sits on a pale timber boss over the door, with the leaf thatch kept below it. Tris 19.8k / 8.3k / 3.2k |
| `lm/le_perch` | 1 | other | Gukko perch on the upper deck |
| `lm/le_lift`, `lm/le_gantry` | 1 + 1 | lift | open-top pod and its winch gantry on the plaza rim |
| `lm/le_rail` | 98 | rail | rope rail lengths of about 3 m along the deck rims |
| `lm/le_lantern` | 14 | other | Where light is wanted: at the head of every bridge and of the stair (in front of each hut, whose door faces its bridge), beside the lift's wheel, beside Matau's door and at one end of the drums. Each keeps 0.7 m clear of huts, trunks and props and 1.55 m clear of every walk (09_structures.py logs each one's clearance) |
| `lm/le_vines` | 10 | other | under the deck rims: three strands of the owner's vine (vine_3d_model_free, CC BY 4.0), 6.6k tris |
| `lm/le_drums` | 1 | other | Suva drums |

The old `koro_le/*` kit (deck_a, ramp_a, walk_a, tree_*) is no longer placed.

The owner's leaf and vine models (big_banana_leaf by sv1nks and vine_3d_model_free by iGauravRajput, both CC BY 4.0, credited in README and ASSET_REGISTRY) keep their own textures and UVs (`image_maps` in village_le.py), saved at 512–1024 and not baked. The two-sided vine leaves get a reversed copy of their faces.

### 5.3 Bridges [M]

| Deck id | Piece | From → to | Rise (m) | Width (m) |
|---|---|---|---|---|
| `le_bridge_3` | bridge_l | plaza 28.69 → hut deck 3 31.83 | +3.14 | 2.10 |
| `le_bridge_5` | bridge_s | plaza 28.69 → hut deck 5 26.67 | −2.02 | 2.02 |
| `le_bridge_7` | bridge_l | plaza 28.69 → hut deck 7 25.62 | −3.07 | 2.04 |
| `le_bridge_lower` | bridge_s | lower 17.59 → lower 2 19.59 | +2.00 | 2.00 |

Each bridge deck is a 7-point path that follows the plank sag and the rise, with a rope rail and thickness 0.3 m. A bridge's piece scale is the gap divided by its length, and its rise is scaled the same way.

### 5.4 Walkable decks [M]

| id | Shape | Size | Top y | Rail | Other |
|---|---|---|---|---|---|
| `le_landing` | box | 5 × 3.1 m | 13.89 | yes | thick 0.4. Reached from the climb |
| `le_stair` | path | 3 m wide, 40 points every 30° at radius 5.2 | 13.89 → 37.94 | yes | thick 0.4. Overlaps the decks it meets |
| `le_plaza` | disc | r 15.95 at (-213.1, 1,041.9) | 28.69 | yes | thick 0.8 |
| `le_lower` | disc | r 7.45 at (-249.8, 1,041.9) | 17.59 | yes | thick 0.8 |
| `le_lower_2` | disc | r 7.45 at (-258.69, 1,017.47) | 19.59 | yes | thick 0.8 |
| `le_deck_3` | disc | r 7.45 at (-183.89, 1,071.11) | 31.83 | yes | thick 0.8 |
| `le_deck_5` | disc | r 7.45 at (-188.62, 1,017.42) | 26.67 | yes | thick 0.8 |
| `le_deck_7` | disc | r 7.45 at (-242.0, 1,013.0) | 25.62 | yes | thick 0.8 |
| `le_upper` | disc | r 8.95 at (-241.26, 1,029.97) | 37.94 | yes | thick 0.8 |
| `le_lift` | disc | r 3.7 at (-227.24, 1,056.04) | 5.15 | no | the pod floor |
| bridges | path | see §5.3 | — | yes | thick 0.3 |

Rails are left open where a bridge, the stair or the stair's landing meets a deck: the merged gaps in `09_structures.py` `le_koro()`.

### 5.5 Collision [M]

- 40 structure obstacles: hut circles per gourd (with their foot at the deck top), lantern circles, the drums box, the gantry leg, the climb's foot, and the lift pod's wall boxes. The pod walls leave the entry open.
- The trees are not pieces. Their trunk circles (the great tree's r 3.95 from the ground to above the upper deck) are kept as laid out. The flora colliders follow the buttresses up to 4.5 m above the seat.
- The climb is a traversal block (`routesData.js`, `le_climb`, `look: 'site'`). It registers a climb face `le_climb:face` and a ledge at the landing.

### 5.6 Village-specific features

- **Way up**: from the marsh, climb the great tree's strangler roots (9 m, `le_climb:face`). That brings you to the stair's landing at y 13.89. From there the stair climbs 13 quarter turns (24.05 m) round the great tree. It passes the lower deck (17.59), the plaza (28.69) and ends at the upper deck (37.94). The walk checks are `le_stair_plaza`, `le_stair_lower` and `le_stair_upper`.
- **Lift (static, design for later)**: the pod is an open-top cage, r 3.7 m inside and wide enough for the Dreadnought (5.2 m), parked on the marsh floor at (-227.24, 1,056.04), floor y 5.15. The gantry on the plaza rim at bearing a_g + 45° is its dock (y 28.69). The site note carries `lift: {pod, floor, dock, yaw}`. To make it work later:
  - an interaction trigger on the pod floor and at the dock;
  - each frame, move the `le_lift` deck's `top` between `floor` and `dock` (about 8 s, eased), and move the pod's landmark instance matrix with it;
  - carry the bodies whose ground is `le_lift` by the same dy;
  - the wall boxes move with it, so their `y0` and `top` are offset by the same dy;
  - no gate and no gap in the plaza's rail: a railed edge holds only a body walking into it, and one in a jump 1 m over the deck clears it (ground.js `railClear`). Riders jump the pod's 0.9 m wall onto the plaza at the dock, and anyone may jump off a platform anywhere.
- **HLOD**: none yet. Each piece has three LODs (LOD2 at 128 textures), the small pieces stop drawing past `far` (140–200 m), and the trees use impostors at distance.
- **Dropped**: the crow's nest from the earlier plan.
- **Walls / gate**: none. The ways in are the climb and the lift.

### 5.7 Reference pictures

> These pictures show the layout before 0.44.0 and are kept until they are retaken. The in-game evidence for the rebuild is in `production/qa/evidence/le-koro-0.44/`.

Orthographic views. Each carries a 1 m grid, 10 m and 50 m lines with world coordinates, a compass, a scale bar with marks at 3, 5, 10, 25 and 50 m, the walkable decks, the planned ground and the built extent, plus scale objects that are NOT in the game: Toaku, Dreadnought and villager capsules, and banded poles 3, 5, 10, 25 and 50 m tall.

| View | File | Pixels | Metres per pixel |
|---|---|---|---|
| top | `scale-reference/le_koro/le_koro_top.jpg` | 2,400 × 2,297 | 0.0718 |
| front | `scale-reference/le_koro/le_koro_front.jpg` | 2,400 × 1,191 | 0.0718 |
| side | `scale-reference/le_koro/le_koro_side.jpg` | 2,400 × 1,245 | 0.0687 |
| iso | `scale-reference/le_koro/le_koro_iso.jpg` | 2,400 × 1,632 | 0.0898 |
| detail | `scale-reference/le_koro/le_koro_detail.jpg` | 2,000 × 1,400 | 0.03 |

In-game pictures, captured in the running game:
- Toaku, Dreadnought, and both together, beside `koro_le/hut_a`.
- The building is 8.9 m tall, at (-190.89, 28.69, 1,007.74).
- Each picture has a 10 m ruler at the figures' depth, height brackets and 3 m axes.
- Camera at (-169.07, 31.19, 1,014), looking at (-189.94, 31.89, 1,010), FOV 50°.
- Desktop SwiftShader stats for the "both" picture: 231 draw calls, 582,303 triangles.

- toaku: `scale-reference/le_koro/le_koro_ingame_toaku.jpg`
- dreadnought: `scale-reference/le_koro/le_koro_ingame_dreadnought.jpg`
- both: `scale-reference/le_koro/le_koro_ingame_both.jpg`

## 6. Po-Koro

The desert village on a level sandstone plateau (40.1–42.8 m). A ring of rock pinnacles stands in place of a wall, with a gap to the east. Inside are 42 domed stone dwellings, terraces with steps, a kerbed Koli field and banners.

### 6.1 Location, size and ground

| Item | Value |
|---|---|
| Centre (x, z) [M] | (-133.2, -1,346.8); recorded ground y 41.29 |
| Structure site `po_koro` [M] | middle (-133.2, -1,346.8), radius 190 m, way-out direction (1, 0.08) = bearing 94.7° |
| Planned ground [M] | 250 × 200 m ellipse, long axis (1, 0) = bearing 90° |
| Planned area [C] | ellipse 39,269 m²; rectangle 50,000 m²; by samples 39,249 m² (4,361 samples of 9 m²) |
| Terrain at the centre [M] | y 41.3; dry |
| Terrain inside the planned ground [C] | y 40.08 – 42.76 (mean 41.38, range 2.68); slope p50 0.014, p90 0.024; fluid share none 1 |
| Built min / max (x, y, z) [C] | (-266.99, 36.57, -1,456.71) / (-1.23, 73.94, -1,238.43) |
| Built size x × y × z [C] | 265.76 × 37.37 × 218.28 m; middle (x, z) (-134.11, -1,347.57) |
| Built areas [C] | bounding box 58,010 m²; convex hull 44,716 m²; roofed or covered 10,466 m² |
| Maximum practical expansion [C] | within the site radius 190 m: 113,391 m², of which gentle and dry 58,779 m² and still free 48,177 m²; within 187.5 m: free 47,925 m² |
| Kept-clear circles [M] (no piece or prop: ways in) | (-15.8, -1,337.2) r 14; (2.1, -1,335.7) r 14; (20, -1,334.2) r 14 |

### 6.2 Buildings and pieces

250 pieces [M]. By role: perimeter 166, banner 8, terrace 6, kerb 28, dwelling 42.

| Model | Role | Count | Kit size x × y × z (m) | Solid size (m) | Top over origin (m) | Foot below origin (m) | Scale | Max top over terrain (m) | Triangles lod0/1/2 |
|---|---|---|---|---|---|---|---|---|---|
| `koro_po/dome_a` | dwelling | 2 | 10.44 × 5.11 × 10.28 | 10.44 × 5.11 × 10.28 | 3.51 | 1.6 | 1 | 3.52 | 349 / 137 / 62 |
| `koro_po/dome_b` | dwelling | 19 | 8.12 × 4.33 × 8 | 8.12 × 4.33 × 8 | 2.73 | 1.6 | 1 | 2.74 | 333 / 133 / 62 |
| `koro_po/dome_c` | dwelling | 14 | 5.8 × 4.1 × 5.71 | 5.8 × 4.1 × 5.71 | 2.5 | 1.6 | 1 | 2.51 | 285 / 121 / 62 |
| `koro_po/dome_stack_a` | dwelling | 7 | 9.75 × 5.15 × 7.77 | 9.75 × 5.15 × 7.77 | 3.55 | 1.6 | 1 | 3.55 | 693 / 277 / 123 |
| `koro_po/kerb_a` | kerb | 28 | 3.06 × 0.79 × 0.6 | 3.06 × 0.79 × 0.6 | 0.39 | 0.4 | 1 | 0.4 | 40 / 30 |
| `koro_po/pennant_a` | banner | 4 | 1.97 × 6.8 × 0.42 | 1.97 × 6.8 × 0.42 | 6.2 | 0.6 | 1 | 6.21 | 28 / 20 |
| `koro_po/pennant_b` | banner | 4 | 1.97 × 6.8 × 0.42 | 1.97 × 6.8 × 0.42 | 6.2 | 0.6 | 1 | 6.2 | 28 / 20 |
| `koro_po/pinnacle_a` | perimeter | 21 | 14.39 × 26.5 × 14.66 | 14.39 × 26.5 × 14.66 | 24 | 2.5 | 0.726 – 1.321 | 31.71 | 147 / 91 / 56 |
| `koro_po/pinnacle_b` | perimeter | 18 | 9.86 × 20.5 × 9.94 | 9.86 × 20.5 × 9.94 | 18 | 2.5 | 0.735 – 1.343 | 24.17 | 147 / 91 / 56 |
| `koro_po/pinnacle_c` | perimeter | 45 | 8.48 × 15.5 × 6.93 | 8.48 × 15.5 × 6.93 | 13 | 2.5 | 0.727 – 1.448 | 18.83 | 147 / 91 / 56 |
| `koro_po/rock_a` | perimeter | 82 | 8.04 × 6.59 × 7.02 | 8.04 × 6.59 × 7.02 | 5.09 | 1.5 | 0.515 – 1.492 | 7.59 | 16 / 13 / 10 |
| `koro_po/terrace_a` | terrace | 6 | 12 × 3.95 × 6.25 | 12 × 3.95 × 6.25 | 2.75 | 1.2 | 1 | 2.76 | 50 / 50 / 10 |

- Kit size and solid size are at scale 1 [M]; for a scaled piece multiply by the scale [C].

### 6.3 Distances between structures [C]

Nearest neighbour of each piece among the pieces of the same role:
- *Clear gap* is between the solid footprints.
- *Centre distance* is between the piece origins.

| Role | Count | Clear gap min / median / max (m) | Centre distance min / median / max (m) |
|---|---|---|---|
| banner | 8 | 7.29 / 32.6 / 33.97 | 9.2 / 33.99 / 35.48 |
| dwelling | 42 | 4.49 / 8.36 / 20.04 | 10.68 / 15.85 / 28.06 |
| kerb | 28 | 1.7 / 5.15 / 5.4 | 3.64 / 5.75 / 6 |
| perimeter | 166 | 0 / 0 / 2.37 | 2.19 / 4.39 / 12.14 |
| terrace | 6 | 0 / 0 / 0 | 12 / 12 / 12 |

### 6.4 Walkable decks (platforms, bridges, walkways, ramps, floors) [M]

None: everything is walked on the terrain.

### 6.5 Collision [M]

- 1,382 obstacles.
- Their footprints cover 8,086 m² [C].
- The highest obstacle top is y 71.3.
- Obstacles are vertical prisms (`poly` with a `top`), fitted by `tools/matanui/solids.py` to each piece's solid geometry, in the band 0.3–1.8 m over the feet.
- Bodies stop at them and vault the low ones (see the world-scale document §5). No structure obstacle is ever climbed.

### 6.6 Village-specific features

- **Perimeter** [M] — source: design/mata-nui/scale-reference/kits/kits-po-ko.md (section: pinnacle_a pinnacle_b pinnacle_c the ring of rock)
  - pinnacle a:
    - count: 21
    - top (m): 24
    - scale: 0.73 – 1.32
  - pinnacle b:
    - count: 18
    - top (m): 18
    - scale: 0.73 – 1.34
  - pinnacle c:
    - count: 45
    - top (m): 13
    - scale: 0.73 – 1.45
  - rock a:
    - count: 82
    - top (m): 5.09
    - scale: 0.52 – 1.49
  - note: a ring of rock pinnacles, no built wall
- **Stone buildings** [M] — source: design/mata-nui/scale-reference/kits/kits-po-ko.md (section: dome_a dome_b dome_c huts)
  - dome a:
    - count: 2
    - body diameter (m): 9
    - kit solid (m): 10.44 × 10.28
    - height (m): 3.51
    - door (m): 1.52 × 2.3
  - dome b:
    - count: 19
    - body diameter (m): 7
    - kit solid (m): 8.12 × 8
    - height (m): 2.73
    - door (m): 1.3 × 1.97
  - dome c:
    - count: 14
    - body diameter (m): 5
    - kit solid (m): 5.8 × 5.71
    - height (m): 2.5
    - door (m): 1.19 × 1.8
  - dome stack a:
    - count: 7
    - kit solid (m): 9.75 × 7.77
    - height (m): 3.55
  - interiors: ABSENT
  - foot buried (m): 1.6
- **Terraces** [M] — source: design/mata-nui/scale-reference/kits/kits-po-ko.md (section: terrace_a)
  - model: terrace_a
  - count: 6
  - size (m): 12 × 6.25
  - height (m): 2.75
  - steps: 5
  - step (m): 0.55 × 1.25
- **Koli field kerb** [M]
  - model: kerb_a
  - count: 28
  - length (m): 3.06
  - height (m): 0.39
- **Banners** [M]
  - count: 8
  - height (m): 6.2
- **Gates** [M]: ABSENT: the way in is a gap in the ring of rock (bearing 94.7 deg, east)
- **Pathways** [M]: ABSENT as models: open sand between the domes (clear gap min 4.49, median 8.36 m)
- **Cliffs** [M]: the pinnacle ring; the plateau inside is 40.1-42.8 m (range 2.7 m)

### 6.7 Reference pictures

Orthographic views. Each carries a 1 m grid, 10 m and 50 m lines with world coordinates, a compass, a scale bar with marks at 3, 5, 10, 25 and 50 m, the walkable decks, the planned ground and the built extent, plus scale objects that are NOT in the game: Toaku, Dreadnought and villager capsules, and banded poles 3, 5, 10, 25 and 50 m tall.

| View | File | Pixels | Metres per pixel |
|---|---|---|---|
| top | `scale-reference/po_koro/po_koro_top.jpg` | 2,400 × 2,012 | 0.1224 |
| front | `scale-reference/po_koro/po_koro_front.jpg` | 2,400 × 692 | 0.1224 |
| side | `scale-reference/po_koro/po_koro_side.jpg` | 2,400 × 825 | 0.1026 |
| iso | `scale-reference/po_koro/po_koro_iso.jpg` | 2,400 × 1,632 | 0.153 |
| detail | `scale-reference/po_koro/po_koro_detail.jpg` | 2,000 × 1,400 | 0.03 |

In-game pictures, captured in the running game:
- Toaku, Dreadnought, and both together, beside `koro_po/dome_stack_a`.
- The building is 3.55 m tall, at (-125.11, 40.92, -1,369.65).
- Each picture has a 10 m ruler at the figures' depth, height brackets and 3 m axes.
- Camera at (-150.29, 43.42, -1,362.75), looking at (-128.51, 44.12, -1,370.15), FOV 50°.
- Desktop SwiftShader stats for the "both" picture: 122 draw calls, 172,947 triangles.

- toaku: `scale-reference/po_koro/po_koro_ingame_toaku.jpg`
- dreadnought: `scale-reference/po_koro/po_koro_ingame_dreadnought.jpg`
- both: `scale-reference/po_koro/po_koro_ingame_both.jpg`

## 7. Ko-Koro

The ice village on a snow plateau at about 139 m. A ring of ice slabs encloses huts, towers and spires. A sanctum hall stands on a terrace reached by two stair flights. The front way is a gap in the slabs (158.6°); the back way is an ice vault (354.2°).

### 7.1 Location, size and ground

| Item | Value |
|---|---|
| Centre (x, z) [M] | (-843.6, 0); recorded ground y 138.83 |
| Structure site `ko_koro` [M] | middle (-843.6, 0), radius 150 m, way-out direction (0.36, 0.93) = bearing 158.6° |
| Planned ground [M] | 180 × 150 m ellipse, long axis (1, 0) = bearing 90° |
| Planned area [C] | ellipse 21,205 m²; rectangle 27,000 m²; by samples 21,150 m² (2,350 samples of 9 m²) |
| Terrain at the centre [M] | y 138.83; dry |
| Terrain inside the planned ground [C] | y 137.22 – 140.1 (mean 138.47, range 2.88); slope p50 0.021, p90 0.04; fluid share none 1 |
| Built min / max (x, y, z) [C] | (-940, 133.9, -83.65) / (-746.84, 175.39, 85.12) |
| Built size x × y × z [C] | 193.16 × 41.49 × 168.77 m; middle (x, z) (-843.42, 0.73) |
| Built areas [C] | bounding box 32,600 m²; convex hull 25,000 m²; roofed or covered 7,313 m² |
| Maximum practical expansion [C] | within the site radius 150 m: 70,578 m², of which gentle and dry 45,486 m² and still free 38,295 m²; within 135 m: free 35,361 m² |
| Kept-clear circles [M] (no piece or prop: ways in) | (-817.1, 67.5) r 14; (-810.6, 84.3) r 14; (-804, 101.1) r 14; (-851.2, -77.7) r 10; (-852.2, -91.7) r 10 |

### 7.2 Buildings and pieces

102 pieces [M]. By role: perimeter 54, ice spire 11, gate 1, sanctum terrace 1, stair 2, sanctum 1, tower 6, dwelling 18, ice shard 8.

| Model | Role | Count | Kit size x × y × z (m) | Solid size (m) | Top over origin (m) | Foot below origin (m) | Scale | Max top over terrain (m) | Triangles lod0/1/2 |
|---|---|---|---|---|---|---|---|---|---|
| `koro_ko/hall_a` | sanctum | 1 | 20 × 11 × 10.05 | 20 × 11 × 10.05 | 10.5 | 0.5 | 1 | 13.51 | 218 / 128 / 75 |
| `koro_ko/hut_a` | dwelling | 4 | 7 × 6.02 × 5.65 | 7 × 6.02 × 5.65 | 4.82 | 1.2 | 1 | 4.83 | 156 / 94 / 59 |
| `koro_ko/hut_b` | dwelling | 7 | 5.6 × 5.62 × 5.05 | 5.6 × 5.62 × 5.05 | 4.42 | 1.2 | 1 | 4.43 | 156 / 94 / 59 |
| `koro_ko/hut_c` | dwelling | 7 | 4.6 × 5.22 × 4.25 | 4.6 × 5.22 × 4.25 | 4.02 | 1.2 | 1 | 4.02 | 156 / 94 / 59 |
| `koro_ko/shard_a` | ice shard | 8 | 2.66 × 4.7 × 1.58 | 2.66 × 4.7 × 1.58 | 4.1 | 0.6 | 1 | 4.1 | 12 / 8 |
| `koro_ko/slab_a` | perimeter | 18 | 20.4 × 26 × 7.26 | 20.4 × 26 × 7.26 | 24 | 2 | 0.96 – 1.531 | 36.74 | 196 / 82 / 38 |
| `koro_ko/slab_b` | perimeter | 23 | 13.94 × 20 × 5.39 | 13.94 × 20 × 5.39 | 18 | 2 | 0.94 – 1.586 | 28.54 | 196 / 82 / 38 |
| `koro_ko/slab_c` | perimeter | 13 | 10.02 × 15 × 3.96 | 10.02 × 15 × 3.96 | 13 | 2 | 0.86 – 1.252 | 16.28 | 196 / 82 / 38 |
| `koro_ko/spire_a` | ice spire | 11 | 7.59 × 15.5 × 6.05 | 7.59 × 15.5 × 6.05 | 14 | 1.5 | 0.576 – 1.25 | 17.51 | 20 / 16 / 8 |
| `koro_ko/stair_a` | stair | 2 | 10 × 4.3 × 5 | 10 × 4.3 × 5 | 1.5 | 2.8 | 1 | 2.92 | 60 / 30 / 10 |
| `koro_ko/terrace_a` | sanctum terrace | 1 | 30 × 4.5 × 20 | 30 × 4.5 × 20 | 3 | 1.5 | 1 | 3 | 46 / 34 / 22 |
| `koro_ko/tower_a` | tower | 3 | 4.8 × 18 × 4.8 | 4.8 × 18 × 4.8 | 17 | 1 | 0.85 – 1.15 | 22.58 | 124 / 66 / 30 |
| `koro_ko/tower_b` | tower | 3 | 3.76 × 13 × 3.76 | 3.76 × 13 × 3.76 | 12 | 1 | 0.85 – 1.1 | 16.19 | 124 / 66 / 30 |
| `koro_ko/vault_a` | gate | 1 | 10.9 × 11.3 × 9 | 10.9 × 11.3 × 9 | 9.7 | 1.6 | 1 | 9.7 | 80 / 64 / 48 |

- Kit size and solid size are at scale 1 [M]; for a scaled piece multiply by the scale [C].

### 7.3 Distances between structures [C]

Nearest neighbour of each piece among the pieces of the same role:
- *Clear gap* is between the solid footprints.
- *Centre distance* is between the piece origins.

| Role | Count | Clear gap min / median / max (m) | Centre distance min / median / max (m) |
|---|---|---|---|
| dwelling | 18 | 5.86 / 8.57 / 17.01 | 11.52 / 15 / 23.02 |
| ice shard | 8 | 23.66 / 32.39 / 39.29 | 25.23 / 33.82 / 42.12 |
| ice spire | 11 | 3.2 / 11.54 / 91.22 | 10.07 / 19.57 / 96.89 |
| perimeter | 54 | 0 / 0 / 1.9 | 5.74 / 8.09 / 15.51 |
| stair | 2 | 0 / 0 / 0 | 5 / 5 / 5 |
| tower | 6 | 0.75 / 0.76 / 2.97 | 5.18 / 5.38 / 7 |

### 7.4 Walkable decks (platforms, bridges, walkways, ramps, floors) [M]

| id | Shape | Size | Top y | Rail | Other |
|---|---|---|---|---|---|
| `ko_terrace` | box | 30 × 20 m, 600 m², at (-880.7, -43.61), yaw -2.4366 | 140.77 | yes | terrain below y 137.77 |
| `ko_stair_0` | box | 10 × 5 m, 50 m², at (-869.36, -30.28), yaw -2.4366 | 137.77 | yes | terrain below y 137.91 |
| `ko_stair_1` | box | 10 × 5 m, 50 m², at (-872.6, -34.09), yaw -2.4366 | 139.27 | yes | terrain below y 137.85 |

- `rail: yes` keeps bodies on the deck at its edge, an invisible wall.
- `roof` is a ceiling height the camera and bodies keep under.
- `under` marks the underground layer.
- `thick` is the solid depth below the top.

### 7.5 Collision [M]

- 889 obstacles.
- Their footprints cover 2,484 m² [C].
- The highest obstacle top is y 175.4.
- Obstacles are vertical prisms (`poly` with a `top`), fitted by `tools/matanui/solids.py` to each piece's solid geometry, in the band 0.3–1.8 m over the feet.
- Bodies stop at them and vault the low ones (see the world-scale document §5). No structure obstacle is ever climbed.

### 7.6 Village-specific features

- **Perimeter** [M] — source: design/mata-nui/scale-reference/kits/kits-po-ko.md (section: slab_a slab_b slab_c ice sheets of the enclosure)
  - slab a:
    - count: 18
    - width (m): 20.4
    - top (m): 24
    - scale: 0.96 – 1.53
  - slab b:
    - count: 23
    - width (m): 13.94
    - top (m): 18
    - scale: 0.94 – 1.59
  - slab c:
    - count: 13
    - width (m): 10.02
    - top (m): 13
    - scale: 0.86 – 1.25
- **Ice formations** [M]
  - spire a:
    - count: 11
    - top (m): 14
    - scale: 0.58 – 1.25
  - shard a:
    - count: 8
    - top (m): 4.1
- **Towers** [M]
  - tower a:
    - count: 3
    - footprint (m): 4.8
    - top (m): 17
    - scale: 0.85 – 1.15
  - tower b:
    - count: 3
    - footprint (m): 3.76
    - top (m): 12
    - scale: 0.85 – 1.1
- **Huts** [M] — source: design/mata-nui/scale-reference/kits/kits-po-ko.md (section: hut_a hut_b hut_c ice huts)
  - hut a:
    - count: 4
    - size (m): 7 × 5.6
    - wall (m): 3.9
    - top (m): 4.82
  - hut b:
    - count: 7
    - size (m): 5.6 × 5
    - wall (m): 3.5
    - top (m): 4.42
  - hut c:
    - count: 7
    - size (m): 4.6 × 4.2
    - wall (m): 3.1
    - top (m): 4.02
  - door (m): 1.5 × 2.4
- **Sanctum** [M] — source: design/mata-nui/scale-reference/kits/kits-po-ko.md (section: hall_a the sanctum)
  - model: hall_a
  - size (m): 20 × 10
  - roof (m): 9.6
  - top (m): 10.5
  - door (m): 2.2 × 3.4
  - on terrace: ko_terrace 30 x 20 m, top y 140.77, 3.0 m high
  - stairs: 2 flights, 10 m wide x 5 m deep, rise 1.5 m each (tops 137.77 and 139.27), six steps of 0.25 x 0.833 m
- **Back way vault** [M] — source: design/mata-nui/scale-reference/kits/kits-po-ko.md (section: vault_a)
  - model: vault_a
  - clear width (m): 6.5
  - clear height (m): 7.5
  - length (m): 9
  - bearing (°): 354.2
- **Bridges** [M]: ABSENT (a crevasse and an ice span before the gate are planned, not built)
- **Entrances** [M]
  - count: 2
  - front: a gap in the ice sheets, bearing 158.6 deg
  - back: the ice vault, bearing 354.2 deg
- **Elevation differences (m)** [C]
  - plateau min max: 137.22 – 140.1
  - terrace over ground: 3

### 7.7 Reference pictures

Orthographic views. Each carries a 1 m grid, 10 m and 50 m lines with world coordinates, a compass, a scale bar with marks at 3, 5, 10, 25 and 50 m, the walkable decks, the planned ground and the built extent, plus scale objects that are NOT in the game: Toaku, Dreadnought and villager capsules, and banded poles 3, 5, 10, 25 and 50 m tall.

| View | File | Pixels | Metres per pixel |
|---|---|---|---|
| top | `scale-reference/ko_koro/ko_koro_top.jpg` | 2,400 × 2,135 | 0.0921 |
| front | `scale-reference/ko_koro/ko_koro_front.jpg` | 2,400 × 2,051 | 0.0921 |
| side | `scale-reference/ko_koro/ko_koro_side.jpg` | 2,400 × 2,305 | 0.082 |
| iso | `scale-reference/ko_koro/ko_koro_iso.jpg` | 2,400 × 1,632 | 0.1152 |
| detail | `scale-reference/ko_koro/ko_koro_detail.jpg` | 2,000 × 1,400 | 0.03 |

In-game pictures, captured in the running game:
- Toaku, Dreadnought, and both together, beside `koro_ko/hut_c`.
- The building is 4.02 m tall, at (-856.9, 138.19, 31.55).
- Each picture has a 10 m ruler at the figures' depth, height brackets and 3 m axes.
- Camera at (-872.38, 140.69, 51.07), looking at (-857.95, 141.39, 33.88), FOV 50°.
- Desktop SwiftShader stats for the "both" picture: 225 draw calls, 414,812 triangles.

- toaku: `scale-reference/ko_koro/ko_koro_ingame_toaku.jpg`
- dreadnought: `scale-reference/ko_koro/ko_koro_ingame_dreadnought.jpg`
- both: `scale-reference/ko_koro/ko_koro_ingame_both.jpg`

## 8. Onu-Koro

The underground village. A cavern 236.5 × 189 m with a 35,050 m² floor at y 4.47, under the surface at 48.86. It is reached from the west end of Tiro Canyon by a porch and 162 m of tunnel. It holds 69 dwellings, 27 columns, a plaza and a mine whose terraces go down to −9.6 and whose shaft goes down to −30.

### 8.1 Location, size and ground

| Item | Value |
|---|---|
| Centre (x, z) [M] | (-592, -843.6); recorded ground y 48.86 |
| Structure site `onu_gate` [M] | middle (-458.4, -923.5), radius 30 m, way-out direction (1, 0) = bearing 90° |
| Structure site `onu_koro` [M] | middle (-632, -803.6), radius 140 m, way-out direction (0, -1) = bearing 0° |
| Planned ground [M] | 250 × 200 m ellipse, long axis (1, 0) = bearing 90°; flags underground |
| Planned area [C] | ellipse 39,269 m²; rectangle 50,000 m²; by samples 39,312 m² (4,368 samples of 9 m²) |
| Terrain at the centre [M] | y 48.86; dry |
| Terrain inside the planned ground [C] | y 12.54 – 61.5 (mean 48.38, range 48.96); slope p50 0.197, p90 0.646; fluid share none 1 |
| Built min / max (x, y, z) [C] | (-765, -25.53, -934.99) / (-423.03, 32.65, -707.6) |
| Built size x × y × z [C] | 341.97 × 58.18 × 227.39 m; middle (x, z) (-594.01, -821.3) |
| Built areas [C] | bounding box 77,761 m²; convex hull 62,138 m²; roofed or covered 48,012 m² |
| Maximum practical expansion [C] | within the site radius 140 m: 61,551 m², of which gentle and dry 35,604 m² and still free 7,992 m²; within 187.5 m: free 28,350 m² |
| Kept-clear circles [M] (no piece or prop: ways in) | (-452.4, -923.5) r 12; (-440.4, -923.5) r 10 |

### 8.2 Buildings and pieces

313 pieces [M]. By role: entrance 1, tunnel 20, other 177, cavern 1, door 4, dwelling 69, stable 1, stall 3, column 27, mine 1, ladder 9.

| Model | Role | Count | Kit size x × y × z (m) | Solid size (m) | Top over origin (m) | Foot below origin (m) | Scale | Max top over terrain (m) | Triangles lod0/1/2 |
|---|---|---|---|---|---|---|---|---|---|
| `koro_onu/barricade_a` | door | 2 | 12 × 20.2 × 11.7 | 11 × 20.2 × 2 | 19 | 1.2 | 1 | -24.63 | 248 |
| `koro_onu/bench_a` | other | 20 | 2.5 × 0.82 × 0.6 | 2.5 × 0.82 × 0.6 | 0.52 | 0.3 | 1 | -39.56 | 32 |
| `koro_onu/cart_a` | other | 3 | 5.2 × 1.8 × 5.2 | 1.96 × 1.8 × 2.56 | 1.8 | -0 | 1 | -54.8 | 230 |
| `koro_onu/cavern_a` | cavern | 1 | 265.31 × 25.48 × 200 | 265.31 × 25.48 × 200 | 25.48 | -0 | 1 | -25.38 | 2,826 |
| `koro_onu/column_a` | column | 14 | 8.29 × 24.1 × 8.29 | 8.29 × 24.1 × 8.29 | 23.5 | 0.6 | 0.864 – 1.199 | -19.2 | 128 |
| `koro_onu/column_b` | column | 13 | 6.41 × 24.1 × 5.22 | 6.41 × 24.1 × 5.22 | 23.5 | 0.6 | 0.849 – 1.139 | -18.85 | 112 |
| `koro_onu/hut_a` | dwelling | 29 | 7.6 × 4.75 × 12.09 | 6.44 × 4.75 × 7.48 | 3.95 | 0.8 | 1 | -35.89 | 300 |
| `koro_onu/hut_b` | dwelling | 20 | 7.94 × 5.35 × 13.6 | 7.94 × 5.35 × 8.99 | 4.55 | 0.8 | 1 | -36.81 | 350 |
| `koro_onu/hut_c` | dwelling | 19 | 7.6 × 4.35 × 11.1 | 5.44 × 4.35 × 6.5 | 3.55 | 0.8 | 1 | -36.6 | 300 |
| `koro_onu/hut_great` | dwelling | 1 | 10.44 × 6.75 × 16.02 | 10.44 × 6.75 × 11.42 | 5.95 | 0.8 | 1 | -41.15 | 400 |
| `koro_onu/junction_a` | tunnel | 1 | 9 × 8.6 × 9 | 9 × 8.6 × 9 | 8.6 | -0 | 1 | -29.22 | 20 |
| `koro_onu/ladder_a` | ladder | 9 | 0.84 × 4.1 × 1.27 | 0.84 × 4.1 × 1.27 | 3.9 | 0.2 | 1 | -48.88 | 110 |
| `koro_onu/lamp_a` | other | 31 | 17 × 5.34 × 16.57 | 0.54 × 4.42 × 0.57 | 4.54 | 0.8 | 1 | -32.6 | 100 |
| `koro_onu/lightvine_a` | other | 13 | 7.9 × 1.37 × 7.9 | 7.9 × 1.37 × 7.9 | 1.37 | -0 | 1 | -15.18 | 360 |
| `koro_onu/lightvine_b` | other | 11 | 6.4 × 1.4 × 6.4 | 6.4 × 1.4 × 6.4 | 1.4 | -0 | 1 | -25.46 | 216 |
| `koro_onu/mine_a` | mine | 1 | 55.88 × 45 × 56.55 | 50 × 45 × 50 | 15 | 30 | 1 | -48.1 | 2,236 |
| `koro_onu/ore_a` | other | 6 | 6.4 × 1.56 × 6.4 | 3.48 × 1.56 × 2.82 | 1.36 | 0.2 | 1 | -42.37 | 124 |
| `koro_onu/pike_a` | other | 13 | 8.4 × 3.83 × 8.19 | 0.54 × 3.32 × 0.57 | 3.03 | 0.8 | 1 | -38.1 | 100 |
| `koro_onu/porch_a` | entrance | 1 | 12.6 × 11.05 × 15.9 | 12.6 × 11.05 × 15.9 | 9.45 | 1.6 | 1 | 9.48 | 202 / 86 / 66 |
| `koro_onu/portal_a` | door | 2 | 12 × 20.2 × 11.7 | 11 × 20.2 × 2 | 19 | 1.2 | 1 | -22.11 | 148 |
| `koro_onu/props_a` | other | 4 | 3.9 × 3.7 × 0.4 | 3.9 × 3.7 × 0.4 | 3.7 | -0 | 1 | -38.47 | 58 |
| `koro_onu/rack_a` | other | 3 | 6 × 2.36 × 6 | 2.8 × 1.95 × 0.57 | 2.36 | -0 | 1 | -43.26 | 184 |
| `koro_onu/slab_a` | other | 1 | 6.6 × 0.38 × 3.8 | 6.6 × 0.38 × 3.8 | 0.08 | 0.3 | 1 | -47.68 | 10 |
| `koro_onu/stable_a` | stable | 1 | 13.8 × 3.6 × 11.93 | 13.8 × 3.6 × 11.93 | 3.6 | -0 | 1 | -42.49 | 330 |
| `koro_onu/stalactite_a` | other | 43 | 2.1 × 6.4 × 1.82 | 2.1 × 5.6 × 1.82 | 1 | 5.4 | 0.815 – 1.483 | -19.87 | 36 |
| `koro_onu/stalactite_b` | other | 20 | 3.41 × 4.8 × 2.68 | 3.41 × 4 × 2.68 | 1 | 3.8 | 0.817 – 1.482 | -20.9 | 60 |
| `koro_onu/stall_a` | stall | 3 | 6.8 × 2.9 × 6.63 | 4.4 × 2.9 × 2.2 | 2.9 | -0 | 1 | -44.17 | 204 |
| `koro_onu/tunnel_a` | tunnel | 12 | 7.5 × 7.75 × 8 | 7.5 × 7.75 × 8 | 7.75 | -0 | 1 | -9.5 | 46 |
| `koro_onu/tunnel_b` | tunnel | 7 | 10.4 × 7.75 × 11.07 | 7.5 × 7.75 × 8 | 7.75 | -0 | 1 | -15.75 | 152 |
| `koro_onu/tunnel_r` | other | 4 | 7.5 × 7.75 × 8 | 7.5 × 7.75 × 8 | 7.75 | -0 | 1 | -40.31 | 146 |
| `koro_onu/tunnel_rl` | other | 2 | 10.4 × 7.75 × 11.07 | 7.5 × 7.75 × 8 | 7.75 | -0 | 1 | -41.17 | 252 |
| `koro_onu/winch_a` | other | 3 | 2.97 × 4.4 × 4.47 | 2.97 × 4.4 × 4.47 | 4.4 | -0 | 1 | -53.96 | 102 |

- Kit size and solid size are at scale 1 [M]; for a scaled piece multiply by the scale [C].
- Onu-Koro's "max top over terrain" is negative: the terrain grid holds the surface over the cavern. Use the kit heights, and the floor at y 4.47.

### 8.3 Distances between structures [C]

Nearest neighbour of each piece among the pieces of the same role:
- *Clear gap* is between the solid footprints.
- *Centre distance* is between the piece origins.

| Role | Count | Clear gap min / median / max (m) | Centre distance min / median / max (m) |
|---|---|---|---|
| column | 27 | 4.08 / 12.26 / 38.94 | 12.03 / 19.35 / 46.98 |
| door | 4 | 82.14 / 97.66 / 152.3 | 97.45 / 113.77 / 169.88 |
| dwelling | 69 | 0.5 / 3.33 / 11.84 | 8.38 / 12.57 / 20.27 |
| ladder | 9 | 3.09 / 6.66 / 12.07 | 4.25 / 8.16 / 13.62 |
| other | 177 | 0 / 0 / 17.33 | 0.51 / 6.4 / 20.3 |
| stall | 3 | 0.95 / 0.95 / 0.95 | 8.13 / 8.13 / 8.13 |
| tunnel | 20 | 0 / 0 / 0 | 6.3 / 7.54 / 8.5 |

### 8.4 Walkable decks (platforms, bridges, walkways, ramps, floors) [M]

| id | Shape | Size | Top y | Rail | Other |
|---|---|---|---|---|---|
| `onu_porch` | path | 7 m wide × 16.4 m, heading 270°, ends (-456, 4.47, -923.5) → (-472.4, 4.47, -923.5) | 4.47 → 4.47 | no | roof 7.6, under yes, dark 0.25 |
| `onu_leg1` | path | 7 m wide × 121.1 m, heading 270°, ends (-472.4, 4.47, -923.5) → (-593.5, 4.47, -923.5) | 4.47 → 4.47 | no | roof 7, under yes, dark 0.6 |
| `onu_room` | box | 9 × 9 m, 81 m², at (-598, -923.5), yaw 0 | 4.47 | no | roof 8, under yes, dark 1, terrain below y 42.29 |
| `onu_leg2` | path | 7 m wide × 24.5 m, heading 180°, ends (-598, 4.47, -919) → (-598, 4.47, -894.5) | 4.47 → 4.47 | no | roof 7, under yes, dark 1 |
| `onu_cavern` | poly | polygon 35,050 m², bounds x -755.38…-518.91, z -900.7…-711.7 | 4.47 | no | roof 15, under yes, dark 1 |
| `onu_mine_way` | path | 7 m wide × 49.1 m, heading 90°, ends (-521.41, 4.47, -793.71) → (-472.31, 4.47, -793.71) | 4.47 → 4.47 | no | roof 7, under yes, dark 1 |
| `onu_mine_ring` | poly | polygon 941.4 m², bounds x -474.83…-424.91, z -818.69…-768.73 | 4.47 | yes | roof 10, under yes, dark 1 |
| `onu_mine_gangway` | box | 15 × 4.6 m, 69 m², at (-438.61, -793.71), yaw 0 | 4.47 | yes | roof 10, under yes, dark 1, terrain below y 69.19 |
| `onu_mine_lift` | disc | r 4.4 (Ø 8.8), 60.8 m², at (-449.91, -793.71) | 4.47 | yes | roof 10, under yes, dark 1, terrain below y 67.57 |
| `onu_mine_pit` | disc | r 18 (Ø 36), 1,017.9 m², at (-449.91, -793.71) | 1.27 | no | roof 13, under yes, dark 1, terrain below y 67.57 |

- `rail: yes` keeps bodies on the deck at its edge, an invisible wall.
- `roof` is a ceiling height the camera and bodies keep under.
- `under` marks the underground layer.
- `thick` is the solid depth below the top.

### 8.5 Collision [M]

- 421 obstacles.
- Their footprints cover 3,165 m² [C].
- The highest obstacle top is y 28.4.
- Obstacles are vertical prisms (`poly` with a `top`), fitted by `tools/matanui/solids.py` to each piece's solid geometry, in the band 0.3–1.8 m over the feet.
- Bodies stop at them and vault the low ones (see the world-scale document §5). No structure obstacle is ever climbed.

### 8.6 Village-specific features

- **Cavern** [M] — source: design/mata-nui/scale-reference/kits/kits-onu.md (section: 1 the cavern plan plan_onupy)
  - wall outline (m): 236.5 × 189
  - floor area (m²): 35,050
  - floor (y): 4.47
  - roof at wall (m): 14.75 – 17.1
  - roof at middle (m): 25.48
  - surface terrain over middle (y): 48.86
- **Ceiling height (m)** [M]
  - deck roof rule: 15
  - model at wall: 14.75 – 17.1
  - model at middle: 25.48
  - note: decks carry `roof`: the camera and bodies keep under it
- **Tunnels** [M] — source: island.json decks; design/mata-nui/scale-reference/kits/kits-onu.md (section: 26 tunnel_a  tunnel_b  tunnel_r  tunnel_rl 8 m of tunnel runs along z)
  - porch:
    - width (m): 7
    - roof (m): 7.6
    - length (m): 16.4
  - leg1:
    - width (m): 7
    - roof (m): 7
    - length (m): 121.1
  - junction room:
    - size (m): 9 × 9
    - roof (m): 8
  - leg2:
    - width (m): 7
    - roof (m): 7
    - length (m): 24.5
  - model clear (m):
    - width: 7 – 7.5
    - crown: 7.75
    - at mid rib: 5.9 – 7
  - mine way length (m): 49.1
- **Entrances** [M]
  - surface mouth: (-458.4, -923.5)
  - ground hole (m): 8.6 × 14
  - hole top (y): 13.07
  - way: Tiro Canyon west end -> porch -> 162 m of tunnel -> cavern door
- **Doors** [M] — source: design/mata-nui/scale-reference/kits/kits-onu.md (section: 23 portal_a a doors bay in the cavern wall  z looks into the cavern)
  - portal a: 2
  - barricade a: 2
  - bay (m): 11
  - opening (m): 7 × 7.6
- **Huts** [M] — source: kit GLB lod0 bounds without light quads
  - hut a:
    - count: 29
    - solid (m): 6.44 × 7.48
    - top (m): 3.95
  - hut b:
    - count: 20
    - solid (m): 7.94 × 8.99
    - top (m): 4.55
  - hut c:
    - count: 19
    - solid (m): 5.44 × 6.5
    - top (m): 3.55
  - hut great:
    - count: 1
    - solid (m): 10.44 × 11.42
    - top (m): 5.95
  - doorways: round, decorative, 1.8-3.0 m
- **Columns** [M]
  - count: 27
  - foot (m): 5.8
  - height (m): 23.5
- **Platforms** [M] — source: design/mata-nui/scale-reference/kits/kits-onu.md
  - plaza radius (m): 26
  - paths (m): 6
  - stream width (m): 1.3
  - mine:
    - across (m): 50
    - ring width (m): 7
    - terraces (y): -3.2, -6.4, -9.6
    - lift radius (m): 4.6
    - roof (m): 15
    - shaft to (y): -30
    - ring deck (m²): 941.4
    - gangway (m): 15 × 4.6
    - pit radius (m): 18
    - pit (y): 1.27
- **Ladders** [M]
  - count: 9
  - height (m): 3.9
- **Bridges** [M]: ABSENT (a slab crosses the stream: 6.6 x 3.8 m)
- **Multi storey buildings** [M]: ABSENT

### 8.7 Reference pictures

Orthographic views. Each carries a 1 m grid, 10 m and 50 m lines with world coordinates, a compass, a scale bar with marks at 3, 5, 10, 25 and 50 m, the walkable decks, the planned ground and the built extent, plus scale objects that are NOT in the game: Toaku, Dreadnought and villager capsules, and banded poles 3, 5, 10, 25 and 50 m tall.

| View | File | Pixels | Metres per pixel |
|---|---|---|---|
| top | `scale-reference/onu_koro/onu_koro_top.jpg` | 2,400 × 1,657 | 0.1542 |
| front | `scale-reference/onu_koro/onu_koro_front.jpg` | 2,400 × 442 | 0.1542 |
| side | `scale-reference/onu_koro/onu_koro_side.jpg` | 2,400 × 641 | 0.1064 |
| iso | `scale-reference/onu_koro/onu_koro_iso.jpg` | 2,400 × 1,632 | 0.1927 |
| detail | `scale-reference/onu_koro/onu_koro_detail.jpg` | 2,000 × 1,400 | 0.03 |

In-game pictures, captured in the running game:
- Toaku, Dreadnought, and both together, beside `koro_onu/hut_a`.
- The building is 3.95 m tall, at (-637.99, 4.47, -825.58).
- Each picture has a 10 m ruler at the figures' depth, height brackets and 3 m axes.
- Camera at (-651.73, 6.97, -847.06), looking at (-638.43, 7.67, -828.66), FOV 50°.
- Desktop SwiftShader stats for the "both" picture: 69 draw calls, 91,850 triangles.

- toaku: `scale-reference/onu_koro/onu_koro_ingame_toaku.jpg`
- dreadnought: `scale-reference/onu_koro/onu_koro_ingame_dreadnought.jpg`
- both: `scale-reference/onu_koro/onu_koro_ingame_both.jpg`

## 9. Kini-Nui (the great temple)

### 9.1 Location, size and ground

| Item | Value |
|---|---|
| Centre (x, z) [M] | (-325.6, 414.4); recorded ground y 58.51 |
| Structure site `kini_nui` [M] | middle (-325.6, 364.9), radius 70 m, way-out direction (0, 1) = bearing 180° |
| Planned ground [M] | 120 × 120 m ellipse, long axis (1, 0) = bearing 90° |
| Planned area [C] | ellipse 11,309 m²; rectangle 14,400 m²; by samples 11,286 m² (1,254 samples of 9 m²) |
| Terrain at the centre [M] | y 58.52; water at level 58.5, depth -0.02 |
| Terrain inside the planned ground [C] | y 57.3 – 63.74 (mean 61.58, range 6.44); slope p50 0.029, p90 0.516; fluid share none 0.711, water 0.289 |
| Built min / max (x, y, z) [C] | (-350.95, 54.92, 340.02) / (-300.38, 86.62, 420.67) |
| Built size x × y × z [C] | 50.57 × 31.7 × 80.65 m; middle (x, z) (-325.66, 380.35) |
| Built areas [C] | bounding box 4,078 m²; convex hull 3,361 m²; roofed or covered 2,007 m² |
| Maximum practical expansion [C] | within the site radius 70 m: 15,399 m², of which gentle and dry 11,475 m² and still free 9,657 m²; within 90 m: free 16,803 m² |
| Kept-clear circles [M] (no piece or prop: ways in) | (-325.6, 397.4) r 9; (-325.6, 418.9) r 9; (-325.6, 428.9) r 9; (-325.6, 394.9) r 10 |

### 9.2 Buildings and pieces

9 pieces [M]. By role: temple platform 1, stair 1, pillar 4, bridge 3.

| Model | Role | Count | Kit size x × y × z (m) | Solid size (m) | Top over origin (m) | Foot below origin (m) | Scale | Max top over terrain (m) | Triangles lod0/1/2 |
|---|---|---|---|---|---|---|---|---|---|
| `kini_nui/bridge_a` | bridge | 3 | 7 × 7.92 × 10.7 | 7 × 7.92 × 10.7 | 0.42 | 7.5 | 1 | 5.12 | 40 / 40 / 20 |
| `kini_nui/pillar_a` | pillar | 2 | 2.86 × 25.6 × 5.31 | 2.86 × 25.6 × 5.31 | 24 | 1.6 | 1 | 24.01 | 24 / 24 / 20 |
| `kini_nui/pillar_b` | pillar | 2 | 2.86 × 19.6 × 4.65 | 2.86 × 19.6 × 4.65 | 18 | 1.6 | 1 | 18 | 24 / 24 / 20 |
| `kini_nui/platform_a` | temple platform | 1 | 41 × 7.7 × 41 | 41 × 7.7 × 41 | 6.1 | 1.6 | 1 | 5.59 | 154 / 58 / 24 |
| `kini_nui/stair_a` | stair | 1 | 16 × 7.5 × 12.6 | 16 × 7.5 × 12.6 | 6.3 | 1.2 | 1 | 6.27 | 160 / 90 / 22 |

- Kit size and solid size are at scale 1 [M]; for a scaled piece multiply by the scale [C].

### 9.3 Distances between structures [C]

Nearest neighbour of each piece among the pieces of the same role:
- *Clear gap* is between the solid footprints.
- *Centre distance* is between the piece origins.

| Role | Count | Clear gap min / median / max (m) | Centre distance min / median / max (m) |
|---|---|---|---|
| bridge | 3 | 0 / 0 / 0 | 7.17 / 7.17 / 7.17 |
| pillar | 4 | 39.97 / 39.97 / 39.97 | 44.4 / 44.4 / 44.4 |

### 9.4 Walkable decks (platforms, bridges, walkways, ramps, floors) [M]

| id | Shape | Size | Top y | Rail | Other |
|---|---|---|---|---|---|
| `kini_top` | box | 28 × 28 m, 784 m², at (-325.6, 364.9), yaw -3.1416 | 67.92 | yes | crown 0.5, terrain below y 62.83 |
| `kini_stair` | box | 14 × 12 m, 168 m², at (-325.6, 384.9), yaw -3.1416 | 62.32 | yes | terrain below y 62.35 |
| `kini_bridge` | path | 6 m wide × 21.5 m, heading 180°, ends (-325.6, 62.42, 397.4) → (-325.6, 62.42, 418.9) | 62.42 → 62.42 | yes | thick 0.9 |

- `rail: yes` keeps bodies on the deck at its edge, an invisible wall.
- `roof` is a ceiling height the camera and bodies keep under.
- `under` marks the underground layer.
- `thick` is the solid depth below the top.

### 9.5 Collision [M]

- 179 obstacles.
- Their footprints cover 405 m² [C].
- The highest obstacle top is y 86.6.
- Obstacles are vertical prisms (`poly` with a `top`), fitted by `tools/matanui/solids.py` to each piece's solid geometry, in the band 0.3–1.8 m over the feet.
- Bodies stop at them and vault the low ones (see the world-scale document §5). No structure obstacle is ever climbed.

### 9.6 Village-specific features

- **Platform** [M] — source: design/mata-nui/scale-reference/kits/kits-ta-kini.md (section: platform_a the temple platform)
  - model: platform_a
  - base (m): 40
  - top (m): 28
  - height (m): 5.6
  - crown (m): 6.1
  - deck: kini_top 28 x 28, top y 67.92
- **Stair** [M] — source: design/mata-nui/scale-reference/kits/kits-ta-kini.md (section: stair_a the front stair)
  - width (m): 14
  - steps: 14
  - step (m): 0.4 × 0.86
  - from (y): 62.32
  - to (y): 67.92
- **Pillars** [M]
  - pillar a:
    - count: 2
    - top (m): 24
  - pillar b:
    - count: 2
    - top (m): 18
  - leaning: yes
- **Bridge** [M]
  - width (m): 6
  - length (m): 21.5
  - deck (y): 62.42
  - bearing (°): 180
- **Note** [C]: the structures stand at (-325.6, 364.9); the planned ground is centred 49.5 m south of them, at (-325.6, 414.4)

### 9.7 Reference pictures

Orthographic views. Each carries a 1 m grid, 10 m and 50 m lines with world coordinates, a compass, a scale bar with marks at 3, 5, 10, 25 and 50 m, the walkable decks, the planned ground and the built extent, plus scale objects that are NOT in the game: Toaku, Dreadnought and villager capsules, and banded poles 3, 5, 10, 25 and 50 m tall.

| View | File | Pixels | Metres per pixel |
|---|---|---|---|
| top | `scale-reference/kini_nui/kini_nui_top.jpg` | 2,400 × 3,319 | 0.0327 |
| front | `scale-reference/kini_nui/kini_nui_front.jpg` | 2,400 × 1,274 | 0.0327 |
| side | `scale-reference/kini_nui/kini_nui_side.jpg` | 2,400 × 921 | 0.0453 |
| iso | `scale-reference/kini_nui/kini_nui_iso.jpg` | 2,400 × 1,632 | 0.0566 |
| detail | `scale-reference/kini_nui/kini_nui_detail.jpg` | 2,000 × 1,400 | 0.03 |

Kini-Nui is a landmark, not a village. It is measured the same way so that it can be rebuilt at the same scale:
- a stepped platform, 40 m at the base and 28 m at the top, with its deck at y 67.92;
- a front stair 14 m wide of 14 steps (0.4 m rise × 0.857 m tread);
- four leaning pillars;
- a 6 × 21.5 m bridge at y 62.42 over the pool.

## 10. Kit model sheets

`scale-reference/kits/` holds one sheet per kit:
- `kits-ta-kini.md`, `kits-ga-le.md`, `kits-po-ko.md`, `kits-onu.md`.
- `kit-bounds.txt`: the raw lod0 bounds of every model.

The sheets describe every model's parts in kit-local metres: the wall body, doors, the gate passage, pads, trees, huts,
slabs, the cavern and the tunnels. The values marked "source: …kits-*.md" above come from them. They were made by
reading the kit GLBs with `tools/matanui/scaleaudit/kitbounds.py`, `probe_ta_kini.py`, `slice_ta_kini.py` and
`eval_onu.py`.

## 11. Regenerating these numbers

```
python3 tools/matanui/scaleaudit/measure.py <measure.json>
node tools/matanui/scaleaudit/charprobe.cjs <repo>/dist <chars.json>   (after npm run build)
blender -b --factory-startup -P tools/matanui/scaleaudit/render_views.py -- <measure.json> <views-dir> <village>
python3 tools/matanui/scaleaudit/annotate.py <measure.json> <views-dir> <out-dir>   (labels the ortho pictures in metres)
node tools/matanui/scaleaudit/ingame.cjs <measure.json> <views-dir> <shots-dir> > ingame.jsonl
python3 tools/matanui/scaleaudit/annotate_ingame.py ingame.jsonl <shots-dir> <out-dir>   (labels the in-game pictures)
python3 tools/matanui/scaleaudit/build_deliverable.py <measure.json> <chars.json> <views-dir> <ingame.jsonl> <out.json>
```

