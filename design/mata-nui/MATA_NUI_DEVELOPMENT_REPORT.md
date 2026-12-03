# MATA NUI DEVELOPMENT REPORT

Running record of the open-world mode "MATA NUI" of BIONICLE ITALIA: BRAWLERS. Updated at every checkpoint.
Companion to `MATA_NUI_WORLD_BIBLE.md` (what the island is, by which evidence); this file says what is built,
how it was checked, what is still a placeholder and what comes next.

Last update: 2026-12-03, fourth issue (villages begin: the structures system, and Ta-Koro built). Earlier the
same day: the island rebuilt at the owner's scale, rocks and vegetation as systems inside a frame budget, the
scale study (second issue), the world map (third issue).

## 0. Resume here

**Last completed step:** Ta-Koro (section 3.7). The first village is in the game: the fortress on its rock in
the Lake of Fire, a wall of 35 sections with a tower at every joint, 21 dwellings built into the wall, the
gatehouse, the bridge of six platforms to the shore, a small fort and the winch house at its head, 22 domed huts
round a clear court, braziers and pillars; a fighter walks from the shore through the gate into the court and is
stopped by every wall. With it came what every later village uses: architecture kits (`kits/arch.py`), the
layout step (`09_structures.py`), the game's structures module, a seventeenth ground material (paving), wall
shadows baked on the ground, and a list of what must be modelled by hand (`MATA_NUI_EXTERNAL_ASSETS.md`).
Evidence `production/qa/evidence/217` onward.

**Next, in order:**

