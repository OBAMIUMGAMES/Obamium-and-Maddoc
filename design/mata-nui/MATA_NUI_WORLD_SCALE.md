# MATA NUI — World Scale and Measurement System

**BIONICLE ITALIA: BRAWLERS**, game version **0.27.0**, measured on commit `7f38a94` (2026-12-10).
This audit only inspected the game. It changed nothing in it: no code, no asset, no config.

This is the first of four companion deliverables:

| File | What it holds |
|---|---|
| `MATA_NUI_WORLD_SCALE.md` (this file) | units, axes, Blender conversion, terrain grid, island, sea level, mountains, multipliers, characters, traversal limits, landmarks, water bodies, waterfalls |
| `MATA_NUI_VILLAGE_MEASUREMENTS.md` | the six villages and Kini-Nui: the comparison table, then one section per village |
| `MATA_NUI_ASSET_CREATION_GUIDELINES.md` | how to build replacement assets in Blender that drop into the game at the right scale |
| `MATA_NUI_VILLAGE_MEASUREMENTS.json` | every number in machine-readable form, with its kind and source |
| `scale-reference/` | the annotated pictures (orthographic and in-game) and the kit sheets |

## 0. How to read the values

Every value has one of three tags:

| Tag | Meaning |
|---|---|
| **[M] measured** | read directly from the game: island.json, the height / fluid grids, the kit GLBs (lod0 vertex bounds, triangle counts), src/js/config.js, or the running game (charprobe.cjs, ingame.cjs). Exact to the source data's own rounding. |
| **[C] calculated** | derived from measured values by the formula given beside it (areas, extents of transformed geometry, spacing, bearings, sums). Exact for the data; the method is stated. |
| **[R] recommended** | a design limit for replacement assets, derived from the fighters' measured sizes and the traversal rules (formula given). Not a property of the current game. |

Where a feature does not exist in the game, it is written **ABSENT**. Nothing is estimated where it could be computed.

The audit tools are in `tools/matanui/scaleaudit/` and are read-only. This is how to regenerate everything:

```
python3 tools/matanui/scaleaudit/measure.py <measure.json>
node tools/matanui/scaleaudit/charprobe.cjs <repo>/dist <chars.json>   (after npm run build)
blender -b --factory-startup -P tools/matanui/scaleaudit/render_views.py -- <measure.json> <views-dir> <village>
python3 tools/matanui/scaleaudit/annotate.py <measure.json> <views-dir> <out-dir>   (labels the ortho pictures in metres)
node tools/matanui/scaleaudit/ingame.cjs <measure.json> <views-dir> <shots-dir> > ingame.jsonl
python3 tools/matanui/scaleaudit/annotate_ingame.py ingame.jsonl <shots-dir> <out-dir>   (labels the in-game pictures)
python3 tools/matanui/scaleaudit/build_deliverable.py <measure.json> <chars.json> <views-dir> <ingame.jsonl> <out.json>
```

## 1. Units and coordinate system

| Item | Value |
|---|---|
| Game unit | **1 three.js unit = 1 metre** [M] (`tools/matanui/world.py`: "the game's unit is the metre") |
| Blender unit | **1 Blender unit = 1 metre**: Unit System Metric, Unit Scale 1.0, glTF export scale 1.0 [R] |
| Handedness | right-handed, **y up** [M] |
| Axes | **+x = east, +y = up, +z = SOUTH**, so north = −z [M] (`world.py` docstring; `map_to_world`) |
| Compass bearing | `bearing = atan2(dx, −dz)`: 0° = north, 90° = east, 180° = south, 270° = west [C] |
| Sea level | **y = 0** [M] (`world.py` SEA_LEVEL). The sea is the plane y = 0 wherever the ground is below it; it is not stored in the fluid grid |
| Origin | the map point (500, 500) of the reference map [M] (`ORIGIN`) |

### 1.1 Converting between the game and Blender

Blender is right-handed and **Z up**. The two frames are related by a proper rotation, so no mirroring happens and face winding is kept:

```
Game -> Blender:   X_b = x        Y_b = -z        Z_b = y
Blender -> Game:   x   = X_b      y   = Z_b       z   = -Y_b
Lengths:           1 game unit = 1 m = 1 Blender unit (no scale factor anywhere)
Blender +Y = north, Blender +X = east, Blender +Z = up
```

