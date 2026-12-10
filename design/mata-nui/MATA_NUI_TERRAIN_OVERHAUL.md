# Mata Nui: the terrain, asset placement and texture quality overhaul

This is the report of the owner's specification "MATA NUI - TERRAIN, ASSET PLACEMENT AND TEXTURE QUALITY OVERHAUL". It
has 10 sections and came with nine phone screenshots of 0.27.0, taken at 1170 x 540 on the owner's Samsung Galaxy S24.
Their F3 overlay showed 60 FPS at 162k-624k triangles and 98-189 draw calls. The work ships in build **0.28.0
(versionCode 36)**.

The specification concerns the terrain and its rendering only. The island's size and coastline, the villages and their
architecture, the characters, combat, animation, movement, the camera, the map, and the water and lava animations are
as they were. Mount Ihu keeps its summit (642.4 m), its footprint and its landmarks.

- **Baseline:** 0.27.0 (versionCode 35), the code of `d12ca32` (HEAD `7920a19` changed only documents). Its web build
  `dist-274` is the APK's. Every "before" picture and number comes from it.
- **Commits:** @@COMMITS@@
- **Status: in progress.** The sections still marked `@@...@@` (performance, pictures, validation, limitations, the
  summary) are written once the after captures and the performance runs on the final build are done.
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

@@GLANCE@@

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

@@PERF@@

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

@@PICTURES@@

## 10. Validation

@@VALIDATION@@

## Limitations, and what to check on the phone

@@LIMITS@@

## How to regenerate

The island's data: `tools/matanui/` in this order: `01_terrain.py`, `02_surface.py`, `09_structures.py`,
`06_scatter.py`, `08_chart.py`, `04_check.py`, `05_textures.py`, `03_export.py`. Then the surveys:
`node tools/matanui/walkcheck.mjs --strict` and `node tools/matanui/traversecheck.mjs --write`. Then
`npm run build:web && npm test`. `05_textures.py` needs the scans in `tools/envassets/cache/`
(`python3 -I tools/envassets/fetch.py` downloads them from the manifest).