1. Phase 6 continues, one village at a time, each with its own kit (no shared generic building): Ga-Koro (decks
   on Naho Bay and the causeway), Po-Koro, Ko-Koro, Le-Koro (platforms in the trees), Kini-Nui, then the
   underground Onu-Koro. For each: read the bible's section 5.x and its reference images first, write
   `kits/kit_koro_<x>.py`, add its `def <site>(h, placed)` to `09_structures.py`, add its hand-made assets to
   `MATA_NUI_EXTERNAL_ASSETS.md`, capture with `koroshots.cjs` (add the site's shot list there).
2. Small ground cover (grass, ferns, reeds); spray and mist at the feet of the falls (the falls themselves are
   drawn as falls since the commit after Ta-Koro's: evidence 230, 231).
3. Underground Onu-Wahi (not started; the ground rules support levels under the surface, the map has its layer).
4. Phase 9 (every fighter, ultimate and combat on the island) and phase 10 (terrain and water triangle counts,
   a phone measurement, the title menu at phone sizes, regression captures of horde and VS, GAME.md, the
   version and the APK).

**How to rebuild the island** (each step reads the ones before; about five minutes in all):

```
cd tools/matanui
python3 01_terrain.py      # heights, water, lava, routes        -> out/terrain.npz, out/placed.json
python3 02_surface.py      # materials, far-view colour, shadow  -> out/surface.npz
python3 06_scatter.py      # rocks, trees, plants; the canopy    -> assets/world/matanui/props.bin, out/props.*
python3 08_chart.py        # the map screen's chart, painted from all of the above -> assets/world/matanui/chart.webp
python3 09_structures.py   # villages: where every kit piece stands, what is solid -> out/structures.json, out/structures-<site>.png
python3 04_check.py        # can it be walked? (observations; --strict fails on an unreached landmark)
python3 03_export.py       # -> assets/world/matanui/ (what the game ships; bakes the walls' shadows on the ground)
python3 07_travel.py       # the island's measured size and walking times -> out/travel.json (a report)
python3 05_textures.py     # only when a ground material changes -> assets/world/matanui/ground.webp (35 s)
python3 kits/kit_rocks.py  # only when a model changes (also kit_ta, kit_ko, kit_le, kit_ga) -> assets/world/kits/
python3 kits/kit_koro_ta.py   # a village's architecture kit -> assets/world/kits/koro_ta.glb
cd ../.. && npm run build:web && npm test
node tools/matanui/scale.cjs <out-dir>                      # the scale study's pictures, from the built game
node tools/matanui/koroshots.cjs <out-dir> [--walk]         # a village from set places; --walk: the fighter walked through it on the game's controls
node tools/matanui/mapshots.cjs <out-dir>                   # the map screen at phone sizes, and what it shows as numbers
node tools/matanui/shots.cjs <out-dir> <shots.json>         # any other captures of the running game
```

`00_coast.py` (the coast mask from the reference maps) is not re-run: its output `data/coast-mask.png` is the
fixed outline. `layout.py` is the one place positions are authored, in units of the 1000-unit comparative map;
`world.py` turns them into metres.

**Constraints a new session must know:**

- The reference hosts (biosector01.com, fandom, maskofdestiny, biomediaproject and the rest) are blocked by
  this environment's network policy. The owner declined the proposed environment change on 2026-12-02: do not
  propose it again; work from `design/mata-nui/reference/` and `research/`.
- Web search budget was used up during research.
- No device is attached: every performance figure below is from headless Chromium with SwiftShader (software
  rendering). Nothing here is a phone measurement.
- Research and reference material stay under `design/mata-nui/` and are never packaged: the APK takes only
  `dist/` (`tools/build-apk.sh`), and the game's island data comes from `assets/world/`.
- Captures take about a minute each under software rendering: run long capture jobs in the background.

## 1. Status by phase

| Phase | What | State |
|---|---|---|
| 1 | Research, reference set, world bible | Done. Bible complete (sections 1 to 10, decision log D-01 to D-35). |
| 2 | Game analysis, scale | Done, then redone on the owner's targets of 2026-12-03 (section 2). |
| 3 | Geography: coast, heights, water, lava, routes | Done for the surface at the new scale. Underground not started. |
| 4 | Mode, traversal, collision, streaming, camera | Working in the game. Open: menu check on small phones, a long continuous walk, regression captures. |
| 5 | Six biomes and transitions | Ground materials, per-region air and light, canopy colour in the far view: in. Transitions between regions are still hard in places (section 9). |
| 6 | Villages and landmarks | **Ta-Koro built** (section 3.7) with the system every village will use. The other five Koro, Kini-Nui and the landmarks' structures: not started; their grounds are laid. |
| 7 | Vegetation, props | Rocks, trees and large plants: placed and drawn island-wide as systems. Small ground cover, fall meshes: not started. |
| 8 | World map | Done for the surface (section 3.6). Its underground layer shows only what is reserved below: there are no caverns to chart yet. |
| 9 | Fighters and combat on the island | Fighters walk, fight and recover on it; no enemies are placed; ultimates untested there. |
| 10 | Optimisation, profiling, APK | Props are inside a budget (section 4.3); terrain and water are not yet reduced. Last APK (0.22.0) predates the island. |

## 2. World scale

### 2.1 The unit and the decision

The game's unit is the metre by its own convention: the fighters' sizes and speeds are authored in metres
(`CONFIG.toaku.height` 3.6, `CONFIG.dreadnought.height` 5.2, speeds in m/s). The owner's targets are "gameplay
design targets expressed in equivalent real-world metres", and they are applied one to one in those metres.
Nothing about a fighter was changed: sizes, animations, reaches, speeds and camera are as they were.

The first build measured 1278 x 2148 m; the targets asked for about 4000 m. The horizontal factor is **1.85**
(`world.py`: 2.96 m per unit of the comparative map, was 1.6), heights grow by **1.35** on their own, and
village grounds are sized independently in metres.

One alternative reading is recorded and was not applied: if "real-world metres" were meant against a canon Toa
of about 2.2 m rather than against Toaku's 3.6 m, every target would be 1.64 times larger in engine units
(an island 6.5 km long). The reading used here keeps the owner's "approximately 1.8x" and gives the walking
times of 2.6; it is the owner's to overturn.

### 2.2 Final island dimensions (measured by `07_travel.py` on the built height field)

| | Owner's target | As built |
|---|---|---|
| Mainland length (north to south) | about 4000 m | **3978 m** |
| Mainland width (west to east) | 2200 to 2400 m | **2364 m** |
| With its 26 islets and reefs | - | 4308 x 2406 m |
| Land area | - | 4.88 km2 mainland, 4.99 km2 in all (was 1.48 km2) |
| Mount Ihu | 600 to 700 m | **642 m** |
| Mangai volcano | 350 to 450 m | **380 m** at the rim; crater floor at 316 m, crater 111 m across |
| Length to width | "preserving the original island proportions" | 1.68 (unchanged: the outline is the same mask) |

The height grid is 1025 x 1569 samples at 3 m (the first build: 833 x 1281 at 2 m): 1.6 million samples for
3.4 times the land, so the terrain's polygon density went down, not up.

### 2.3 Settlements and landmarks

Each site's ground is laid by the terrain step as a level oval of the target size (`layout.py` `SITES`), eased
into the land around it. "Ground" below is the lowest and highest point inside the target oval, sampled in the
running game.

| Place | Owner's target | As built | Area | Ground inside it |
|---|---|---|---|---|
| Ta-Koro's rock | 180 x 150 m usable | rock 198 x 168 m, 180 x 150 m level on it, paved | 21 200 m2 | 14.0 m throughout (level to the stone since the fortress was built; 13.6 to 14.4 m before) |
| Lake of Fire with Ta-Koro | 320 x 280 m | 320 x 280 m of lava, rock rim 9 m above it | 70 400 m2 | lava at 5 m |
| Ga-Koro | 200 x 180 m | reserved on Naho Bay, its middle 87 m from the shore | 28 300 m2 | open water: decks to build |
| Po-Koro | 250 x 200 m | 250 x 200 m level | 39 300 m2 | 40.1 to 42.7 m |
| Le-Koro | 220 x 220 m with platforms | reserved beside Lake Kanae, kept clear of scattered trees | 38 000 m2 | marsh ground at 4.7 m: its trees and platforms come with the village |
| Onu-Koro main cavern | 250 x 200 m | reserved below its surface mark | 39 300 m2 | not built: underground |
| Ko-Koro | 180 x 150 m | 180 x 150 m level, in a hollow of Ihu's west flank | 21 200 m2 | 137.3 to 140.0 m |
| Kini-Nui | 120 x 120 m | 120 x 120 m, a shallow stream across it, its fall beyond the edge | 11 300 m2 | 57.3 to 63.7 m |

Before the rescale Ta-Koro's whole rock was 96 m across (7 200 m2).

### 2.4 Character-relative scale

| | Height | Radius | Top speed | The island is | Ta-Koro's ground is |
|---|---|---|---|---|---|
| Toaku | 3.6 m | 0.9 m | 6.2 m/s | 1105 of him long, 657 wide | 50 x 42 of him; 29 s to cross |
| Dreadnought | 5.2 m | 1.35 m | 5.6 m/s | 765 long, 455 wide | 35 x 29; 32 s |
| Super Tahu | 3.0 m | 0.75 m | 7.4 m/s | 1326 long, 788 wide | 60 x 50; 24 s |
| A villager (Tonua's size) | 1.75 m | 0.45 m | - | 2273 long, 1351 wide | 103 x 86 |

A villager stands to Toaku's waist. That ratio is the game's own (Tonua was built at half Toaku's height) and
it is what makes a dwelling for villagers too small for a fighter to enter: section 2.5.

### 2.5 Environmental scale

| | Owner's target | As built or as decided |
|---|---|---|
| Villagers' dwellings | 5 to 8 m wide, adjusted to the villagers | Mock-ups of 5, 6.5 and 8 m stand 3.3 to 5.3 m tall with a 2.4 m doorway: right for a 1.75 m villager, and Toaku cannot enter. Dwellings will be built at these sizes (evidence 200). |
| What a fighter must pass | "comfortably accommodate the existing playable characters" | Rule for every gate, bridge, walkway and deck: at least 6 m clear width and 7.5 m clear height (Dreadnought is 2.7 m wide and 5.2 m tall; two fighters pass at 6 m); 10 m wide where a fight is expected. The mock-up gate in evidence 200 is 6 x 7.5 m. |
| Giant Le-Wahi trees | 25 to 50 m | 25.3 to 49.9 m (`giant_a`) and 25.2 to 41.9 m (`giant_b`), 1877 of them |
| Ordinary tropical trees | 8 to 20 m | 8.0 to 20.0 m (`tree_a`), 8.0 to 18.6 m (`tree_b`), palms 8.0 to 15.7 m: 11 558 in all |
| Other trees (not in the targets) | - | Ko-Wahi conifers 4.3 to 10.1 m, burnt trees 5.3 to 10.7 m, bamboo stands 6.8 to 11.9 m |

Heights are measured from the placed instances, not from the settings.

### 2.6 Traversal times

The shortest walk between places under the game's own movement rules (climb at most 1.0, slower uphill from
0.7, wade at most 1 m, never lava), found over the height grid by `07_travel.py`; minutes at each fighter's top
running speed, without stopping. "Over" is the stretch a structure will carry (Ta-Koro's bridge, Ga-Koro's
causeway), added as a straight line.

| From | To | On foot | Over | Toaku | Dreadnought | Super Tahu |
|---|---|---|---|---|---|---|
| Ta-Wahi Beach (start) | Ta-Koro | 117 m | 145 m | 0.7 min | 0.8 min | 0.6 min |
| Ta-Koro | Ga-Koro | 713 m | 232 m | 2.5 | 2.8 | 2.1 |
| Ga-Koro | Po-Koro | 1291 m | 87 m | 3.7 | 4.1 | 3.1 |
| Po-Koro | Onu-Koro | 698 m | - | 1.9 | 2.1 | 1.6 |
| Onu-Koro | Ko-Koro | 947 m | - | 2.5 | 2.8 | 2.1 |
| Ko-Koro | Kini-Nui | 691 m | - | 1.9 | 2.1 | 1.6 |
| Kini-Nui | Le-Koro | 671 m | - | 1.8 | 2.0 | 1.5 |
| Ta-Koro | Kini-Nui | 1401 m | 145 m | 4.2 | 4.6 | 3.5 |
| Ta-Koro | Le-Koro | 1880 m | 145 m | 5.4 | 6.0 | 4.6 |
| Po-Koro | Le-Koro (the longest between villages) | 2643 m | - | 7.1 | 7.9 | 6.0 |
| North cape to south cape | | 4505 m (4085 m straight) | - | **12.1** | **13.4** | **10.1** |
| West coast to east coast | | 2578 m (2393 m straight) | - | 6.9 | 7.7 | 5.8 |
| A tour of the six villages and the temple from the beach | | 6200 m | incl. | 16.7 | 18.5 | 14.0 |

Every pair is in `tools/matanui/out/travel.json`. Before the rescale the island was crossed end to end in
under six minutes.

### 2.7 What the scale study shows

Pictures from the built game (`tools/matanui/scale.cjs`; every dome, gate, post and banded pole in them is a
mock-up for judging size, none is an asset): `production/qa/evidence/`.

| Evidence | What it shows |
|---|---|
| 200 | On Ta-Koro's rock: Dreadnought, Toaku, a villager-sized robot, a 10 m pole banded every metre, three dwellings (5, 6.5, 8 m) and a 6 x 7.5 m gate. The ground's far edge is 75 to 90 m behind them. |
| 201 | The same from 95 m up: the white line is the 180 x 150 m ground; the three dwellings and the gate take a corner of it. |
| 202 | Ta-Koro's rock across the lava from the lake's rim, Toaku in the foreground. |
| 203, 204 | Le-Wahi: the fighters, the villager and the pole at the foot of a 41.3 m giant, a 20.0 m ordinary tree beside it. |
| 205 | Po-Koro's 250 x 200 m ground from above. |
| 206 | Kini-Nui's 120 x 120 m ground with its stream. |
| 207 | Ko-Koro's 180 x 150 m ground in its hollow, conifers around it. |
| 208 | The whole island from 3 km up. |
| 209 | The kits' four levels of detail (Le-Wahi's trees, the rocks). |
| 210 | The same trees drawn as GPU instances and as merged blocks: the two looks agree. |

Do the settlements read as places that could be lived in rather than as miniatures? On the evidence, yes for
their size, and nothing more can be claimed until they are built:

- Ta-Koro's ground holds a central square 60 m across (a fight needs about that: the arena-wide effects in
  `CONFIG.matanui.arena` reach 42 m) and still leaves a ring 45 to 60 m deep for building. At one 6.5 m
  dwelling to 110 m2 of ground (the dwelling and two metres around it) and a third of that ring built on, that
  is about 55 dwellings; Po-Koro's ground gives about 110 on the same count.
- A villager needs a minute and three quarters to walk across Ta-Koro at 1.7 m/s; Toaku crosses it at a run in
  29 s. The old rock was crossed in 15 s.
- What the pictures cannot show is the thing itself: there is no building, no villager and no prop yet.

### 2.8 How the rescale was done

- Geography is authored in map units and turned into metres in one place (`world.py`), so the silhouette, the
  relative positions, the routes and the biome layout are the same; nothing was scaled as a scene.
- Body-scale things keep their metres: route floors (6.5 m to either side), fordable rivers (0.8 m deep), dune
  and hummock sizes, tree spacing, rock sizes, ground texture repeat (6 m).
- Large landforms keep their shape: noise that makes them is laid out on the first build's grid and sampled at
  the new one, so the same headlands, ridges and valleys are where they were, 1.85 times larger.
- Heights grow by 1.35, not 1.85, and routes are re-cut at the same maximum grades (0.36; 0.5 on the two
  Ko-Wahi mountain ways), so slopes are believable and every landmark is still reached on foot (section 4.1).
- Updated with it: landmark and site coordinates, terrain tiles and their split distances, collision, water
  and lava, the camera's far plane, fog per region, the sea, saved positions (a place saved at the old scale
  is forgotten), the start point, the props' file format (positions in 8 cm steps).