- **The glTF exporter does this for you.** With "+Y Up" ticked (the default), Blender's exporter writes `(X_b, Z_b, −Y_b)`, which is exactly the game's `(x, y, z)` [M]. This was checked with Blender 4.0.2, a test cube and its exported accessors.
- **Yaw.** A piece's yaw ψ (radians) turns it about +y. In Blender the same turn is a rotation of **+ψ about +Z** (same sign) [C]. Check: ψ = 90° takes local +x (east) to −z (north) in the game, and Blender's +90° about Z takes +X to +Y (north).
- **Bearing in Blender:** `bearing = atan2(ΔX_b, ΔY_b)` [C].
- **Placing a game object in a Blender scene** (for previews or layout work): location = `(x, −z, y)`, rotation Z = ψ, scale = s. Example: Ta-Koro's reference hut `koro_ta/hut_a` stands at game (831.38, 13.98, 129.57), yaw −0.8052 rad. In Blender that is location (831.38, −129.57, 13.98) with rotation Z −46.13° [C].
- **Map units → metres:** `x = (u − 500) × 2.96`, `z = (v − 500) × 2.96`, so `X_b = (u − 500) × 2.96`, `Y_b = −(v − 500) × 2.96` [M] (`world.py map_to_world`). `tools/matanui/layout.py` holds the authored layout in map units (u grows east, v grows south).

### 1.2 How geometry gets its size in the game (GLB import and per-asset scaling)

| Kind of asset | File | How its size reaches the world |
|---|---|---|
| **Village and temple pieces** (walls, huts, pads…) | `assets/world/kits/koro_*.glb`, `kini_nui.glb` | Vertices are in metres. The reader (`src/js/world/propsData.js parseKit`) reads nodes named `<model>__lod<n>` and **ignores node transforms** (translation, rotation, scale). Each placed piece then gets `world = (x + (lx·cosψ + lz·sinψ)·s, y + ly·s, z + (−lx·sinψ + lz·cosψ)·s)` (`structuresData.js mergeSite`), where `s` is the piece's own scale from `09_structures.py` (default 1). [M] |
| **Playable characters** | `assets/models/toaku.glb`, `tahu.glb`, `dreadnought.glb` | The rig is scaled at runtime to the configured body height: `rig scale = height / source-model height` (section 4). [M] |
| **Props** (rocks, trees, plants) | `assets/world/kits/rocks.glb`, `flora.glb`, `scan_rocks.glb`, `ta/ga/le/ko.glb` | Same kit reader. Each instance gets a scale drawn from its model's range in `island.json props.models[].scale` (for example `cliff_namaqua_a` 0.9–1.6). [M] |
| **Terrain** | `assets/world/matanui/height.bin` + `island.json grid/height` | A heightfield, not a mesh asset (section 2). [M] |

Piece scales that differ from 1 in the villages today [M]. Every other piece is at 1.0.

| Village | Pieces placed at their own scale |
|---|---|
| Po-Koro | rock ring: `pinnacle_a` 0.726–1.321, `pinnacle_b` 0.735–1.343, `pinnacle_c` 0.727–1.448, `rock_a` 0.515–1.492 |
| Ko-Koro | ice ring: `slab_a` 0.96–1.531, `slab_b` 0.94–1.586, `slab_c` 0.86–1.252; `spire_a` 0.576–1.25; towers 0.85–1.15 |

## 2. Terrain heightfield

| Item | Value |
|---|---|
| Sample spacing | **3 m** [M] (`world.py` CELL; `island.json grid.cell`) |
| Samples | **1025 × 1569** (x × z) [M] |
| Grid span | x -1,536 … 1,536, z -2,352 … 2,352, i.e. **3,072 × 4,704 m** [M] |
| Sample position | `x = -1,536 + 3·i`, `z = -2,352 + 3·k` [M] |
| Height encoding | int16 rows, delta-coded; height = -40 + q × 0.02 m, so the resolution is **2 cm**; max 642.41 [M] (`island.json height`; `heightfield.js decodeHeights`) |
| Between samples | bilinear (`heightfield.js Heightfield.height`) [M]. Since 0.28.0: the two flat triangles the terrain tiles draw across each cell, the diagonal alternating with the cell's parity (`heightfield.js cellTriangle`; `design/mata-nui/MATA_NUI_TERRAIN_OVERHAUL.md`) |
| Render tiles | 32 × 32 cells = **96 × 96 m** [M] (`world.py`: "tiles of 32 × 32 cells") |
| Fluid grids | `fluid.bin` (kind per sample: 0 none, 1 water, 2 lava) and `fluidh.bin` (surface level, same encoding) on the same 3 m grid [M] |
| Ground material grid | `mat.bin`: one of 32 materials per sample [M] (35 since 0.28.0: `scree`, `alpine_soil`, `sand_dark`). Climbing is barred on 9 `lava_crust`, 16 `paving` and 17 `sand_wet` |
| Ground texture density | 512 px per 6 m tile, which is **85.3 px/m** (`05_textures.py` SIZE 512, TILE_M 6.0) [M]. Since 0.28.0 each photographed material repeats at its scan's own size, 1.3-6 m (island.json `tile`): **85-390 px/m**, most 170-260 px/m (`MATA_NUI_TERRAIN_OVERHAUL.md`, "Ground textures") |
| Region grid | 24 m cells, 129 × 197 [M] (`island.json regions`) |
| Map chart | 2 m per pixel, 1536 × 2352 px [M] (`island.json chart`) |
| Terrain height range | **-40 … 642.4 m** [M] |

