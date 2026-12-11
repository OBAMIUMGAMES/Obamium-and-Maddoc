# Mata Nui: the terrain, asset placement and texture quality overhaul

This is the report of the owner's specification "MATA NUI - TERRAIN, ASSET PLACEMENT AND TEXTURE QUALITY OVERHAUL". It
has 10 sections and came with nine phone screenshots of 0.27.0, taken at 1170 x 540 on the owner's Samsung Galaxy S24.
Their F3 overlay showed 60 FPS at 162k-624k triangles and 98-189 draw calls. The work shipped in build **0.28.0
(versionCode 36)** and was corrected in **0.28.1 (versionCode 37)**.

The specification concerns the terrain and its rendering only. The island's size and coastline, the villages and their
architecture, the characters, combat, animation, movement, the camera, the map, and the water and lava animations are
as they were. Mount Ihu keeps its summit (642.4 m), its footprint and its landmarks.

- **Baseline:** 0.27.0 (versionCode 35), the code of `d12ca32` (HEAD `7920a19` changed only documents). Its web build
  `dist-274` is the APK's. Every "before" picture and number comes from it.
- **Commits:** `265ebd3` (the overhaul), `795f579` (this report, in progress), `1951223` (APK 0.28.0), `9935411` and `38f824c` (0.28.1: the ash and sediment grounds, the vault survey), `f262757` (report), `eaabb2b` (APK 0.28.1), `6c66490` (the comparison sheets).
- **Status: complete.** 0.28.1 (versionCode 37) is the final build of this pass; its APK is in `builds/`.
- **Progress record:** `production/env-overhaul/TERRAIN-CHECKPOINT.md`.
- **Evidence:** `production/qa/evidence/env-overhaul/terrain/` (before/after sheets at fixed cameras, the material
  maps, the hillshades of Mount Ihu).

Two things to know before reading on:

1. **No phone was measured.** Every performance figure here comes from headless desktop Chromium with SwiftShader
   (software WebGL2). Triangles, draw calls and programs are exact counts of the frame; the times are a desktop CPU's
   and only compare two builds on the same frames. **This report claims no frame rate on Android.** The owner's own
   screenshots of 0.27.0 show 60 FPS on the S24; the owner's test of 0.28.0 on that phone is the performance check.
   Turn on the PERF overlay with pause → PERF, or F3.