## 3. What is implemented

### 3.1 The mode

- Title menu: INIZIO (horde), MATA NUI, VS MODE. Horde and VS are untouched.
- MATA NUI: fighter select, the fighter's selection cinematic, a loading screen, then the island at the place
  kept from the last visit (localStorage) or on Ta-Wahi Beach.
- No waves and no game over on the island: a defeated fighter stands up at the last safe ground; deep water
  carries him back ashore; lava costs 15% health and carries him back.
- HUD: the region and the named place, arrival banners, the map button (section 3.6).
- Code: `src/js/main.js` (the MATA NUI block), `src/js/world/journey.js`.

### 3.2 The island's data and how it is drawn

- One height field, 1025 x 1569 samples at 3 m, heights to 2 cm; per sample a ground material, a fluid kind
  and level; on a coarse grid of 24 m the region weights, the open sky's baked shade and the canopy's colour and
  cover. Shipped as one extra script, `dist/world/matanui.js` (7.6 MB with the texture sheet and the kits,
  which are deflated in it), added to the page on first entry: the horde and VS modes do not pay for it.
- Terrain: a quadtree of 32 x 32-cell tiles in 4 levels of detail (3, 6, 12, 24 m cells), built within a time
  budget per frame, skirts between levels (`terrainTiles.js`).