**What a 3 m grid means for a village.** A terrain feature narrower than about 6 m (two cells) cannot be made in the heightfield. Moats, trenches, plinths and steps must be modelled as kit geometry and decks. The game already does this: Ta-Koro's bridge, Ko-Koro's terrace and stairs, and Le-Koro's ramp are all decks.

## 3. The island

| Item | Value |
|---|---|
| Land bounds (ground ≥ sea level, or under fresh water or lava) | x -1,185 … 1,221, z -2,076 … 2,232 [C] |
| Land extent | **2,409 m east–west × 4,311 m north–south** [C] |
| Land area | **4,986,585 m²** (≈ 4.99 km²; samples × 9 m²) [C] |
| Fresh water / lava surface | 164,619 m² / 94,716 m² [C] |
| Sea level | y = 0 [M] |
| Lowest terrain | -40 m (sea floor at the grid's floor) [M] |
| Highest terrain sample | **642.4 m** at (-270, -102), the summit of Mount Ihu [M] |

### 3.1 The mountains

| | Mount Ihu | Mangai volcano |
|---|---|---|
| Landmark point (x, z) [M] | (−266.4, −88.8) | (14.8, 384.8) |
| Height at the landmark point [M] | 627.34 | 316.41 (the crater) |
| Highest terrain | **642.4 m** at (−270, −102), 13.7 m from the landmark point [M/C] | rim **379.96 m** at (60, 417) [C: highest sample within 300 m] |
| Crater | ABSENT | radius **55.5 m** [M] (`island.json mangai`); floor 256.86 m [C: lowest sample within 55.5 m]; lava surface 317.76 m [M] |
| Authored target [M] (`layout.py`) | summit height 700 m ("about 650 m as built"); seven ridges | height 420 m, crater depth 62 m |
| Owner's target [M] (`layout.py` comments) | 600–700 m | 350–450 m |

### 3.2 Multipliers (`tools/matanui/world.py`)

| Constant | Value | What it means |
|---|---|---|
| `SCALE` | **2.96 m per map unit** | the island's size. Every map-unit coordinate is multiplied by it |
| `REF_SCALE` | 1.6 | the scale of the island's first build |
| `GROW` | 2.96 / 1.6 = **1.85** | how much longer every geographic length is than at the first build: mountain feet, region borders, river bends, noise wavelengths |
| `RISE` | **1.35** | how much higher ordinary relief stands than at the first build. Smaller than GROW, so slopes became gentler. The two mountains have their own heights in `layout.py` |
| What does **not** scale | — | anything sized for a body: route floors, wading depths, beach berms, every village piece, every character |

Routes between places are cut into the terrain by `01_terrain.py`. Each has a floor **13 m wide** (`ROUTE_FLOOR` = 6.5 m half-width: "room for the largest fighter to pass another"), a grade of at most **0.36** (rise/run), and keeps **18 m** from the waterline [M].

## 4. Character scale

The playable fighters are **Toaku, Super Tahu and Dreadnought** (`src/js/characters.js`; a fourth roster slot is locked). **Toaku (3.6 m) and Dreadnought (5.2 m) are the reference bodies** for every building, door, passage and platform. A non-playable, villager-sized figure ("Tonua", 1.75 m, r 0.45, `config.js tonua`) stands in the pictures for human scale. `world.py` sets this: "villagers of half Toaku's height are of human size".

All three bodies are a **vertical capsule of height H and radius R**, with the feet at the body's position. The collider and the rig share H.

### 4.1 Source model vs in-game

| | Toaku | Super Tahu | Dreadnought |
|---|---|---|---|
| Game height H (config; the collider and the rig) [M] | 3.6 m | 3 m | 5.2 m |
| Collider radius R (vertical capsule) [M] | 0.9 m | 0.75 m | 1.35 m |
| Source-model height (rig before scaling) [M] | 1.7 m | 1.7 m | 1.89 m |
| Rig scale = H / source height [C] | 2.1176 | 1.7647 | 2.7513 |
| Rendered idle bounds x × y × z (width × height × depth, facing +z) [M] | 1.608 × 3.535 × 1.115 m | 1.643 × 3.003 × 0.865 m | 3.048 × 5.282 × 1.396 m |
| Walk speed [M] | 1.2 – 3.3 m/s | 1 – 2.8 m/s | 0.9 – 2.6 m/s |
| Run / sprint speed [M] | 6.8 / 10.6 m/s | 7.4 / 9.4 m/s | 5.6 / 9.5 m/s |
| Jump take-off velocity [M] | 10.5 m/s | 10 m/s | 9.5 m/s |
| Standing jump apex (feet over take-off) [M] | 1.843 m | 1.65 m | 1.467 m |
| Running jump apex [M] | 2.045 m | 1.956 m | 1.467 m |
| Double jump apex (second press at the first apex) [M] | 4.744 m | 1.65 m | 1.467 m |
| Running jump distance (take-off to landing) [M] | 5.94 m | 5.55 m | 4.29 m |
| Catch height: hands reach a ledge this high from the ground [M] | 4.522 m | 3.506 m | 6.01 m |
| Mantle rise (a pull-up lifts the feet this much) [M] | 3.082 m | 2.558 m | 3.978 m |
| vaultMax (× H) / vaultDepth [M] | 0.58 / 2.2 m | 0.55 / 1.8 m | 0.5 / 2.8 m |
| leapMax (× H) / leapDepth [M] | 0.3 / 3.2 m | 0.3 / 2.6 m | 0.3 / 3.6 m |
| Dive depth [M] | 3.6 m | 3 m | 5.2 m |
| Lava damage multiplier [M] | 1 | 0 | 0.7 |

How each row was measured [M]:
- **Heights, radii, speeds and traversal factors** were read from `src/js/config.js`.
- **Source height, rendered bounds, apexes, distances and catch heights** were measured in the running game (`tools/matanui/scaleaudit/charprobe.cjs`, game stepped at 60 Hz):
  - The probe presses jump, steps the game in 1/60 s ticks and records the highest point the feet reach. The running jump comes after 1.5 s of running forward.
  - Only Toaku's jump is his own thruster jump (`src/js/traversal/traverser.js`, `ownJump`), which takes a second press. A second press does nothing for Super Tahu and Dreadnought, so their "double" apex equals their single apex.
  - The measured apexes are lower than the ballistic v²/2g of §4.2: the game's jump is not a pure ballistic arc from the take-off velocity.
- **Rendered idle bounds** are the skinned mesh's box in the idle pose: x is the shoulder or arm span, z the depth. They differ from H by the rig's pose: Toaku's idle is 3.535 m against H 3.6.

### 4.2 Derived reach and clearance [C]

| | Toaku | Super Tahu | Dreadnought |
|---|---|---|---|
| Diameter = 2R | 1.8 m | 1.5 m | 2.7 m |
| Highest obstacle vaulted = vaultMax × H | 2.088 m | 1.65 m | 2.6 m |
| Lowest obstacle that needs a vault = max(stepUp + 0.05, 0.12 H) | 0.65 m | 0.65 m | 0.65 m |
| Highest obstacle simply jumped over = leapMax × H | 1.08 m | 0.9 m | 1.56 m |
| Ledge heights for Jump To Hang = [0.72, 1.3] × catch height | 3.256 – 5.879 m | 2.524 – 4.558 m | 4.327 – 7.813 m |
| Theoretical apex v²/2g (g = 26) | 2.12 m | 1.923 m | 1.736 m |
| Water depth that makes him swim = 0.55 H | 1.98 m | 1.65 m | 2.86 m |
| Water depth he stands up in = 0.42 H | 1.512 m | 1.26 m | 2.184 m |
| Headroom a mantle needs over the top = 0.85 H | 3.06 m | 2.55 m | 4.42 m |

**Answers to the brief's three questions, per fighter** [M/C]:

| | Toaku | Super Tahu | Dreadnought |
|---|---|---|---|
| Maximum jump height (feet over take-off) | 1.843 standing, 2.045 running, **4.744 double** | 1.65 standing, 1.956 running | 1.467 |
| Maximum vaultable obstacle | **2.088 m** high, ≤ 2.2 m deep | 1.65 m, ≤ 1.8 m deep | **2.6 m**, ≤ 2.8 m deep |
| Maximum reachable climbing ledge from the ground (Jump To Hang) | **5.879 m** | 4.558 m | **7.813 m** |

- A ledge is caught in the air when the hands pass within 0.75 m of it (`climb.grabWindow`) [M]. So Toaku, with his double jump, can catch ledges above 5.879 m from a jump. That was not measured.
- Any height can be climbed on a registered climbing route or a climbable natural face (section 5).

## 5. Traversal rules that constrain architecture

Source: src/js/config.js (ground ~l.826, traversal ~l.1110-1262); src/js/world/ground.js; src/js/traversal/probes.js.

| Rule | Value [M] |
|---|---|
| Gravity | 26 m/s² |
| Step up without a jump | **0.6 m** (step down 0.9 m, snap down 0.6 m) |
| Walkable slope | full speed to rise/run **0.7** (35°); hardest walked **1** (45°); slides down above **1.2** (50.2°) |
| Wading depth | 1 m |
| Headroom under a deck | 1.6 m of clearance over the feet lets a body pass below a deck (`ground.js`) |
| Vault probe | looks 2.6 m ahead; clears the top by 0.9 × H; lands within 2.5 m |
| Climbing | reach 1.1 m, jump reach 0.6 m; climbable natural face: ≥ 1 rise/run (45°) for ≥ 1 m, ≥ 2.4 m wide, not on 9 lava_crust, 16 paving, 17 sand_wet |
| Water | swims at 0.55 × H deep; stands at 0.42 × H |
| Lava | sinks at most 0.5 m; speed × 0.55 |

Rules read from the code [M]:
- Village walls, trunks and every structure obstacle are never climb surfaces (src/js/traversal/surface.js header): only registered routes (ladders) and the natural ground (terrain, rocks, logs, stumps) are climbed.
- Any obstacle - including a structure wall - is vaulted when its height is over the step and at most vaultMax x height, and its depth at most vaultDepth (probes.js vaultProbe); lower than leapMax x height it is jumped over.
- Decks (platforms, walkways, bridges, floors) are stood on; a deck with `rail: true` keeps bodies on it at its edge.
- Structures never move (src/js/world/structures.js header): Ga-Koro's pads are fixed.

The recommended design limits [R] derived from these rules (passage widths, wall heights, gaps) are in `MATA_NUI_ASSET_CREATION_GUIDELINES.md`, section 9.

## 6. Landmarks

Source: `island.json landmarks` (the authored point and its recorded height) and the terrain and fluid grids sampled there [M]. `stand` is the walkable spot the game uses for that landmark (fast travel and tests). There are 42 landmarks.

### 6.1 Landmarks the brief names

| Brief item | In the game |
|---|---|
| Kini-Nui | `kini_nui` at (−325.6, 414.4), y 58.51; the temple's structures at (−325.6, 364.9). Full measurements in `MATA_NUI_VILLAGE_MEASUREMENTS.md` §8 |
| Mount Ihu | `mount_ihu` at (−266.4, −88.8), y 627.34; summit 642.4 m (§3.1) |
| Hura-Mafa River | `hura_mafa` point at (301.9, −355.2), y 53.26. Its course runs "from the east flank of Mount Ihu north to Naho Bay, over Naho Falls" (`layout.py`). Its authored polyline is 437.0 m long [C: the sum of its segments in map units × 2.96]. The route `hura_ga` follows its valley for 469.7 m [C] |
| **Lake Naho** | **ABSENT.** There is no lake of that name. The game has **Naho Bay** (sea, at Ga-Koro) and **Naho Falls** (a waterfall, §7.2) |
| Major bridges | Ta-Koro bridge: 9 m wide, 75.2 m long, deck y 14.0–14.1, over the Lake of Fire. Kini-Nui bridge: 6 × 21.5 m at y 62.42. Tren Krom arch (`island.json crossings`, a natural crossing) at (664.7, 261.0). Ga-Koro and Le-Koro have walkways, not bridges (village document) |
| Caves | Onu-Koro's tunnel and cavern: the mouth at (−458.4, −923.5), by the west end of Tiro Canyon (`layout.py` route `tiro_onu` starts there); 16.4 + 121.1 + 24.5 = 162.0 m of tunnel [C]; a 35,050 m² cavern floor. `island.json` has no other cave: no other underground site and no landmark of kind cave |
| Waterfalls | Naho Falls (water, 21.72 m drop) and the Kini-Nui west fall (11.02 m). Lava falls: the Mangai flank cascade, the Mangai Lava Falls, and the fall into the Lake of Fire behind Ta-Koro (§7.2) |
| Temples | Kini-Nui, and the Kini landmarks `ta_kini`, `ga_kini`, `le_kini`, `ko_kini`, `onu_kini`. These Kini are **landmark points only: no temple geometry is built at them** (`island.json structures.sites` has only the six koro, `onu_gate` and `kini_nui`). **Po-Kini is ABSENT**: no landmark of that name exists |

### 6.2 All landmarks

| id | name | kind | region | layer | x | z | recorded y | stand (x, y, z) | fluid there |
|---|---|---|---|---|---|---|---|---|---|
| `ta_koro` | TA-KORO | koro | ta | surface | 858.4 | 103.6 | 14 | (858, 14, 105) | none |
| `lake_of_fire` | LAKE OF FIRE | lake | ta | surface | 888 | 219 | 2.5 | (885, 13.87, 183) | lava level 5, depth 2.5 |
| `mangai` | MANGAI VOLCANO | mountain | ta | surface | 14.8 | 384.8 | 316.4 | (54, 360.14, 357) | lava level 317.76, depth 1.35 |
| `tren_krom_break` | TREN KROM BREAK | landform | ta | surface | 355.2 | 444 | 118.65 | (354, 122.78, 453) | lava level 123.46, depth 4.8 |
| `lava_falls` | MANGAI LAVA FALLS | landform | ta | surface | 592 | 509.1 | 25.06 | (588, 24.97, 507) | lava level 25.54, depth 0.47 |
| `lake_pala` | LAKE PALA | lake | le | surface | 461.8 | 586.1 | 17.41 | (483, 20.1, 606) | water level 20, depth 2.59 |
| `ta_kini` | TA-KINI | kini | ta | surface | 414.4 | 304.9 | 113.73 | (414, 113.78, 306) | none |
| `charred_forest` | CHARRED FOREST | landform | ta | surface | 592 | 56.2 | 62.57 | (591, 62.64, 57) | none |
| `ta_beach` | TA-WAHI BEACH | shore | ta | surface | 953.1 | -139.1 | -1 | (936, 0.2, -135) | sea level 0, depth 1 |
| `great_telescope` | GREAT TELESCOPE | structure | ta | surface | 1,026 | 24 | 16.46 | (1,026, 16.46, 24) | none |
| `ga_koro` | GA-KORO | koro | ga | surface | 473.6 | -669 | -6.22 | (486, 0.2, -750) | sea level 0, depth 6.21 |
| `naho_bay` | NAHO BAY | bay | ga | surface | 384.8 | -805.1 | -3.35 | (324, 0.2, -795) | sea level 0, depth 3.35 |
| `naho_falls` | NAHO FALLS | landform | ga | surface | 296 | -586.1 | 0.98 | (285, 0.2, -588) | water level 2.22, depth 1.25 |
| `hura_mafa` | HURA-MAFA RIVER | river | ga | surface | 301.9 | -355.2 | 53.26 | (303, 53.22, -354) | none |
| `ga_beach` | GA-WAHI BEACH | shore | ga | surface | 592 | -595 | -0.44 | (591, 0.2, -588) | sea level 0, depth 0.44 |
| `gali_landing` | GALI'S LANDING | shore | ga | surface | 606.8 | -808.1 | 0.22 | (606, 0.23, -807) | none |
| `ga_kini` | GA-KINI | kini | ga | surface | 678 | -999 | -3.08 | (663, 0.2, -957) | sea level 0, depth 3.08 |
| `po_koro` | PO-KORO | koro | po | surface | -133.2 | -1,346.8 | 41.29 | (-132, 41.29, -1,347) | none |
| `motara` | MOTARA DESERT | landform | po | surface | 592 | -1,361.6 | 10.9 | (591, 11.08, -1,362) | none |
| `tiro_canyon` | TIRO CANYON | landform | po | surface | -142.1 | -1,006.4 | 16.56 | (-138, 3.44, -1,011) | none |
| `quarry` | PO-WAHI QUARRY | structure | po | surface | 426.2 | -1,275.8 | 21.77 | (426, 21.77, -1,275) | none |
| `po_dock` | PO-WAHI DOCK | shore | po | surface | 556.5 | -1,571.8 | 0.02 | (558, 0.2, -1,572) | none |
| `po_junction` | MOTARA CROSSING | landform | po | surface | 204.2 | -1,406 | 10.11 | (204, 10.04, -1,407) | none |
| `path_of_prophecies` | PATH OF PROPHECIES | structure | po | surface | 47.4 | -1,332 | 32.19 | (48, 32.05, -1,332) | none |
| `leva_bay` | LEVA BAY | bay | po | surface | 461.8 | -1,702 | -23.46 | (498, 0.2, -1,548) | sea level 0, depth 23.46 |
| `le_koro` | LE-KORO | koro | le | surface | -213.1 | 1,041.9 | 4.69 | (-213, 4.71, 1,041) | none |
| `lake_kanae` | LAKE KANAE | lake | le | surface | -53.3 | 1,006.4 | 0.2 | (-9, 2.01, 1,047) | water level 2, depth 1.8 |
| `fau_swamp` | FAU SWAMP | landform | le | surface | -497.3 | 710.4 | 5.34 | (-498, 5.41, 711) | none |
| `kanae_bay` | KANAE BAY | bay | le | surface | 284.2 | 1,373.4 | -4.17 | (285, 0.2, 1,302) | sea level 0, depth 4.17 |
| `kumu_islets` | KUMU ISLETS | shore | le | surface | 118.4 | 2,107.5 | 0.07 | (117, 0.2, 2,106) | none |
| `le_kini` | LE-KINI | kini | le | surface | -266.4 | 725.2 | 41.43 | (-267, 41.21, 726) | none |
| `ko_koro` | KO-KORO | koro | ko | surface | -843.6 | 0 | 138.83 | (-843, 138.84, 0) | none |
| `mount_ihu` | MOUNT IHU | mountain | ko | surface | -266.4 | -88.8 | 627.34 | (-258, 641.7, -96) | none |
| `north_march` | NORTH MARCH | landform | ko | surface | -23.7 | 219 | 164.71 | (-24, 164.68, 219) | none |
| `drifts` | THE DRIFTS | landform | ko | surface | -592 | -142.1 | 272.18 | (-606, 270.22, -147) | none |
| `ko_beach` | KO-WAHI BEACH | shore | ko | surface | -896.9 | -396.6 | 0.2 | (-897, 0.2, -396) | none |
| `ko_kini` | KO-KINI | kini | ko | surface | -213.1 | -177.6 | 542.36 | (-225, 557.86, -186) | none |
| `onu_koro` | ONU-KORO | koro | onu | under | -592 | -843.6 | 48.86 | (-591, 48.69, -843) | none |
| `onu_kini` | ONU-KINI | kini | onu | under | -88.8 | -621.6 | 76.48 | (-87, 69.57, -630) | none |
| `papa_nihu` | PAPA NIHU REEF | shore | onu | surface | -1,036 | -1,036 | -4.87 | (-1,017, 0.69, -1,023) | sea level 0, depth 4.86 |
| `onu_beach` | ONU-WAHI COAST | shore | onu | surface | -731.1 | -1,062.6 | 0.2 | (-732, 0.2, -1,062) | none |
| `kini_nui` | KINI-NUI | kini | le | surface | -325.6 | 414.4 | 58.51 | (-327, 61.83, 417) | water level 58.5, depth -0.02 |

- The `stand` triple is written as (x, y, z). `island.json` stores it as [x, z, y].
- `layer: under` marks the underground layer: Onu-Koro and Onu-Kini.

## 7. Water bodies, lava and waterfalls

### 7.1 Lakes, the lava lake and the bay at Ga-Koro [C]

Each body was measured by a flood fill of the fluid grid from its centre. Where a level window is stated, only samples with a surface level inside it were counted. The depth is the surface level minus the terrain.

| Body | Kind | Surface level (m) | Area (m²) | Max depth (m) | Extent x × z (m) | Bounds x / z |
|---|---|---|---|---|---|---|
| `lake_kanae` | water | 1.92–2 | 32,571 | 1.8 | 276 × 255 | -252…21 / 846…1,098 |
| `lake_kanae_with_connected_water` | water | 0.2–2.5 | 72,513 | 1.8 | 543 × 750 | -519…21 / 621…1,368 |
| `lake_pala` | water | 20–20 | 13,401 | 2.9 | 153 × 150 | 384…534 / 504…651 |
| `lake_of_fire_lava` | lava | 5–5 | 50,634 | 2.5 | 339 × 294 | 696…1,032 / -39…252 |
| `lake_of_fire_with_connected_lava` | lava | -0.76–55.26 | 54,684 | 42.92 | 423 × 297 | 669…1,089 / -39…255 |
| `naho_bay_at_ga_koro` | sea | 0–0 | 68,022 | 18.52 | 303 × 237 | 324…624 / -819…-585 |

- `naho_bay_at_ga_koro` is the sea within 150 m of Ga-Koro's centre: the search stopped at that limit, so the bay is larger.
- **Authored values** [M]:
  - `island.json lakes`: Lake Kanae level 2.0, Lake Pala level 20.0.
  - `lakeOfFire`: centre (858.4, 103.6), oval 320 × 280 m, lava level 5; the rock island 198 × 168 m with its top at y 14, of which 180 × 150 m is usable; bridge direction (0.25, -0.97).
- **Beaches** (`island.json beaches`, centre and radius) [M]: ta_beach (953.1, -139.1) r 175.8; ga_beach (556.5, -595) r 203.5; leva_dock (556.5, -1,571.8) r 156.9; ko_beach (-893.9, -414.4) r 194.2; onu_cove (-731.1, -1,062.6) r 111.

### 7.2 Waterfalls and lava falls [C]

Rule: a fluid sample with an 8-neighbour of the same fluid higher by >= 0.426 x the distance (23 deg; water.js surveyFluid steep), with those neighbours; 8-connected runs; drop = highest level - lowest; runs under 3 m left out. A fall's top and foot are the highest and lowest fluid samples of its run, written (x, y, z).

| Kind | Nearest landmark (distance) | Drop (m) | Top (x, y, z) | Foot (x, y, z) | Horizontal run (m) | Extent x × z (m) |
|---|---|---|---|---|---|---|
| water | `naho_falls` (20.62 m) | **21.72** | (282, 25.16, -549) | (282, 3.44, -582) | 33 | 33 × 36 |
| water | `kini_nui` (81.98 m) | **11.02** | (-399, 56.4, 414) | (-414, 45.38, 408) | 16.16 | 21 × 24 |
| lava | `tren_krom_break` (130.61 m) | **234.52** | (87, 343.76, 366) | (381, 109.24, 456) | 307.47 | 303 × 93 |
| lava | `tren_krom_break` (88.31 m) | **75.28** | (387, 108.12, 456) | (486, 32.84, 474) | 100.62 | 102 × 63 |
| lava | `ta_koro` (152.29 m) | **44.44** | (738, 49.44, 207) | (723, 5, 177) | 33.54 | 21 × 33 |
| lava | `mangai` (45.95 m) | **26.94** | (60, 344.7, 366) | (57, 317.76, 369) | 4.24 | 9 × 27 |
| lava | `lava_falls` (19.69 m) | **19.74** | (585, 25.42, 531) | (612, 5.68, 516) | 30.89 | 30 × 36 |
| lava | `tren_krom_break` (46.14 m) | **6.44** | (393, 108.12, 432) | (405, 101.68, 420) | 16.97 | 15 × 15 |

Reading the table:
- The 21.72 m water fall is **Naho Falls**. The 11.02 m one is the stream falling off the west of the Kini-Nui valley.
- The 234.52 m lava run is the cascade down Mangai's east flank to the Tren Krom Break: a slope over 307 m, not a sheer fall. The 75.28 m run continues east from the Break.
- The 26.94 m run is inside the Mangai crater, from its lip down to the crater lava (317.76).
- The 44.44 m lava fall centred at (733.4, 190.6) pours into the **Lake of Fire**, 152.3 m from Ta-Koro's centre at bearing 235.2° (south-west). Its foot is the lava lake's level, 5.0.
- The 19.74 m lava fall is the **Mangai Lava Falls** landmark.

## 8. Distances between the villages [C]

Straight-line distances between the village centres (the landmark points), in metres:

| | Ta | Ga | Le | Po | Ko | Onu | Kini-Nui |
|---|---|---|---|---|---|---|---|
| **Ta** | — | 863 | 1,424 | 1,757 | 1,705 | 1,732 | 1,224 |
| **Ga** | 863 | — | 1,844 | 910 | 1,477 | 1,080 | 1,346 |
| **Le** | 1,424 | 1,844 | — | 2,390 | 1,218 | 1,923 | 638 |
| **Po** | 1,757 | 910 | 2,390 | — | 1,523 | 681 | 1,772 |
| **Ko** | 1,705 | 1,477 | 1,218 | 1,523 | — | 880 | 663 |
| **Onu** | 1,732 | 1,080 | 1,923 | 681 | 880 | — | 1,286 |
| **Kini-Nui** | 1,224 | 1,346 | 638 | 1,772 | 663 | 1,286 | — |

Route lengths along the cut route floors are in `MATA_NUI_VILLAGE_MEASUREMENTS.md`, section 2.