2. **What was downloaded, and where it is.** The new ground textures are CC0 scans from Poly Haven and ambientCG
   (the list is in [Ground textures](#3-ground-textures)). They were downloaded at 1K into the git-ignored asset cache,
   `tools/envassets/cache/`, by `tools/envassets/fetch.py` (`tools/envassets/manifest.json` records each file's source,
   licence and checksum). The game does not load them: `tools/matanui/05_textures.py` bakes them into the one texture
   sheet the game ships, `assets/world/matanui/ground.webp` (512 px a material, 4.4 MB).

---

## At a glance

| | 0.27.0 | 0.28.1 |
|---|---|---|
| Footed props with a gap under them over 0.25 m | 92 (the worst a cliff 33 m over a ravine) | none |
| Desert-stone rocks on Mount Ihu | 175 | none |
| Ice crystals on warm ground | 81 | none |
| Ground materials | 32 | 35, each drawn at its scan's true size (1.3-6 m) |
| Photographs fade to the far colour at | 30-140 m | 100-170 m |
| Detail between the photographs and the horizon | none | a medium layer of 2-60 m forms, read at two scales |
| Rocks instanced to (p10 / p50 / p90) | 60 / 60 / 160 m | 86 / 116 / 240 m |
| Trees instanced to (p10 / p50 / p90) | 60 / 82 / 164 m | 90 / 108 / 120 m |
| Heaviest measured scene | 495,874 triangles, 211 draw calls | 542,457 triangles, 216 draw calls |
| Unit tests | 840 | 859 |
| In-game checks (Toaku / Super Tahu / Dreadnought) | - | 42 / 42 (after 0.28.1's vault survey) / 42 |

No phone was measured. The APK is `builds/toaku-desert-brawl.apk`, 0.28.1 (versionCode 37), signed with the project's
debug key: it installs over the owner's app.

---

## 1. Asset placement: floating, cut and embedded rocks

### What was wrong

The rocks, cliffs, logs and stumps are placed once by `tools/matanui/06_scatter.py` and seated by the game when it
loads (`src/js/world/propsData.js propSeat`): a thing stands on the lowest ground under the outline of its foot, so
that no edge of its base hangs in the air. Four things made the ground it was seated on differ from the ground that is
drawn:

1. **The ground's height between samples.** The game read the ground bilinearly between the four samples of a 3 m
   cell. The terrain tiles draw each cell as two flat triangles, their diagonal alternating with the cell's parity. On
   a ridge or in a hollow the two differ by up to half the cell's twist: a rock seated on the bilinear ground floated
   over the drawn triangle on one side of the diagonal, or sank into it on the other.
2. **The coarse terrain far off.** Beyond 195 m the ground is drawn by coarser tiles (cells of 6, 12 and 24 m). A
   coarse tile cuts across a ridge and bridges a hollow, so a rock seated on the true ground stood buried on a ridge
   and in the air over a hollow (the owner's screenshots from the Hura-Mafa's slopes and Ihu's foothills).
3. **Only the outline's corners were tested.** A cliff's outline is 45-80 m across with 14 corners, some 5 m apart
   or more. Between two corners its edge could cross a gully the seat never saw: `cliff_coast_a` at (-932, -188)
   stood 33 m over a ravine along one edge.
4. **The cliffs' fit into their hills** (06_scatter.py, `fit`) also sampled only the outline's corners.

### What was done

The rule stays the one the specification asks for: every thing is seated by its own footprint, not lowered by a common
amount.

- **One ground everywhere.** `heightfield.js Heightfield.height` is now the drawn triangles (`cellTriangle`, with the
  same diagonal rule as `terrainTiles.js buildTile`). The seat, the mounds that bury a rock's foot, the colliders and
  the fighters' feet all read the ground that is drawn. Test: `tests/unit/world/terrain-drawn.test.mjs`.
- **Each level of the terrain seats its own things.** For every coarse level of the terrain the game computes the seat
  a thing would have on that level's coarse triangles (`propsData.js levelSinks`, `terrainTiles.js drawnHeight`), and
  stores the difference from its fine seat with the instance (the 6 m level's in the instance attributes, the 12 and
  24 m levels' in the merged rings as `aSink`). A small texture holds which terrain level is drawn over each spot
  (`terrainTiles.js levelTexture`, refreshed when tiles split or merge); the prop shaders read it and move each thing
  onto the ground actually drawn under it (`mnSink`). A rock on a far ridge rises and sinks with the ridge as the tiles
  change; one on the finest tiles does not move. Tests: `terrain-drawn.test.mjs` ("a thing far off stands on the
  coarse ground drawn under it", "every instance stands within the ground drawn at six metres or finer").
- **The whole outline, exactly.** The seat now tests every point where the outline's edges cross the lines of the
  terrain's lattice at the level it is seated on (the cell lines in x and z and the diagonals x + z and x - z): between
  those lines the drawn ground is a flat triangle, so its lowest point along an edge is at a corner or at one of those
  crossings. The result is exact for any outline, any size (`propsData.js seatOf`, `terrainTiles.js levelLattice`).
  Test: `props.test.mjs` "a rock rests on the lowest drawn ground along its whole outline, not only at its corners"
  (failed first on the corners-only seat: 10 m against 4 m).
- **Cliffs fitted along their whole outline.** 06_scatter.py's `fit` samples the outline's edges every 1.5 m
  (`along_outline`), so a cliff whose edge would hang over a gully is set lower or moved to where it fits.
- **The rest stays as it was meant.** Overhangs the scans have stay (the seat governs the foot, not the top); the
  colliders are the rocks' drawn tops (0.27.0's height grids), now on the same seat; nothing was lowered by a common
  amount.

### Measured

Every footed thing (rocks, cliffs, logs, stumps; plants excluded), the gap between its seat and the lowest drawn ground
along its outline, walked every 0.25 m (`production/qa/evidence/env-overhaul/terrain/scripts/measure.mjs`):

| | 0.27.0 (its own seat rule, its own data) | 0.28.0 |
|---|---|---|
| Footed things measured | 7,502 (1,005 cliff sections) | 7,785 (1,037 cliff sections) |
| Gap under the outline: median / p99 / worst | 0.00 / 0.29 / **33.48 m** | 0.00 / 0.00 / **0.00 m** |
| Things with a gap over 0.05 m / 0.25 m / 0.5 m / 2 m | 519 / 92 / 40 / 9 | 0 / 0 / 0 / 0 |
| of them cliffs | 150 / 54 / 30 / 7 | 0 / 0 / 0 / 0 |
| Worst | `cliff_coast_a` (-932, -188) 33.5 m; `cliff_coast_b` (-1045, 19) 19.1 m; `cliff_coast_h` (-1053, 44) 17.4 m; `cliff_coast_g` (-1099, 179) 7.1 m; `cliff_coast_f` (-1085, 168) 5.2 m | none over 0.005 m |

The gap is measured against the finest drawn ground (3 m cells). Farther off, where a coarser tile is drawn, each thing
follows that tile's ground through its per-level sink. The test "every instance stands within the ground drawn at six
metres or finer" checks this in `terrain-drawn.test.mjs`.

A seat that sits on the lowest point of the outline buries the rest of the foot where the ground rises across it.
That is intended: the scans are closed solids with a skirt below their base (0.27.0's corrective pass), and the
mounds that bury a rock's foot (`propsData.js`) hide the cut. Nothing was moved down by a common amount.

## 2. Material assignment

### Mount Ihu's rock, and biome palettes

**Why Mount Ihu showed beige and yellow rock.** Three rules, each reasonable on its own ground, met on the mountain:

1. **The grounds.** `02_surface.py` laid each region's grounds wherever that region's weight reached, and Ihu stands
   where four regions meet:
   - Ga-Wahi gave its steep ground tan cliffs (`cliff_tan`). Within 200 m of the Hura-Mafa landmark, 12% of the
     ground was tan cliff.
   - Po-Wahi gave its north flank sandstone and canyon strata.
2. **The rock bared on steep ground.** The shader shows each material's own rock where the slope steepens
   (`look.rockOf`). Grass bared `cliff_tan`, so every steep grassy slope on Ihu's Ga-Wahi side turned tan.
3. **The rocks scattered on the ground.** A rock on grass or beach sand took the stone of the strongest region there
   (`06_scatter.py`). Ga-Wahi's was `cliff_tan`.

**What was done: the mountain has its own geology, and every region its own palette.**

- **Mount Ihu.** Wherever its own rise passes 10 m, whatever region's weight is there, its grounds are:
  - grey rock on its faces;
  - grey scree under them and down its runnels;
  - alpine soil on its high gentle ground;
  - Ko-Wahi's snow, ice and snow-among-rock where Ko-Wahi's own cold country is.

  Its gentle ground lower down keeps the region's own grounds: grass, jungle floor, ash, dune sand and gravel. The
  exception is Po-Wahi's sandstone and canyon walls: where they reach up the mountain's mass they become its grey
  scree (02_surface.py, after the mountain's own grounds). Every rock on it is its grey stone (`IHU_STONE_M`), except Ta-Wahi's basalt and the caves' rock. See
  [section 6](#6-mount-ihus-geology).
- **Desert stone is Po-Wahi's own.** `cliff_tan`, `sandstone` and `canyon_strata` rocks stand only in Po-Wahi. A rock
  at a dune's edge in Ga-Wahi or Onu-Wahi takes that region's stone (`DESERT_STONE`, `REGION_STONE`). A cliff
  formation is still one stone, but a run that starts on Po-Wahi's dunes and reaches into Ga-Wahi takes the stone of
  its sections outside the desert, not the first section's sandstone (two such runs at Ihu's northern foot, by the
  Po-Wahi border, were the last beige rock the test found).
- **Every material bares a rock of its own region** (`look.rockOf`):

  | Grounds | Rock they bare |
  |---|---|
  | Beaches, snow, ice, scree, alpine soil | grey rock |
  | Ga-Wahi's grass | mossy grey outcrop |
  | Le-Wahi's soils | brown rock |
  | Po-Wahi's | canyon strata |
  | Onu-Wahi's | dark cave rock |
  | Ta-Wahi's | basalt |

  No pale desert rock shows outside Po-Wahi.

**The biome palettes as built:**

| Region | Grounds | Rock on its slopes and scattered |
|---|---|---|
| Ko-Wahi | snow, snow among rock, glacier ice in patches, grey scree under its crags, alpine soil at the edge of its influence (no snow in Ga-Wahi's grass) | grey alpine rock |
| Ga-Wahi | grass, moss where it is humid, mud and leaf mud along its rivers, beach sand, wet sand, shore rocks | mossy grey outcrop on its slopes, bare grey rock on its faces and shores (no tan) |
| Le-Wahi | jungle floor, forest soil, leaf mud, roots, mud, moss | brown rock, mossy where it is wet |
| Ta-Wahi | basalt, basalt scree, ash, cooled lava crust and its cracked edge, scoria, dark volcanic beach sand (`sand_dark`, new; was ash) | basalt |
| Po-Wahi | dune sand, desert gravel, sandstone, canyon strata on its walls | sandstone, canyon strata |
| Onu-Wahi | dark cave rock on all its slopes (its brown rock read as Le-Wahi's), gravel, sediment, dry earth | cave rock |

**Measured** (every rock and every 3 m cell of the island, `measure.mjs`; "on Mount Ihu" means within 750 m of its
summit, or above 120 m within 900 m of it):

| | 0.27.0 | 0.28.0 |
|---|---|---|
| Rocks on Mount Ihu (scanned rocks, cliffs, spires, columns) | 4,746 | 4,862 |
| of them desert stone (tan cliff, sandstone) | **175** (150 tan cliff, 25 sandstone) | **0** |
| Desert stone outside Po-Wahi elsewhere | 75 | 0 |
| Grey rock among Ihu's rocks | 1,657 (35%) | 3,112 (64%) |
| Ihu's ground: tan cliff / sandstone / canyon strata | 2.0% / 0.3% / 0.1% | 0.0% / 0.0% / 0.0% |
| Ihu's ground: grey rock / grey scree / alpine soil | 10.0% / - / - | 17.1% / 5.2% / 3.5% |
| Ihu's ground: ice | 2.6% | 0.5% |
| Desert rock in the ground above 100 m within 900 m of the summit | 1,674 cells | 0 |

The rest of Ihu's rocks are its sides' own:
- basalt on Ta-Wahi's side (848);
- Le-Wahi's brown rock (343) and Ga-Wahi's mossy outcrops (339) on its forested lower slopes, under 10 m of the
  mountain's own rise;
- Ko-Wahi's ice crystals on its snow and ice (216).

Its 1.6% of dune sand is Po-Wahi's dunes at the mountain's northern foot, under 75 m high.

Material maps of Mount Ihu, before and after:
`production/qa/evidence/env-overhaul/terrain/ihu-materials-274-vs-280.png`. Left is 0.27.0, right is 0.28.0, north
is up, x -750..350, z -650..450.

### The blue and yellow outlines

The shader bent each near texture toward the far-view colour channel by channel (`macro / mean`, clamped 0.4-2.5).
The far-view colour is the materials' means softened over 3-6 m; the textures' blend is sharp. So along every border
between two unlike materials the far-view colour was a mix of both sides, and the ratio painted each side in the
other's colour: grey rock beside tan sand turned yellow, sand beside grey rock turned blue. Ko-Wahi's ice band, laid
on every 38-48° shoulder between the snow and the rock, added a pale blue rim round every crag.

Now the bend follows the far view's **brightness** within [0.6, 1.6] and its **hue** only within ±8% per channel
(`look.bend`, `terrainMaterial.js groundBend` and its GLSL twin `mnBendOf`). The near ground still matches the far
ground's light and shade, so the hand-over at distance does not show; it no longer takes on its neighbour's colour.
The ice is laid only in patches on gentle ground and at the sea. Tests: `tests/unit/world/terrain-bend.test.mjs`
(the bend at a snow/sand border keeps each side's own hue; the old rule moved the sand's red by x0.83 there and fails it).

### Props out of place

The ice crystals in Ga-Wahi's grass came from the scatter. `06_scatter.py` gave ice crystals 5% of Ko-Wahi's weight
wherever it reached, whatever the ground. Ko-Wahi's influence reaches down over Ga-Wahi's grass and Onu-Wahi's slopes,
so crystals stood on grass, jungle floor, ash, basalt and dune sand.

Now a crystal stands only on cold ground: ice, or snow within Ko-Wahi. The same audit covered the other props:
- the rocks' stone, by the rule above;
- the coast's rocks, which take their region's stone: Ta-Wahi's basalt, grey rock on Ga-Wahi's and Le-Wahi's shores.

| | 0.27.0 | 0.28.0 |
|---|---|---|
| Ice crystals | 395 | 228 |
| of them on warm ground (grass, jungle floor, ash, basalt, sand) | **81** | **0** |

Tests, in `tests/unit/world/terrain-placement.test.mjs`. All three run on the island's shipped data and fail on
0.27.0's:
- "an ice crystal stands only on cold ground, never on grass, soil or sand";
- "desert stone lies only in Po-Wahi: no beige rock on Mount Ihu, in Ga-Wahi or anywhere else". It also failed on this
  pass's own data until a cliff formation's stone was chosen over all its sections (two sandstone runs reaching from
  Po-Wahi into Ga-Wahi at Ihu's northern foot);
- "no desert rock in the ground on Mount Ihu: none above Po-Wahi's own country within 900 m of its summit" (0.27.0:
  1,674 cells: 1,326 of tan cliff, 286 of sandstone, 62 of canyon strata; this pass's data before the scree rule
  above: 9).

## 3. Ground textures

### What was wrong

In 0.27.0 every material's texture covered 6 m of ground in a 512 px cell, which is 85 px a metre. A 2 m scan of sand
was squeezed in three times, so each copy kept only 170 px of its 1K source. Close up, the ground read soft and
smeared, and the same 2 m square repeated in a visible grid.

### Candidates, and what was chosen

17 new CC0 candidates were downloaded at 1K into the asset cache and compared with the 32 already there:
- Poly Haven: `grass_ground`, `sparse_grass`, `aerial_grass_rock`, `coast_sand_01`, `sand_02`, `aerial_beach_02`,
  `forrest_ground_01`, `rock_face`, `gray_rocks`, `rock_3`, `tiger_rock`, `rocky_trail`, `rocks_ground_06`,
  `snow_04`, `rocky_terrain_03`, `snow_field_aerial`;
- ambientCG: `Rock003`.

`tools/envassets/catalog.json` names each one's intended use. They were judged on renders of the baked ground: a
close-up of each at its true size (`tools/matanui/out/ground-closeup-*.png`), the whole island's ground from above
(`ground-preview.png`) and the medium layer (`ground-medium-preview.png`). Six of the 17 were chosen; two scans
already in the cache took on new uses:

| Ground | Texture | Why |
|---|---|---|
| `jungle_floor` | `forrest_ground_01` (new) | Replaces `forest_leaves_02`, whose orange leaves read as autumn |
| `gravel` | `rocky_trail` (new) | Replaces `gravel_floor_02`, a raked garden path |
| `alpine_soil` (new ground) | `sparse_grass` (new) | Thin stony soil between the grass and the snow |
| `sand_dark` (new ground) | `sand_02` (new) | Ta-Wahi's dark volcanic beach, which was drawn as ash |
| medium layer, rock | `rocky_terrain_03` (new) | A 90 m aerial scan of slabs and boulders; see [section 4](#4-distant-terrain-three-scales-of-detail) |
| medium layer, snow | `snow_field_aerial` (new) | An 80 m aerial scan of a snowfield |
| `scree` (new ground) | `rock_ground_02` (in the cache) | Grey broken rock under Mount Ihu's faces |
| medium layer, green | `rocky_terrain_02` (in the cache) | A 90 m aerial scan of grassland with stony patches |

The other candidates were not used. Some lost to a scan already in use. The 15-30 m aerial sand scans
(`coast_sand_01`, `aerial_beach_02`) would repeat 2-4 times in the medium layer's 60 m, so the sand's medium detail
is drawn instead.

In addition:
- `cave_rock` changed from `dark_rock` to `lichen_rock`, graded dark: `dark_rock`'s regular fissures drew a grid of
  lines over Onu-Wahi's slopes.
- The rest stayed: they were right, and now show four times the detail.

### Scale: 1 unit = 1 m

Each material repeats at a size set from its scan's own measured size (Poly Haven lists each scan's real dimensions;
the table below gives both, checked against Poly Haven's API). That figure is exported as `tile` in `island.json`, and
the shader reads each material in repeats of it (`uMatK.y`):
- ground covers (sand, soil, grass, gravel, snow) repeat at their true size, 1.3-3 m;
- rock faces repeat at 1.2-1.5 times their scan's size, and the canyon's strata at 2.7 times. A face has no scale of
  its own, and its larger features would otherwise repeat every 2 m;
- ash is the one ground cover not at its true size: its scan is 1 m across and is laid at 1.5 m, to repeat less often;
- the dunes and the ice keep 6 m cells.

Toaku's height (3.6 m) spans 1.8 repeats of grass (2 m), Dreadnought's (5.2 m) 2.6.

### Resolution and filtering

| | 0.27.0 | 0.28.0 |
|---|---|---|
| Source | 1K scans (CC0) | 1K scans (CC0); nothing at 2K, 4K or 8K reaches the game |
| Texels per metre | 85 (all) | 85-390, most 170-260 |
| Sheet | `ground.webp`: 8 x 8 slots, 32 materials, 4.44 MB | 9 x 8 slots, 35 materials + 2 medium slots, 4.39 MB |
| GPU array | 512 x 512 x 32 layers, RGBA8 + mips | 512 x 512 x 36 layers (35 + medium), RGBA8 + mips |
| Filtering | mipmaps, trilinear, anisotropy 4 | mipmaps, trilinear (`LinearMipmapLinear`), anisotropy **8** (`terrain.anisotropy`; capped by what the device offers) |

The GPU memory of the ground's array grows from 42.7 MB to 48.0 MB with its mips (36 layers of 512 x 512 RGBA8, x 4/3).

### Every ground's texture

| Ground | Texture | Source (CC0) | Scan's own size (m) | Metres a repeat |
|---|---|---|---|---|
| `sand_beach` | `sand_03` | Poly Haven (https://polyhaven.com/a/sand_03) | 2 | 2 |
| `sand_dune` | `sand_03` | Poly Haven (https://polyhaven.com/a/sand_03) | 2 (three across a 6 m drawn dune) | 6 |
| `sandstone` | `sandstone_cracks` | Poly Haven (https://polyhaven.com/a/sandstone_cracks) | 2 | 2 |
| `earth_dry` | `dirt_floor` | Poly Haven (https://polyhaven.com/a/dirt_floor) | 2.07 | 2.07 |
| `grass` | `leafy_grass` | Poly Haven (https://polyhaven.com/a/leafy_grass) | 2 | 2 |
| `jungle_floor` | `forrest_ground_01` | Poly Haven (https://polyhaven.com/a/forrest_ground_01) | 2 | 2 |
| `mud` | `mud_forest` | Poly Haven (https://polyhaven.com/a/mud_forest) | 2.35 | 2.35 |
| `basalt` | `dark_rock_02` | Poly Haven (https://polyhaven.com/a/dark_rock_02) | 2 | 3 |
| `ash` | `burned_ground_01` | Poly Haven (https://polyhaven.com/a/burned_ground_01) | 1 | 1.5 |
| `lava_crust` | `rock_face_04` | Poly Haven (https://polyhaven.com/a/rock_face_04) | 2 | 3 |
| `snow` | `Snow006` | ambientCG (https://ambientcg.com/view?id=Snow006) | not checked | 3 |
| `ice` | `Ice004` | ambientCG (https://ambientcg.com/view?id=Ice004) | not checked | 6 |
| `rock_alpine` | `seaside_rock` | Poly Haven (https://polyhaven.com/a/seaside_rock) | 2 | 3 |
| `rock_brown` | `rock_face_03` | Poly Haven (https://polyhaven.com/a/rock_face_03) | 2.7 | 3.2 |
| `cliff_tan` | `rock_boulder_dry` | Poly Haven (https://polyhaven.com/a/rock_boulder_dry) | 1.8 | 2.7 |
| `gravel` | `rocky_trail` | Poly Haven (https://polyhaven.com/a/rocky_trail) | 2 | 2 |
| `sand_wet` | `damp_beach_sand_02` | Poly Haven (https://polyhaven.com/a/damp_beach_sand_02) | 1.87 | 1.87 |
| `shore_rocks` | `coast_sand_rocks_02` | Poly Haven (https://polyhaven.com/a/coast_sand_rocks_02) | 15 (a 4 m window of it) | 4 |
| `forest_soil` | `forest_ground_06` | Poly Haven (https://polyhaven.com/a/forest_ground_06) | 2.11 | 2.11 |
| `mud_leaves` | `brown_mud_leaves_01` | Poly Haven (https://polyhaven.com/a/brown_mud_leaves_01) | 1.3 | 1.3 |
| `roots` | `roots` | Poly Haven (https://polyhaven.com/a/roots) | 1.67 | 1.67 |
| `moss` | `leafy_grass` | Poly Haven (https://polyhaven.com/a/leafy_grass) | 2 | 2 |
| `snow_rock` | `snow_03` | Poly Haven (https://polyhaven.com/a/snow_03) | 2 | 2 |
| `basalt_scree` | `rock_ground_02` | Poly Haven (https://polyhaven.com/a/rock_ground_02) | 3 | 3 |
| `crust_cracked` | `mud_cracked_dry_03` | Poly Haven (https://polyhaven.com/a/mud_cracked_dry_03) | 1.5 | 1.5 |
| `scoria` | `terrain_red_01` | Poly Haven (https://polyhaven.com/a/terrain_red_01) | 2 | 2 |
| `canyon_strata` | `cliff_side` | Poly Haven (https://polyhaven.com/a/cliff_side) | 1.83 | 5 |
| `desert_gravel` | `sandy_gravel_02` | Poly Haven (https://polyhaven.com/a/sandy_gravel_02) | 2.53 | 2.53 |
| `cave_rock` | `lichen_rock` | Poly Haven (https://polyhaven.com/a/lichen_rock) | 2 | 2.4 |
| `sediment` | `gravel_ground_01` | Poly Haven (https://polyhaven.com/a/gravel_ground_01) | 3 | 3 |
| `mossy_outcrop` | `mossy_rock` | Poly Haven (https://polyhaven.com/a/mossy_rock) | 3 | 3 |
| `scree` | `rock_ground_02` | Poly Haven (https://polyhaven.com/a/rock_ground_02) | 3 | 3 |
| `alpine_soil` | `sparse_grass` | Poly Haven (https://polyhaven.com/a/sparse_grass) | 2 | 2 |
| `sand_dark` | `sand_02` | Poly Haven (https://polyhaven.com/a/sand_02) | 2.14 | 2.14 |
| `paving` | drawn (05_textures.py) | none | - | 6 |

The two ambientCG scans' own sizes were not checked against their source in this pass.

The textures are baked by `tools/matanui/05_textures.py`. Each colour is first moved to its material's mean in OKLab,
which keeps the scan's own range of lightness. Broad light and shade is then evened out (`even`, hardest for the sands
and the ash), so that a 2 m repeat does not show as a square. Each ground also has a height picture, used for
blending.

### Two grounds that still repeated (0.28.1)

The after pictures of 0.28.0 showed two grounds drawing a regular pattern from a few tens of metres, as they had in
0.27.0:

| Ground | What showed | Cause | What was done |
|---|---|---|---|
| `ash` (the slope above Ta-Wahi's beach) | Stripes, and a herringbone where two patches of the anti-tiling meet | `burned_ground_01` keeps a light band across its repeat. Its broad contrast was 11.5%, the highest of the 35 grounds | Evened over 0.1 m (`even` 0.97, `even_m` 0.1): 1.9%. Its twigs and char are kept |
| `sediment` (Onu-Wahi's slopes) | A lattice of pale dots | `rocks_ground_02` has a few large pale stones, one set every 2 m. Evening cannot remove a stone | Replaced by `gravel_ground_01`, a fine even gravel already in the asset cache, at its true 3 m |

Both were checked on captures from fixed cameras before and after (section 9: `t-ta-beach`, `ta-distant`,
`t-edge-ko-onu`). `05_textures.py` prints each ground's broad contrast (`broad`). After the change the highest are rock:
the canyon's strata at 6.3% (banded by nature), tan cliff and cave rock at 5.0%. Among the ground covers the highest
is the shore rocks' 5.4% (a 4 m window of boulders on sand), then mud with leaves at 3.0%.

## 4. Distant terrain: three scales of detail

In 0.27.0 the ground had two scales:
- **Near:** the photographs, which faded out between 30 and 140 m.
- **Beyond:** the far-view colour, which is the materials' means baked at 3 m and softened, plus a slow noise.

From Mount Ihu's summit, everything past about 140 m was a smooth wash of colour. The only forms in it were the
terrain's own shading.

Now there are three scales, laid over one another (`terrainMaterial.js`, shader version 10):

| Scale | What | Size | Where |
|---|---|---|---|
| **Micro** | Each material's photograph, at its true size (section 3) | 1.3-6 m a repeat | Faded out between 100 and 170 m (`look.detail`) |
| **Medium** | A layer of four aerial patterns (`look.medium`, the sheet's last two slots): bare rock (`rocky_terrain_03`), grassland with stony patches (`rocky_terrain_02`), wind-drawn sand (drawn: swells of 6-25 m crossed by drifts of 1.5-4 m), snowfield (`snow_field_aerial`) | 2-60 m forms; one reading repeats every 60 m and a second reading every 222 m (3.7 times larger, turned 0.9 rad) | Everywhere, near and far; weaker on faces past about 40° (down to 40% at 66°: it is read from above) |
| **Macro** | The far-view colour (`surface.png`), the land's slow variation (`look.vary`, 46 m noise), the strata on steep ground, the baked shadow | 3 m to the whole island | Everywhere |

How the medium layer is applied:
- Each material names the pattern it takes, and how strongly (`05_textures.py MEDIUM_OF`, exported as `med` in
  `island.json`). Grass takes the grassland pattern, sand the drifts, snow the snowfield, rock the slabs. The paving
  takes none.
- The pattern multiplies the ground's brightness by one plus its deviation from 0.5, times the material's amount.
  Its mean is 0.5, so on average the ground keeps its colour, and the hand-over to the far view does not move.
- The second reading is larger and turned against the first, so the two never line up, and a 60 m repeat does not
  show from the summit.

What keeps the repetition down:
- the medium layer described above;
- the anti-tiling patches of 0.27.0 (`antiTile`: a 13 m noise; each patch reads every material shifted, turned and
  scaled);
- the micro textures, now at their true size and four times the texels, so a repeat is 2 m of real ground and not
  a 2 m smear;
- the far-view colour, which carries the island's own variation at every distance.

Filtering:
- The texture array is mipmapped and read trilinearly (`LinearMipmapLinear`).
- Anisotropy is raised from 4 to 8 (`terrain.anisotropy`, capped by what the GPU offers).
- The higher anisotropy keeps the texture sharper at the grazing angles of a slope seen from the ground or from the
  summit. The mip chain averages the photograph instead of skipping texels, which is what shimmers.

The cost: the medium layer adds two texture reads per pixel of ground, from the same array texture, so there are no
new draw calls and no new programs. The per-material numbers fold into one uniform array (`uMatK`), which replaces
0.27.0's `uRock`.

## 5. Detail distances

How far each kind of thing keeps its detail. The figures for rocks, trees and plants come from running the game's own
rule (`propsData.js fadeEdges`) over every instance on the island. The p10/p50/p90 columns are over each category's
sizes, because a thing's reach grows with its size. `production/qa/evidence/env-overhaul/terrain/scripts/reach.mjs` produces them.

Each thing on the island is drawn in one of five forms, depending on distance:
1. its finest level (about 2,400 triangles for a scanned rock);
2. its middle level (about 880);
3. the merged masses ring (about 240);
4. the far ring (about 55);
5. the horizon sheet.

Here "detail" means the instanced levels 1 and 2; beyond them a thing is still drawn, as a merged mass.

| Category | The owner's target | 0.27.0: finest level / instanced to (p10/p50/p90, m) | 0.28.0 | Drawn at all to (both builds) |
|---|---|---|---|---|
| Ground (texture detail) | 100-150 m | photographs faded out between 30 and 140 m | between **100 and 170 m**; the medium layer to the horizon | the finest terrain mesh (3 m cells) within 195 m, 6 m cells to 510 m, 12 m to 1,140 m |
| Large rocks (4 m and over, 3,383) | 100-150 m | 10/10/36 / 60/60/160 | 16/16/48 / **86/116/240** | 320/494/1,164 m |
| Trees (12,648) | 80-120 m | 10/20/36 / 60/82/164 | 16/20/36 / **90/108/120** | the masses ring to 220 m, the far ring to 400 m, the horizon sheet to 1,700 m |
| Small props (rocks and snags under 4 m, 5,359) | 60-80 m | 10 / 60 | 16 / **80** | 120/182/300 m |
| Buildings (the villages) | 150-200 m | whole within 220 m, masses and lights to 560 m, silhouette to 2,500 m | unchanged: already past the target | 2,500 m |
| Small vegetation (53,604) | 30-50 m | 10 / 50/60/60 | unchanged: already past the target | 50/100/162 m |

Notes on the table:
- **The largest trees.** About one tree in ten is over 27 m across. In 0.27.0 these kept their instanced levels to
  160-240 m. Now they hand over to the masses ring at 120 m, the top of the target. That saving pays for raising the
  median tree from 82 to 108 m.
- **Rocks.** The small and middle-sized rocks gain the most: a 6 m boulder is instanced to 120 m (60 m before).

### Per category, configurable

`CONFIG.matanui.props.detail` now has a rule per category: `rock`, `tree` (crowned, lone and bare trees and logs)
and, optionally, `plant`. A category without its own rule keeps the general one. Each rule has two parts:
- `fine`: how far the finest level reaches;
- `near`: how far the instanced middle level reaches.

Each part is `[metres per metre of size, least, most]` (`propsData.js detailKinds`, `reachOf`). The ground's texture
reach is `CONFIG.matanui.terrain.look.detail`.

On a phone that struggles, lower these values first:
- `props.detail.tree.near[2]`;
- `props.detail.rock.near`;
- `terrain.look.detail`;
- `terrain.anisotropy`.

Nothing in the code depends on the particular values; the test that the rings meet the instances reads them
(`terrain-drawn.test.mjs`).

### Transitions and hysteresis (unchanged mechanisms)

- **Props:** each change of form is a dithered crossfade over a fifth of its distance, 3-60 m wide (`fade.band`).
  The two forms' shares always add to one, so there is no step and no double draw. The near ring is rebuilt every 6 m the viewer
  moves (`refresh`).
- **Terrain:** a tile splits within `split[level]` m and merges again only 1.12 times further out.
- **Villages:** a site keeps its level until it is 1.12 times past the line (`slack`).

## 6. Mount Ihu's geology

Mount Ihu was eroded as one smooth massif. From the ground and from its summit, its flanks read as smooth, rounded
slopes with no rock structure. Its grounds were whatever region's weight reached up them. That was snow, ice and grey
rock on Ko-Wahi's side, Po-Wahi's sandstone and dunes on the north, and Ga-Wahi's tan cliffs on the east (section 2).

### The relief (`01_terrain.py ihu_geology`)

These forms are cut into the mountain's own mass after the erosion. Mount Ihu's own rise is `ihu` in `terrain.npz`.
The forms fade out over its foothills.

They leave these unchanged:
- the routes and their shoulders;
- the villages' and the temples' grounds;
- the water and the lava;
- the summit's horn.

| Form | How | Size (`IHU_GEO`) |
|---|---|---|
| Strata ledges | Level benches with sheer bands between them, across the steep flanks, in patches. The bedding dips gently and wanders. A band is cut only where it spans 3-6 grid cells across the ground: 10 m bands 2-3 cells apart drew moiré corrugations on the 3 m grid. | Bands of 24 m (±25%); flanks pulled a quarter of the way to bench-and-face |
| Erosion runnels | Cut down the fall lines by the water draining off the mountain, at the grid's own scale. They are cut only in hollows, where a flank gathers its water: on a plane slope the drained area grows along every grid line alike, and an earlier version cut a hatching of straight, parallel runnels. | Up to 2.6 m deep; 19,904 cells (3 m) deeper than 0.3 m |
| Outcrops | Knobs of rock standing out of the convex crests and ridges | Up to 2.8 m |

The summit stays at 642.4 m and the mountain's footprint is unchanged. Cells were raised by up to 3.9 m and lowered
by up to 3.2 m (99% of changes within 2.8 m). All 68,724 changed cells lie on Ihu's own mass.

The island's surveyed routes are unchanged (`04_check.py`: every route's length, heights and steepest 10 m are
the same as before the geology). The landmarks' heights moved by at most 0.6 m.

### The grounds on it (`02_surface.py`)

Mount Ihu now has its own grounds wherever its rise passes 10 m, whatever region's weight reaches over it:

| Where | Ground |
|---|---|
| Faces past 38-50° | Grey rock (`rock_alpine`) |
| Slopes of 27-38° under them, at the foot of its crags, and down its runnels | Grey scree (`scree`, new) |
| High gentle ground, from 95-175 m | Alpine soil (`alpine_soil`, new): thin stony soil with sparse grass between the green lowlands and the snow |
| Ko-Wahi's own cold country | Ko-Wahi's own grounds: snow, snow among rock, ice in patches |
| Po-Wahi's sandstone and canyon walls, where they reach up its mass | Grey scree |
| Other gentle ground below the alpine band | The region's own: grass, jungle floor, ash, dune sand, gravel |

Snow accumulates where snow would:
- A hollow or a runnel holds snow on steeper ground (up to 6-8° steeper) and up to 30 m lower down.
- On a convex crest, where the wind takes it, the snow gives way to rock 6-8° sooner.
- The snowline still rises with the mountain, at about 0.43 of its height.

### What it is not

No climbing routes were added (the specification: "Do not implement permanent climbing routes yet"). The ledges and
outcrops are ground like any other. The slope-based climbing of 0.27.0 treats them as it treats any steep rock, and the
traversal survey re-runs on the new ground (section 10).

## 7. Performance

Measured with `tools/matanui/perfscenes.cjs --run` on both builds' web bundles (`dist-274`: 0.27.0; `dist-281`: 0.28.1,
byte-identical to the APK's), headless Chromium with SwiftShader at 1170 x 540. **Counts are exact for the frame; no
time here is a phone's, and no frame rate is claimed.** Each scene stands the fighter at a fixed place, lets the island
settle round him with the game's own camera, and reads the renderer's counters.

| Scene | Triangles 0.27.0 | 0.28.1 | Draw calls 0.27.0 | 0.28.1 | Instanced near (finest level) 0.27.0 | 0.28.1 |
|---|---|---|---|---|---|---|
| Ta-Wahi beach, the start | 450,949 | 466,249 | 208 | 216 | 23 (2) | 48 (3) |
| Ga-Koro, the great pad | 413,412 | 413,360 | 211 | 210 | 2 (0) | 2 (0) |
| Ga-Koro, the shore walkway | 210,387 | 221,166 | 116 | 118 | 49 (0) | 61 (1) |
| Ta-Koro, the bridge | 316,013 | 316,162 | 146 | 147 | 4 (0) | 5 (0) |
| Ta-Koro, the court | 174,823 | 181,563 | 97 | 100 | 0 (0) | 4 (0) |
| Po-Koro, the middle | 202,502 | 246,938 | 90 | 92 | 12 (0) | 33 (0) |
| Ko-Koro, the plaza | 279,545 | 382,018 | 130 | 137 | 36 (0) | 108 (0) |
| Le-Koro, the plaza | 495,874 | 407,969 | 164 | 170 | 230 (0) | 156 (0) |
| Le-Wahi, deep forest | 84,026 | 84,958 | 78 | 77 | 285 (31) | 293 (31) |
| Ga-Wahi, the harakeke | 266,771 | 274,735 | 148 | 150 | 402 (69) | 420 (72) |
| Kini-Nui, the platform | 457,126 | 542,457 | 167 | 180 | 103 (0) | 147 (0) |
| Onu-Koro, the plaza (underground) | 60,775 | 60,775 | 16 | 16 | 4 (0) | 67 (0) |

- **The longer detail distances cost triangles where rocks and conifers stand:** Ko-Koro's plaza +102k (+37%),
  Kini-Nui +85k (+19%), Po-Koro +44k (+22%). Le-Koro's plaza draws 88k fewer: its largest trees now hand over to the
  merged ring at 120 m (they were instanced to 164 m).
- **Draw calls move by 13 at most** (Kini-Nui 167 to 180); programs are 90 on both builds.
- **The fixed-camera pictures** (`production/qa/evidence/env-overhaul/terrain/compare/numbers.md`, 21 cameras) show the
  same: the heaviest view is Ko-Wahi's distant camera at 758,539 triangles (657,020 on 0.27.0) and the most draw calls
  are 232 (234). Both stay under the ceiling the environment overhaul set, 1.05 M triangles and 304 draw calls.
- **Memory.** Textures the scene refers to: 168.7 MB (163.3): the ground array grew by three materials. The island's
  geometry buffers: 47-80 MB by scene (46-75). The JS heap in the world after a full collection: 74.3 MB (74.2); the
  array buffers' backing stores 229.6 MB (223.5).
- **Loading.** The island's data decoded in 1.86 s (1.80 s) and the world entered in 1.10 s (0.96 s) on the desktop.

Streaming, the island moved past a viewer in a straight line for 420 m at three speeds (CPU milliseconds a frame of the
island's update, median / 95th percentile / worst; what was built on the way):

| Run | m/s | update 0.27.0 | update 0.28.1 | blocks built | terrain tiles built |
|---|---|---|---|---|---|
| through Le-Wahi | 7 | 0 / 0.2 / 11.7 | 0 / 0.2 / 16.2 | 22 = 22 | 28 = 28 |
| | 14 | 0 / 0.2 / 9.4 | 0 / 0.2 / 11.6 | 14 = 14 | 17 = 17 |
| | 28 | 0 / 0.6 / 9.1 | 0 / 0.5 / 13.7 | 14 = 14 | 13 = 13 |
| Ga-Wahi to Ga-Koro | 7 | 0 / 0.2 / 8.7 | 0 / 0.2 / 6.8 | 57 = 57 | 45 = 45 |
| | 14 | 0 / 0.5 / 4.8 | 0 / 0.6 / 6.6 | 53 = 53 | 37 = 37 |
| | 28 | 0 / 1.6 / 5.7 | 0.1 / 1.4 / 8.3 | 57 = 57 | 37 = 37 |

The same blocks and tiles are built on both builds; the median and 95th-percentile costs are the same. The worst single
frame is longer on 0.28.1 in four of the six runs (by 2-5 ms on the desktop): a block's things are now seated on each
terrain level when it is built.

## 8. What was not changed

The specification's section 8 lists what must not change. The code that drives each of these is untouched:

- **The island.** Its size (about 4.0 x 2.4 km), its coastline, its rivers and lakes, and every route stay as they
  were. `04_check.py` measures each route's length, climb and steepest step: all identical before and after.
- **Mount Ihu.** The summit stays at 642.4 m, with the same footprint and landmarks. The new geology moved the ground
  on the mountain's mass only, by +3.9 m at most and -3.2 m at the least, and by less than 2.8 m in 99 cells of
  100. Four landmarks' heights moved (`04_check.py`): the Onu-Kini's by 0.55 m (its stand moved 3 m along the
  ground), the others by 0.03 m or less.
- **The villages.** Their layout, their kits and their architecture are unchanged. Their masonry is now drawn with
  the new stone textures at each scan's true size (`structures.stoneScale` 1). Before, it repeated every 4 m.
- **Characters and play.** The characters, combat, animations, movement rules and values, the camera and the map
  code are unchanged: no file of theirs changed, and of `CONFIG` only the terrain, props, structures and ground-impact (`surfaces`, three new materials) entries did. Each
  fighter's feet stand on the ground as it is drawn: `Heightfield.height` now reads the drawn triangles instead of
  interpolating between them. Off the drawn surface, the old ground differed by at most half a cell's twist. The
  surveys of where a body can go were re-run on the new ground (section 10).
- **Water and lava.** Their animations and meshes are unchanged. The water and lava data are re-exported from the
  same pipeline.
- **The optimisation systems.** Nothing was turned off:
  - the terrain's quadtree, its split distances and its hysteresis;
  - the props' five representations, rings and view culling;
  - the villages' three levels;
  - the per-frame build budgets.

  The detail distances are longer, but within the same systems (section 5).

## 9. Before and after

`production/qa/evidence/env-overhaul/terrain/compare/` holds 21 sheets, 0.27.0 above 0.28.1 at the same camera, hour
and resolution (`tools/matanui/envshots.cjs`, `tools/matanui/envcompare.py`), and `numbers.md`, the renderer's counters
of every picture. All 0.28.1 pictures were taken on the final build. Three cameras of the first set stood under the
new ground; they were moved and both builds retaken.

Looked at closely, and what they show:

| Sheet | 0.27.0 | 0.28.1 |
|---|---|---|
| `t-ta-beach` | the ash ground repeats as a herringbone every 2 m | one even ground: the ash scan is evened over 0.25 m before it is laid |
| `t-edge-ko-onu` | the sediment ground shows its scan's lattice | gone |
| `t-hura-slope` | tan desert cliffs and beige ground on Ihu's east slope above the Hura-Mafa | grey rock, scree and alpine soil; the cliffs are grey |
| `t-hura-river` | blue and yellow rims along the river's material borders | the borders keep their own hue |
| `t-ihu-summit-ga` | from the summit, the slopes are flat colour past 140 m | the medium layer's forms carry to the horizon |
| `t-ko-slope-ga` | rocks hang over the coarse ground far off | seated on the level that is drawn |

The other fifteen sheets (`ga-*`, `ko-*`, `le-distant`, `po-distant`, `ta-distant`, `t-edge-ga-ko`, `t-edge-ga-po`,
`t-edge-le-ko`, `t-edge-ta-ga`, `t-ga-grass`, `t-ihu-mid`, `t-ihu-summit-down`, `t-ihu-summit-le`) are there for the
owner to judge; this report makes no claim about them beyond their numbers.

## 10. Validation

### Unit tests

859 tests pass on 0.28.1 (`npm test`), 19 more than 0.27.0's 840. The pass's own:

| File | What it holds | On 0.27.0 |
|---|---|---|
| `tests/unit/world/terrain-placement.test.mjs` | ice crystals only on cold ground; desert stone only in Po-Wahi, none on Mount Ihu; no desert rock in Ihu's ground above 100 m within 900 m of its summit | all 3 fail: 81 crystals on warm ground; 175 desert-stone rocks on Ihu; 1,674 cells of desert rock in its ground |
| `tests/unit/world/props.test.mjs` (2 new) | a rock rests on the lowest drawn ground along its whole outline, not only at its corners; each kind of thing keeps its detail as far as its own reach says, and the rings still meet it | both fail |
| `tests/unit/world/terrain-drawn.test.mjs` | the ground's height is the drawn triangles'; `drawnHeight` at each terrain level; the map of drawn levels; a thing far off follows the coarse ground drawn under it; every instance within the ground drawn at 6 m or finer | cannot run: the functions are new |
| `tests/unit/world/terrain-bend.test.mjs` | at a border the near textures keep their own hue (the blue and yellow rims), and still follow the far view's brightness | cannot run: the function is new |
| `tests/unit/world/terrain-look.test.mjs` (4 new) | each material read at its own true size; the medium layer read and compiled out without one; one rock, impact and texture slot per material | cannot run: the functions are new |

"On 0.27.0" is each test file of this pass run on 0.27.0's code and data (a worktree of `d12ca32`, the files copied in).
The data tests fail there on the defects they guard against. The two placement rules found late in the pass (the cliff
runs reaching from Po-Wahi and the sandstone ground on Ihu's mass, section 2) were each seen failing on the pass's own
earlier data before their fix.

### The island's checks, re-run on the new ground

| Check | Result |
|---|---|
| `04_check.py`: the routes (length, heights, steepest 10 m) | identical to 0.27.0's, route for route |
| `04_check.py`: the landmarks | four moved by the geology: the Onu-Kini by 0.55 m (its stand moved 3 m along the ground), three by 0.03 m or less |
| `walkcheck.mjs --strict`: every village and landmark, walked into and out of by five body sizes (a villager to Dreadnought), every climb and stair | passes (exit 0), as on 0.27.0 |
| `traversecheck.mjs --write`: the island's climbs and vault obstacles surveyed for the three fighters | 56 climbs (55 on 0.27.0), all pass; 34 vault obstacles (36); 5 places without a climb (6) |
| `collisionaudit.mjs --props --placed --strict`: what stops a body against what is drawn, at every village and landmark, for every model, and for every placed rock and giant where it stands | the same as 0.27.0's (run on both builds' code and data): the same 10 places at the villages and landmarks where a body is stopped with nothing drawn (Ga-Koro 1, Le-Koro 4, Kini-Nui 3, the Onu-Koro gate 2), none new; every model's pieces as before; placed props with samples standing off more than 0.35 m from what is drawn 2.95% (2.83%), with 114 more placed |

The survey's changes, region by region (climbs / vault obstacles):

| | Ta | Ga | Po | Le | Ko | Onu | Kini-Nui |
|---|---|---|---|---|---|---|---|
| 0.27.0 | 8 / 6 | 3 / 6 | 13 / 6 | 6 / 6 | 18 / 6 | 4 / 6 | 3 / 0 |
| 0.28.0 | 8 / 6 | 4 / 4 | 13 / 6 | 6 / 6 | 18 / 6 | 4 / 6 | 3 / 0 |

Ga-Wahi's three ice-crystal vault obstacles went with the ice crystals on its grass (section 2); the survey found a
boulder in their place for one of them, so it has four. It gained a climb, `ga_c04` (324, -487), at one of the places
that had none.

### In the game, the three fighters

`tools/matanui/locationcheck.cjs` drives each fighter through 42 checks in the built game: every region's climbs
(approach, climb, sideways, the top), a vault obstacle in each region, the swims and dives, the lava, the villages'
entries. On 0.28.0: Toaku 42 of 42, Dreadnought 42 of 42, Super Tahu 41 of 42. His failure was Ko-Wahi's vault
obstacle, `ko_v01`: the survey had chosen a rock 1.13 m high, over his limit, because it tried each obstacle with the
fighters' vault only. 0.28.1's survey chooses an obstacle every fighter gets over (by vault or by leap), and names
which each uses; the six vault checks and the page check were re-run on 0.28.1 for each fighter: 7 of 7, three times.
The other 35 checks were not re-run on 0.28.1: its changes are two ground textures and the survey.

## Limitations, and what to check on the phone

1. **No phone was measured.** Every frame time in this report is a desktop CPU's, with software WebGL. The counts
   (triangles, draw calls, programs, memory) are exact for the frame, and the owner's own screenshots of 0.27.0 show
   what the S24 did with 162k-624k triangles and 98-189 draw calls. 0.28.1 draws 61k-542k triangles and 16-216 draw calls at the measured scenes, and up to 759k triangles at the fixed cameras (section 7). On the phone, turn on PERF (pause →
   PERF, or F3) at the places of the owner's screenshots: the beach where the journey starts, the Hura-Mafa's slopes,
   Ihu's foothills and its summit.
2. **If a frame is too heavy on the phone,** lower these, in this order (`src/js/config.js`, section 5):
   `matanui.props.detail.tree.near[2]` (120 m: the largest trees' instanced reach), `matanui.props.detail.rock.near`,
   `matanui.terrain.look.detail` (where the photographs fade, [100, 170] m) and `matanui.terrain.anisotropy` (8). Each
   is read at load; none needs a pipeline run.
3. **The textures are 512 px a material on the GPU.** The scans are 1K; the sheet the game ships holds each at
   512 x 512 (4.4 MB, as before), and the GPU array grows from 42.7 to 48.0 MB. Close up, a ground cover now shows
   170-260 texels a metre (85 before). A 1K sheet would quadruple both the download and the GPU memory; it was not
   done.
4. **Far off, a seat is as exact as the level drawn there, within two limits.** Each thing is seated afresh on each
   coarse level's own ground (its whole outline, on that level's lattice) and moved onto the level the terrain draws
   at its middle. The move is stored in steps of 0.125 m and within 15.9 m either way. A thing whose outline straddles
   the border between two levels follows the one at its middle, so the edge of its foot over the other level can sit
   up to the two levels' difference off it there, for as long as that border lies under it.
5. **The collision of placed rocks is their fitted pieces, as in 0.27.0.** What stops a body is the fitted pieces of 0.27.0, set at the new seats. The collision
   audit finds what it found on 0.27.0 (section 10): the same 10 places at the villages where a body is stopped with
   nothing drawn, and about 3% of the samples round the placed rocks and giants standing more than 0.35 m off the
   drawn rock. This pass did not refit them.
6. **Mount Ihu's new ground forms are ground, not routes.** No climbing routes were added (the specification asks not
   to). The ledges and outcrops are climbed wherever the slope-based climbing of 0.27.0 finds a face, like any other
   steep rock.
7. **Older limits stand.** From the corrective pass: pushing on past a summit slides a fighter back over the brink in
   16 of 1,155 tries. The water's and lava's far meshes (62-67k triangles a frame at Ga-Koro and Po-Koro) are as they
   were. `design/mata-nui/MATA_NUI_REMAINING_WORK.md` lists both.

## How to regenerate

The island's data: `tools/matanui/` in this order: `01_terrain.py`, `02_surface.py`, `09_structures.py`,
`06_scatter.py`, `08_chart.py`, `04_check.py`, `05_textures.py`, `03_export.py`. Then the surveys:
`node tools/matanui/walkcheck.mjs --strict` and `node tools/matanui/traversecheck.mjs --write`. Then
`npm run build:web && npm test`. `05_textures.py` needs the scans in `tools/envassets/cache/`
(`python3 -I tools/envassets/fetch.py` downloads them from the manifest).