- Ground material (`terrainMaterial.js`): seventeen tileable textures in one array texture (the last, `paving`,
  only where a village's ground is laid by hands: `layout.py` `PAVED`), blended across each
  triangle by height; steep faces textured from the side; near the viewer the textures are bent to the baked
  far-view colour, far away the far-view colour alone is drawn, and under trees the far view takes the canopy's
  colour; baked sun shadow of the whole island; bounce light in baked shadow.
- Air and light (`atmosphere.js`): per-region sky, haze, sun and ambient light, blended by where the viewer
  stands; one fixed sun (west-south-west, 42 degrees up); linear fog as in the arenas.
- Water and lava (`water.js`): the sea, rivers and lakes with depth colour, shore foam and flow; white water
  only where a stream runs steeper than about one in ten; lava with a moving crust; where either surface stands
  steep (Naho Falls, the lava falls) it is drawn as a fall running down its face.
- Ground rules (`ground.js`): steps, slopes (slows above 0.7, stops at 1.0, slides above 1.2), wading to 1 m,
  lava bars; trunks, rocks, walls and huts are obstacles; levels above one another are supported (decks): the
  first is Ta-Koro's bridge.

### 3.3 Rocks and vegetation

Three reusable parts, none of them tied to a place:

**Kits** (`tools/matanui/kits/`, contract in its README): each model is written by a script from a seed, in
four levels of detail made with fewer parts (never by decimation), into one glTF binary per region
(`assets/world/kits/`: rocks, ta, ko, le, ga; 0.9 MB together). 22 models: three boulders, a slab, two spires,
basalt columns, two ice forms; two burnt trees, a log, a stump; two giants, two ordinary trees, a palm; a
bamboo stand, the Harakeke; two conifers. Rocks carry no colour of their own: they take the ground's rock
texture where they lie, and their tops take the colour of the ground under them (snow, sand, moss, ash).

**Placement** (`06_scatter.py`): by region, ground material, slope, distance to water, lava and routes; clear
of every site's ground and of the routes; each candidate's size, turn and shade drawn for its own place, so a
change to the land in one valley does not reshuffle another. 32 867 instances in 270 KB (8 bytes each, by
64 m cell): 10 098 ordinary trees, 1877 giants, 1460 palms, 970 conifers, 2651 burnt trees, 1081 bamboo stands,
2819 Harakeke, 10 267 boulders, 376 slabs, 172 spires, 80 column groups, 518 ice forms, 498 logs and stumps.
Closed canopy over 23% of the land.

**Drawing** (`src/js/world/props.js`, rules in `propsData.js`): a thing's span (metres across) against its
distance decides how it is drawn, so a boulder and a 50 m giant are treated by how large they look:

| Ring | Distance | What is drawn |
|---|---|---|
| near | to 1.5 x its span (10 to 36 m) | a GPU instance of its finest level |
| | to 6 x its span (60 to 240 m) | a GPU instance of its middle level; both only inside the camera's view and 25 degrees to either side, and everything within 36 m |
| mid | to 220 m | its third level, merged with its neighbours into one mesh per 128 m block, coloured and lit when built |
| far | to 400 m | its fourth level (8 to 29 triangles), merged per 256 m block |
| horizon | to 1700 m | no tree by itself: one sheet per 512 m block, a grid of 8 m raised to the crowns that cover each point |

A thing is drawn only as far as its size is worth (120 m per metre of span: a 2 m boulder to 240 m, a 12 m tree
to 1440 m as part of the sheet). The merged rings are lit from the same per-region sun, sky and ground light the
scene's own lights give, and crowns take the open sky's shade while trunks take the canopy's, so a tree does
not change tone as it passes from one ring to the next (evidence 210: within 10%). Changing the island's size
changes none of this: the rings are in metres around the camera and the data is by cell.

### 3.4 Locations

"Terrain" means the landform exists in the height field. Ta-Koro is the one place with its structures (section
3.7); every other location is terrain only and does not look finished. Evidence levels are those of `layout.py` (`map`, `early`, `text`, `design`); the bible explains
what each is worth.

| Place | Terrain today | Evidence for the position | Still missing |
|---|---|---|---|
| Ta-Wahi Beach | Gentle black-sand beach, 176 m zone | map | Canister, props |
| Great Telescope | A bluff at 16.5 m over the beach, 36 m of level ground | text (spot: design) | The telescope, the Amaja circle |
| Charred Forest | Sloping ground west of the Lake of Fire, 2651 burnt trees, logs and stumps | text (spot: design) | Ash drifts, embers |
| Ta-Koro | **Built** (3.7): the walled village on its rock, 180 x 150 m of paved ground at 14 m, 9 m above the lava; the bridge of six platforms on the north-north-east side (75 m of walkway, 66 m of it over lava); the fort and winch house at its head | map; its plan is ours | The Ta-Suva, the tunnel doorway, the winch (hand-made assets: `MATA_NUI_EXTERNAL_ASSETS.md`); villagers |
| Lake of Fire | Lava basin 320 x 280 m, rock rim | text | Rim detail |
| Mangai | Cone to 380 m with a crater 111 m across and a lava pool | map | Smoke, crater detail |
| Tren Krom Break | Lava river from the crater to the lake, one crust arch | map / early | Arch mesh |
| Mangai Lava Falls | The stream drops into a pit | map (2003 only) | Fall mesh, glow |
| Lake Pala | Lake at 20 m | map | Shore plants |
| Ta-Kini | Position only | map | The temple |
| Ga-Koro | 200 x 180 m reserved on Naho Bay, 87 m offshore | map | The village, its causeway |
| Naho Bay, Ga-Wahi Beach | Bay, beach south-east of the village (204 m zone), bamboo and Harakeke | map / design | Reeds, lily pads |
| Naho Falls | 32 m cliff, the Hura-Mafa drops over it | text | Waterfall mesh, the Kaukau sculpture |
| Hura-Mafa River | Winding valley from Ihu's east flank | map | Bank plants |
| Gali's landing | Islet in the bay's mouth | map | Canister |
| Ga-Kini | Anchor in the water beside the map's marker | map ("underwater") | The temple |
| Po-Koro | 250 x 200 m of level ground at 41 m on the desert's edge | map (between two unlabelled markers) | The village |
| Path of Prophecies | A graded way east of Po-Koro | text (spot: design) | The statues |
| Motara crossing | Four ways meet | text (spot: design) | Signpost |
| Po-Wahi Quarry | A walled yard 190 m across, 22 m deep, one mouth | text (spot: design) | Benched faces, the six giant Kanohi |
| Leva Bay, Po-Wahi dock | Bay and beach at its inner corner (157 m zone) | text (spot: design) | The stone dock |
| Tiro Canyon | Canyon 50 m deep with cliff bands, a stream to Naho Bay | map | Rock detail |
| Onu-Koro | Surface position only; 250 x 200 m reserved for the cavern | map | Everything: it is underground |
| Onu-Wahi coast | Cove (Onua's landing, 111 m zone) | map (moved to the shore) | Canister |
| Papa Nihu Reef | Islets off the north-west coast | map | Reef detail |
| Ko-Koro | 180 x 150 m of level ground at 139 m in a hollow between Ihu's west ridges, conifers around | map | The village, the ice above it |
| Ko-Wahi Beach | Cove below the ice cliffs (194 m zone) | map | Canister |
| Mount Ihu | Massif to 642 m, seven ridges | map | Glacier detail |
| The Drifts, North March | Snowfields; the saddle between the mountains | text | Outpost, cable car |
| Ko-Kini | Position only | map | The temple |
| Kini-Nui | 120 x 120 m at 58 m, a shallow stream across it, a 15 m fall beyond its west edge | map | The temple, Amaja-Nui |
| Le-Koro | 220 x 220 m of marsh ground beside Lake Kanae, kept clear | map | The trees that carry it, the village in them |
| Lake Kanae | Lake with a north-west arm, outlet to the sea | map | Reeds |
| Fau Swamp | Flat with pools, 590 m across | map | Swamp plants |
| Le-Kini | Position only | map | The temple |
| Kanae Bay, Kumu Islets | Bay; islets off the south cape | map / early | - |

### 3.5 Natural routes

Twenty routes join the regions, 11.0 km in all (list and lines: `layout.py` `ROUTES`, as built in
`island.json`). They are not roads: where the land stands in the way it is cut to a valley, gully or pass whose
floor climbs no faster than 0.36 (0.5 on the Ko-Wahi mountain ways, 0.45 to Ko-Wahi's beach) and whose sides
open with depth; ground already walkable is left alone; a village's ground is never cut. The world bible (4.8)
records that almost none of them has a source: the walkable surface network is decision D-11.

### 3.6 The world map

Opened from the HUD's map button (or M on a keyboard) at any time during exploration; the game holds still
while it is open and resumes where it was.

- **The chart** (`tools/matanui/08_chart.py` -> `chart.webp`, 1536 x 2352 px at 2 m, 172 KB) is painted from the
  island as built, never from a reference picture: the coast is the land mask, the relief is the height field
  under a north-west light, the colours are the ground's own far-view colours leaning to each region's tint,
  the forest is the canopy the scatter step laid, water and lava are where the terrain step put them, the dotted
  ways are the routes as cut. It borrows the manner of the printed maps of Mata Nui only: a painted relief from
  straight above, a region to a colour, an inked coast on a blue sea. It is redrawn by the pipeline whenever the
  island changes.
- **What is on it**: the whole silhouette; the six Wahi named across their land in their own colours; the six
  Koro (Onu-Koro hollow, marked as lying below), Kini-Nui, Mount Ihu and the Mangai at every zoom; lakes from a
  little closer, then the Kini, bays, structures, landforms, the river, and the landings at the closest zooms
  (42 places in all, from the same list the game announces places from). Names are drawn by the game over the
  chart, so they are sharp at any zoom; each takes a free place beside its sign, the most important first
  (evidence 212: all sixteen head names fit a phone held sideways with the whole island in view).
- **The player**: an arrow at his real position, turned the way he faces, with his fighter's name; computed at
  every frame from his world coordinates through one conversion (`mapView.js`), which the tests cover both ways.
- **Moving about it**: one finger drags, two fingers pinch about the point between them, a double tap or the
  wheel zooms, buttons for closer, further and "centre on me"; a tap on a place gives its region, name, and how
  far and which way it lies from the player ("TA-KORO, 250 m S"). The middle of the screen can never leave the
  chart; a compass and a scale bar that keeps to round metres stay in the corner.
- **Underground layer**: chosen by itself when the player is below ground, or by its tab. It shows the surface
  as a ghost and what is known to lie below: today the 250 x 200 m reserved for Onu-Koro's cavern and Onu-Kini's
  mark, with a line saying the caverns are not dug yet. Tunnels will be drawn by the pipeline when they exist.
- **Checked in the built game** (`tools/matanui/mapshots.cjs`, real taps and touch gestures, phone 844 x 390 and
  1280 x 720): the button opens it and the game is paused; the arrow is drawn exactly where the player's world
  position projects; a pinch zooms, a drag moves the chart, "centre on me" centres him even straight after a
  flick; close, Escape and M return to play. Two faults were found this way and fixed: after a flick the browser
  swallows the next tap's click, so the buttons act on the press; and the click that followed the close button
  fell through to the HUD's pause button under it, so that click is swallowed.
- Code: `src/js/world/worldMap.js` (the screen), `mapView.js` (its arithmetic, 13 tests), `CONFIG.matanui.map`
  (which kinds of place show from which zoom, colours, sizes), markup and styles in `src/index.html`, `style.css`.

### 3.7 Villages: the structures system, and Ta-Koro

**The system** (used by every village to come).

- **Architecture kits** (`tools/matanui/kits/arch.py`, `kit_koro_<x>.py` -> `assets/world/kits/koro_<x>.glb`): a
  village's pieces written as rules, in flat-faced masonry, at three levels of detail (everything; masses, ledges
  and lights; silhouette and brightest lights). Four materials, picked by name: `stone` (the kit's colour broken
  by one of the ground's rock textures and laid in courses of blocks by the shader), `paint`, `glow` (windows,
  flames, fire-lit doorways: shown in the kit's own colour, flames swaying), `halo` (the light a flame throws on
  a wall or on the ground: added to the picture). Each kit's header says what a source shows and what is ours.
- **Layout** (`tools/matanui/09_structures.py` -> `island.json` `structures`): where every piece stands, from
  rules on the site's own ground (never typed coordinates), with what is solid (boxes and circles with a top)
  and what is walked on (decks). It prints what it built and checks itself (every model in its kit, every piece
  on its ground, the deck's ends on the ground).
- **In the game** (`src/js/world/structures.js`, rules in `structuresData.js`): a site is ONE mesh per material,
  made at the level its distance is worth (within 400 m of its edge, to 1100 m, to 6 km) and remade when that
  changes; its solid things and decks go to the ground rules once. Four draw calls for a whole village.
- **Ground laid by hands** (`layout.py` `PAVED`, material `paving`): inside a village the terrain itself is
  flagstones, level to the stone, toned to the place. Nothing lies on the ground to z-fight with it.
- **Shadows**: the sun's shadow map draws walls' shadows round the viewer; from further off the ground carries
  them baked (`03_export.py` `built_shadow`, from the same boxes and circles).

**Ta-Koro** (kit `koro_ta`, 16 pieces; bible 5.1; plan picture `production/qa/evidence/229`).

| What | As built | From |
|---|---|---|
| Wall | A ring round the rock's level ground: 35 sections of 12.4 m, 3.2 m thick at the foot, 10 m to the upper ledge in three battered tiers with projecting ledges, crags above; a tapering tower (17 or 20.5 m) at every joint | "high, fortified walls" (text); tiers, ledges and crags from the 2001 game's screen; every measure and the towers at the joints are ours |
| Dwellings in the wall | 21 of the 35 sections: a front standing out of the inner face with a villager's door (1.5 x 2.45 m), half of them shut, half open on a fire-lit room under a porch slab | "the majority of which were built into the walls" (text); their look is ours |
| Windows | Tall, narrow, round-topped, amber, at uneven heights, a fifth of them dark | The screen (colour #e7b534 measured on it) |
| Gatehouse | Two pylons to 21 and 22 m, the gateway 6.5 m wide and 8 m high in a stepped surround, the gate slab lifted in its slot, a gallery of windows, small flames over the gateway and torches beside it with their light on the stone, the passage red with firelight | The screen for its manner; "the gate lifts once the bridge is up" (text); sizes ours (a fighter of 5.2 m passes) |
| Bridge | Six stone piers end to end from under the gate to the shore, each 11 x 10.8 m with a 0.5 m seam, basalt columns stepping down beside them; one continuous walkway 9 m wide for the ground rules, railed over the lava | "several stone platforms that could be raised and lowered into the lava" (text); number, shape and size ours |
| Bridge head | A lesser gate on the lake's rim and a closed masonry house beside it | "a small fortress" at the lake's entrance, a "winch room" (texts); look ours; no winch shown |
| Huts | 22 free-standing domes of 5, 6.5 and 8 m between the court and the wall: pale shell, two dark lines round it, portholes, a low stepped base, most doorways open on firelight | The one hut in the screen; "glowing openings" is from memory of the game (research 02); count and placing ours |
| Court and street | A court clear to 26 m from the middle; a street from the gate lined by three pairs of flame-topped pillars; ten braziers with their light on the flags; three pillars by one hut as in the screen | The screen for the pieces; the plan is ours |
| Ground | Dark flagstones, level at 14.0 m | "dark flagstones with pools of amber light" (the screen) |
| Left empty | The court's middle (the Ta-Suva's place), a tunnel doorway, the winch | No reference: `MATA_NUI_EXTERNAL_ASSETS.md` TA-01 to TA-03 |

In the game (evidence 217 to 229; 221 was taken again after the lava fall behind the village was redrawn, the
others show it as the striped sheet it was): from the shore the fortress stands on its rock with the Mangai behind it;
a fighter walks the 170 m from outside the bridge head to the court in 27.5 s without leaving a straight line,
is stopped by the wall and its dwellings, and cannot step off the bridge's side (4.5 m from its middle, 9 m above
the lava). From 1.6 km the silhouette and its lights still read (the third level, 9 497 triangles).

## 4. Checks and measurements

### 4.1 Walk test (`tools/matanui/04_check.py`, 2026-12-03, at the new scale)

Floods the grid from Ta-Wahi Beach with the game's rules (climb 1.0, wade 1 m, no lava), both ways.

- Reached: 95.2% of the land; 97.4% of the ground a body can stand on.
- Ground a body can stand on: 68.6% of the land. Steeper than a body climbs: 18.1%.
- Every landmark is reached except those meant not to be on bare terrain: Ta-Koro (bridge), Ga-Koro (causeway),
  Onu-Koro and Onu-Kini (underground), the Mangai's crater (lava), the Kumu Islets, the reef, Gali's landing.
- Steepest 10 m along any route: 0.97 (le_south, a bank at a ford); 0.89 on the climb to Ko-Koro, 0.79 on the
  way from Ko-Koro to Le-Wahi; all others at or below 0.71.

### 4.2 Automated tests

574 pass (`npm test`), 72 of them the island's (`tests/unit/world/`). New in the second issue: the rings' block
choice (the regression of 4.4), a ring that begins far out, size-based detail, the view wedge, span codes,
per-model capacities. New in the third: the map's arithmetic (world, chart and screen frames both ways, the
clamp, zoom about a point, pinch, name placement, picking, scale bar, the arrow, bearings, markers by zoom).
New in the fourth: the structures' rules (where a turned piece's points go, a site merged into one mesh per
material, the level of detail by distance with its slack, a solid box handed to the ground rules turned their
way). The pipeline checks itself where the game's tests cannot reach the shipped data: `09_structures.py`
prints whether every model is in its kit, how far every piece stands off its ground, and where the deck's ends
meet the ground; `tools/matanui/koroshots.cjs --walk` walks the fighter through the village in the built game
(evidence 228: the log and three pictures).

### 4.3 In the game: triangles a frame

Headless Chromium, SwiftShader, 1280 x 720, the gameplay camera behind Toaku; triangles and draw calls as
three.js reports them for one frame. These are counts, not frame rates, and not a phone.

| Place | Triangles before (commit `1f6b6e5`) | Triangles now | Draw calls now (before) | Terrain | Water, lava | What stands on the island |
|---|---|---|---|---|---|---|
| Ta-Wahi Beach, the start | 517 497 | **190 031** | 99 (112) | 80 640 | 39 904 | 62 942 |
| The Lake of Fire's rim | 151 526 | **100 899** | 66 (77) | 71 424 | 3 646 | 19 284 |
| Deep in Le-Wahi's forest | 1 045 819 | **422 483** | 122 (123) | 89 856 | 26 232 | 299 850 |
| Kini-Nui | 713 407 | **329 424** | 118 (118) | 105 984 | 30 024 | 186 871 |
| Po-Koro | 777 235 | **237 849** | 149 (183) | 115 200 | 67 424 | 48 680 |
| Ko-Koro | 655 240 | **235 719** | 103 (113) | 92 160 | 30 220 | 106 794 |
| The Lake of Fire's rim, with Ta-Koro built | - | **130 799** | 71 | 71 424 | 3 646 | 19 284, and the village 27 398 in 4 calls |
| On Ta-Koro's bridge | - | **132 018** | 67 | 78 336 | 3 646 | 13 591, and the village 27 398 |
| Ta-Koro's court | - | **231 812** | 94 | 87 552 | 29 254 | 78 561 (the forests beyond the wall, drawn though hidden), and the village 27 398 |

Where the triangles go now: the terrain 70 000 to 120 000 (35 to 52 tiles of 2304), fresh water and lava up to
67 000 (they are meshed at the height grid's 3 m everywhere), the fighter about 5 600, and what stands on the
island 19 000 to 300 000. The two that have not been reduced are the terrain and the water: both are phase 10
work (coarser fluid meshes away from the viewer, tile split distances, indexed tile geometry).

- One refill of the near ring (a quarter turn of the camera): 0.1 to 0.3 ms.
- Game step: 1.1 to 2.5 ms median; the longest step in 90 after a jump across the island 5 to 19 ms (blocks being built, one a frame).
- Buffers held for what stands on the island: 4 to 6 MB (was 19 to 24 MB); terrain tiles 14 MB at one place.
- A village costs its whole level of detail while it is near: Ta-Koro 27 398 triangles (9 497 at its third
  level, from 1.1 km), four draw calls. In its court a third of the frame is still forest that the wall hides:
  nothing culls what stands behind a building yet (phase 10).

No frame rate on a phone has been measured. The budget (30 FPS on Android) is unverified.

### 4.4 Defects found and fixed in this issue

- **Travelling to Ta-Koro's rock never returned** (after the rescale). The far ring chose the blocks to build
  inside a square around the viewer and dropped them outside a circle; where the square's corners lay on the
  island they were built, dropped and wanted again without end. One measure now decides both
  (`propsData.js` `nextBlock`, `blockStale`), with a regression test that was seen failing against the old rule.
- **Distant trees were bright green domes** and near ones were lit as if under their own shade: crowns are
  now several masses at every level, take the open sky's shade, and the merged rings use the scene's own light.
- **Kini-Nui's stream fell into its ravine inside the temple's ground**: the fall is moved beyond its edge.
- **A stream on a hillside was white from bank to bank**: white water now needs a slope of about one in ten.

## 5. Sources and what could not be reached

- Used: the owner's PDF (visual reference bible) and its 31 embedded images (`design/mata-nui/reference/`, with
  `manifest.json`), and the search digests recorded in `design/mata-nui/research/01` to `04`.
- Not reached: every page and image behind the PDF's URLs and behind the research URLs (hosts blocked, change
  declined); the HTML file the PDF mentions (not attached); the film, the games, the comics and the guide books
  themselves.
- Consequence: nothing in the build has been compared with a primary source. The bible tags every statement
  with what it rests on, and its section 9 lists what was not found.

## 6. Interpretations (design decisions) that shape the build

Full log: bible section 10. The ones a player meets first:

- Every size in section 2 is a gameplay target of the owner's, not a canonical measurement; no source gives the
  island's size in a form that could be built from (bible 3).
- The coast's low and steep stretches come from noise weighted by region, not from a source; the five authored
  beaches are where the maps or texts put a landing.
- Ta-Koro has one bridge, facing the beach approach; the Charred Forest lies west of the lake.
- Ta-Koro's plan is ours throughout: no source gives one. What the texts and the one screen give (a fortress,
  high walls, most huts in the walls, the bridge of platforms, the manner of the masonry and its lights) is
  listed against what is ours in section 3.7 and in `kits/kit_koro_ta.py`. Its masonry follows the 2001 game's
  dark grey, not the 2003 film's khaki blocks (bible D-33).
- The Quarry stands inland in the Motara; one dock, on Leva Bay.
- Ko-Koro's ground is at 139 m, lowered from the mountain's own 234 m there so it can be walked up to.
- A crust arch over the lava river and the walkable North March are ours (the texts give a cable car).
- Region sizes: Ko-Wahi is larger than Po-Wahi in the build; a wiki digest calls Po-Wahi the second largest.
- Outline: the build's length to width is 1.68; the official dimensions give 2.0. The north and south ends
  come from an early concept painting.
- Vegetation: no source describes a species' form. Crowns in lobed masses with large leaves standing out of
  them, buttressed giants, the palm, the bamboo stand and the conifers are this project's reading of what the
  2001 game's screens show (bible 6.1); the mix and every proportion are ours.

## 7. External assets required

`MATA_NUI_EXTERNAL_ASSETS.md` is the list and the specification: the delivery contract for a hand-made GLB
(units, axes, levels of detail, the four material names, budgets, how it is placed) and, for Ta-Wahi, one entry
per asset with what the sources give, what reference is missing, the place kept for it in the world and its
size and budget: the Ta-Suva, the tunnel doorway, the winch, Ta-Kini, the Great Telescope, the Amaja Circle,
the Toa canister. The other regions have one line each there until their village is built.

Nothing in the game stands in for any of them: their places are empty. What the kits build (walls, gates,
huts, bridge platforms) is architecture whose manner a source shows; each kit says what is ours.

## 8. What the vegetation is and is not

The trees and rocks are stylised low-polygon models written by scripts, in the manner of the 2001 game's flat
shapes; they are the game's vegetation, not stand-ins, but they are not what an artist would model: leaves are
single large blades, bark has no texture of its own (it borrows a ground texture's grain), and there is no
undergrowth yet. If the owner wants a richer forest than this can give, the kit contract
(`tools/matanui/kits/README.md`) is also the specification an artist's GLB would have to meet to drop in.

## 9. Limitations today

- One village is built (Ta-Koro); the other five, Kini-Nui and every landmark structure are not. No villager or
  enemy anywhere; no undergrowth, grass or reeds.
- Ta-Koro: its plan is this project's; no door opens (no interiors, by the brief); the Ta-Suva, the tunnel
  doorway and the winch are missing (no reference); a hut far from the viewer is not shadowed by the wall beside
  it (the built things take the island's large shadows and the near shadow map, not each other's baked ones);
  the whole village is one level of detail at a time, 27 398 triangles while it is near.
- Underground Onu-Wahi does not exist.
- The map's underground layer has nothing to chart; the map has no fog of discovery and no way-marks set by the player.
- Waterfalls and the lava falls are still the fluid's own surface where it stands steep, not meshes of their
  own: there the pattern is now laid along the face and runs down it (white threads of water, glowing lava with
  dark threads; evidence 230, 231), but there is no spray, no mist and no pool turbulence at their feet.
- Region borders are hard in places in the far view (grass against ash, jungle floor against rock).
- The jungle floor reads as an even green; it wants litter, mud and roots.
- At the edges of the merged rings the dither that hides the hand-over is visible as stipple at 720p.
- The lava flow's pattern stretches where it runs down the Mangai's flank.
- Ground textures are procedural paintings, not photographs of anything; they repeat every 6 m.
- All light is one fixed afternoon.
- Triangle counts in the forest are still high for a modest phone (section 4.3), and nothing is measured on one.

## 10. Change log of this report

- 2026-12-03: first issue.
- 2026-12-03: second issue. World scale (new section 2); rocks and vegetation (3.3); measurements redone at
  the new scale; defects of 4.4; limitations revised.
- 2026-12-03: third issue. The world map (3.6).
- 2026-12-03: fourth issue. Villages begin: the structures system and Ta-Koro (3.7); the paving ground material;
  `MATA_NUI_EXTERNAL_ASSETS.md` (section 7 now points to it); measurements at Ta-Koro (4.3).
