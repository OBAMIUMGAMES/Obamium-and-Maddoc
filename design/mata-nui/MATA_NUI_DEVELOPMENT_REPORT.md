# MATA NUI DEVELOPMENT REPORT

Running record of the open-world mode "MATA NUI" of BIONICLE ITALIA: BRAWLERS. Updated at every checkpoint.
Companion to `MATA_NUI_WORLD_BIBLE.md` (what the island is, by which evidence); this file says what is built,
how it was checked, what is still a placeholder and what comes next.

Last update: 2026-12-04, eleventh issue (0.24.0: the fixes for what the first test of 0.23.0 on phones found -
objects popping in, still water, invisible walls - with an audit of every site and a developer collision view;
every before and after is in `MATA_NUI_POST_ALPHA_FIXES.md`).
Earlier: the island rebuilt at the owner's scale, rocks and vegetation as systems inside a frame budget, the
scale study (second issue), the world map (third), the structures system and Ta-Koro (fourth), Ga-Koro and
Po-Koro (fifth), Ko-Koro (sixth), Le-Koro (seventh), Kini-Nui (eighth), Onu-Koro (ninth), the first playable
Android build, 0.23.0 (tenth).

## 0. Resume here

**Last completed step:** 0.24.0, versionCode 28, `builds/toaku-desert-brawl.apk`, 15.2 MB (15 227 589 bytes),
debug-signed: the fixes for what the testers of 0.23.0 found on phones (`MATA_NUI_POST_ALPHA_FIXES.md`). What
stands on the island crossfades between its levels and is built ahead of a runner; the water moves by its kind
(sea, lakes, rivers, falls, Onu-Koro's stream); solid things are fitted to what is drawn and Ga-Koro's walkways
traced from their leaves, held by an audit of every site; a developer collision view (pause, COLLISION, or F4).
Regression specs for pop-in and collisions were watched failing on 0.23.0 (`tests/integration/world/`). **No frame
rate has been measured on a phone**: the build carries a developer overlay for that (pause, PERF).

**What is not finished is one list: `MATA_NUI_REMAINING_WORK.md`.** Read it before anything else.

**Next, in order:**

1. The owner's test on a real device, with the overlays: frames a second and the worst frame at the places the list
   names, and the testers' three faults looked at again where they were found (the list's section 1). Its result
   decides which of the measured performance items (4.3; the list's section 4) are done first.
2. Then what the list defers: landmarks that need hand-made assets, more ways into Onu-Koro, the lifts, village
   refinements, ground cover; and a decision on enemies on the island.

**How to rebuild the island** (each step reads the ones before; about five minutes in all):

```
cd tools/matanui
python3 01_terrain.py      # heights, water, lava, routes        -> out/terrain.npz, out/placed.json
python3 02_surface.py      # materials, far-view colour, shadow  -> out/surface.npz
python3 09_structures.py   # villages: where every kit piece stands, what is solid, what is walked on, what
                           # the scatter must keep clear -> out/structures.json, out/structures-<site>.png
python3 06_scatter.py      # rocks, trees, plants; the canopy (it reads what 09 built and stays out of it)
                           # -> assets/world/matanui/props.bin, out/props.*
python3 08_chart.py        # the map screen's chart, painted from all of the above -> assets/world/matanui/chart.webp
python3 04_check.py        # can the island be walked? (observations; --strict fails on an unreached landmark)
python3 03_export.py       # -> assets/world/matanui/ (what the game ships; bakes the walls' shadows on the ground)
node walkcheck.mjs --strict   # every village walked by every body's size, on the exported data (under a second)
python3 07_travel.py       # the island's measured size and walking times -> out/travel.json (a report)
python3 05_textures.py     # only when a ground material changes -> assets/world/matanui/ground.webp (35 s)
python3 kits/kit_rocks.py  # only when a model changes (also kit_ta, kit_ko, kit_le, kit_ga) -> assets/world/kits/
python3 kits/kit_koro_ta.py   # a site's architecture kit (also kit_koro_ga, kit_koro_po, kit_koro_ko, kit_koro_le, kit_kini_nui, kit_koro_onu) -> assets/world/kits/<kit>.glb
python3 kits/check.py ../../assets/world/kits/koro_*.glb ../../assets/world/kits/kini_nui.glb --strict   # the kit files measured: thin or turned triangles, levels, bounds
cd ../.. && npm run build:web && npm test
node tools/matanui/scale.cjs <out-dir>                      # the scale study's pictures, from the built game
node tools/matanui/koroshots.cjs <out-dir> --site=<id> [--only=name,...] [--walk]   # a village from set places; --walk: the fighter walked through it on the game's controls
node tools/matanui/caveshots.cjs <out-dir> [--only=name,...] [--walk]               # the same for Onu-Koro: under the ground, and the walk in from the canyon
node tools/matanui/combatcheck.cjs [--fighters=..] [--places=..]                   # every fighter's moves and ultimate on and under the island; where the camera was; the island afterwards
node tools/matanui/smokecheck.cjs [--only=horde,vs,island,map,perf]                # the game as a whole: horde, VS, a run across the island, the map, the overlay
npm run build:apk                                                                  # builds/toaku-desert-brawl.apk (debug-signed)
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
- Captures take 60 to 90 s each under software rendering: run long capture jobs in the background, and retake
  only the pictures a change touches (`koroshots.cjs --only=`). What can be checked without a picture is checked
  without one: `walkcheck.mjs` (can it be walked, by whom, where does it leak) and `kits/check.py` (is the file
  sound) take a second between them.

## 1. Status by phase

| Phase | What | State |
|---|---|---|
| 1 | Research, reference set, world bible | Done. Bible complete (sections 1 to 10, decision log D-01 to D-43). |
| 2 | Game analysis, scale | Done, then redone on the owner's targets of 2026-12-03 (section 2). |
| 3 | Geography: coast, heights, water, lava, routes | Done for the surface at the new scale. Under the ground: Onu-Koro's cavern, its tunnel and the Great Mine (3.13), as floors under the terrain. |
| 4 | Mode, traversal, collision, streaming, camera | Working in the game. Solids fitted to what is drawn and audited site by site; props streamed without pop-in (0.24.0). Open: menu check on small phones, a long continuous walk, regression captures, swimming (deep water is a barrier). |
| 5 | Six biomes and transitions | Ground materials, per-region air and light, canopy colour in the far view: in. Transitions between regions are still hard in places (section 9). |
| 6 | Villages and landmarks | **All six villages and Kini-Nui built** (sections 3.7 to 3.13) on the system every site uses, Onu-Koro under the ground. The landmarks' structures (telescope, Kini, quarry statues and the rest): not started; they wait for hand-made assets. |
| 7 | Vegetation, props | Rocks, trees and large plants: placed and drawn island-wide as systems. Small ground cover, fall meshes: not started. |
| 8 | World map | Done for the surface (section 3.6). Its underground layer draws the caves that are dug from their floors (Onu-Koro's cavern, tunnels, the mine's ring) and marks the player there; no painted underground chart. |
| 9 | Fighters and combat on the island | **Checked** (4.5): all three fighters' moves and cinematic ultimates at four places, on the surface and under the ground; cinematic cameras kept out of rock and roofs. No enemies are placed on the island (a decision). |
| 10 | Optimisation, profiling, APK | **APK 0.24.0 built**: 0.23.0 (the island's first) with the testers' faults fixed, and developer performance and collision overlays. Props are inside a budget and villages are drawn by what still shows of them (4.3); terrain and water are not yet reduced and nothing is culled behind terrain: left until a device says what matters (`MATA_NUI_REMAINING_WORK.md` section 4). Not measured on a phone. |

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
- **Changed in 0.24.0** (`MATA_NUI_POST_ALPHA_FIXES.md` 2 and 3): the water moves by its kind (two layers of
  ripples, a river's pattern carried by its flow without shearing, falls from 23 degrees, a swell and surf on a grid
  of sea about the viewer, Onu-Koro's stream in a water material of its own); every offset is wrapped, so a phone's
  shader precision holds. Solid things are convex outlines fitted to what is drawn, per floor height, and may hold
  only feet in a range of heights. `dist/world/matanui.js` is 9.7 MB (8.8 MB in 0.23.0: the outlines add 0.9 MB).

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

**Changed in 0.24.0** (`MATA_NUI_POST_ALPHA_FIXES.md` 1): levels no longer switch when the near ring is refilled.
Each thing hands over between neighbouring levels by a dithered crossfade decided by its own distance every frame,
on one schedule shared by the instances and the merged rings (`propsData.js fadeEdges`); plants go on into the mid
ring; both instance levels cast shadows, from the level drawn, in every direction round the viewer; the rings build
the blocks nearest to where the viewer will be in 2.5 s. The rings reach as far as before.

### 3.4 Locations

"Terrain" means the landform exists in the height field. The six villages and Kini-Nui have their structures (sections
3.7 to 3.13); every other location is terrain only and does not look finished. Evidence levels are those of `layout.py` (`map`, `early`, `text`, `design`); the bible explains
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
| Ga-Koro | **Built** (3.8): twelve floating leaves on Naho Bay, 186 x 163 m across, their tops 0.6 m above the sea over water dredged to 2.6 m; one walkway of 50 m to a stone gate on the beach | map; its plan is ours | The gate's mechanism, Ga-Suva, boats, the pump (`MATA_NUI_EXTERNAL_ASSETS.md` GA-02 to GA-04); villagers |
| Naho Bay, Ga-Wahi Beach | Bay, beach south-east of the village (204 m zone), bamboo and Harakeke | map / design | Reeds, lily pads |
| Naho Falls | 32 m cliff, the Hura-Mafa drops over it | text | Waterfall mesh, the Kaukau sculpture |
| Hura-Mafa River | Winding valley from Ihu's east flank | map | Bank plants |
| Gali's landing | Islet in the bay's mouth | map | Canister |
| Ga-Kini | Anchor in the water beside the map's marker | map ("underwater") | The temple |
| Po-Koro | **Built** (3.9): 250 x 200 m of level sand at 41 m closed by a ring of rock with one way in, 13 m wide, toward the road; 42 domes in twelve yards; the Koli field of 46 x 30 m between two terraces | map (between two unlabelled markers); its plan is ours | The gate carved as a head, Po-Suva, the field's goals, the bazaar (PO-01, PO-04, PO-05); villagers |
| Path of Prophecies | A graded way east of Po-Koro | text (spot: design) | The statues |
| Motara crossing | Four ways meet | text (spot: design) | Signpost |
| Po-Wahi Quarry | A walled yard 190 m across, 22 m deep, one mouth | text (spot: design) | Benched faces, the six giant Kanohi |
| Leva Bay, Po-Wahi dock | Bay and beach at its inner corner (157 m zone) | text (spot: design) | The stone dock |
| Tiro Canyon | Canyon 50 m deep with cliff bands, a stream to Naho Bay | map | Rock detail |
| Onu-Koro | **Built** (3.13), under the ground: a cavern of 250 x 200 m, its floor at 4.5 m under a plateau of 40 to 58 m; 69 dwellings, the Turaga's hut, a stable, stalls, 27 columns, lightstones, a stream; the Great Mine beyond a railed tunnel; the way in a doorway in the headwall at the west end of Tiro Canyon and 166 m of tunnel | map (the cavern's middle 57 m south-west of it, where the rock allows); its plan is ours | Onu-Suva, the Great Hall, the Takara pit, the Great Sundial, the other mouths and the long tunnels, the lift as a thing that moves (`MATA_NUI_EXTERNAL_ASSETS.md` ON-01 to ON-07); villagers |
| Onu-Wahi coast | Cove (Onua's landing, 111 m zone) | map (moved to the shore) | Canister |
| Papa Nihu Reef | Islets off the north-west coast | map | Reef detail |
| Ko-Koro | **Built** (3.10): 180 x 150 m of level snow at 139 m in a hollow between Ihu's west ridges, enclosed by 54 sheets of ice 11 to 37 m tall; the gate a gap toward the gully on the south-south-east, a vaulted back way on the north; the Sanctum on a terrace; 18 ice huts round a plaza clear to 26 m | map; its plan is ours | The gate itself, the crevasse it faces, the block of ice over the village, Ko-Suva (`MATA_NUI_EXTERNAL_ASSETS.md` KO-01 to KO-06); villagers |
| Ko-Wahi Beach | Cove below the ice cliffs (194 m zone) | map | Canister |
| Mount Ihu | Massif to 642 m, seven ridges | map | Glacier detail |
| The Drifts, North March | Snowfields; the saddle between the mountains | text | Outpost, cable car |
| Ko-Kini | Position only | map | The temple |
| Kini-Nui | **Built** (3.12): the temple on the north bank of the stream that crosses its 120 x 120 m ground at 62 m, looking south: a platform 40 m square and 5.6 m high with a crowned floor, a front stair 14 m wide, four leaning pillars of 24 and 18 m, a bridge of 21.5 m over the stream; the valley floor open to 110 m; the stream's 15 m fall beyond the ground's west edge | map; its plan is ours | The Suva-Kaita, the Amaja-Nui and the giant head, Mangaia (`MATA_NUI_EXTERNAL_ASSETS.md` KN-01 to KN-05) |
| Le-Koro | **Built** (3.11): a woven plaza 19 m in radius and five lesser decks 24 m over the marsh beside Lake Kanae, among twelve trees of 56 to 70 m; eight walkways; a ramp of 1.4 turns round the great tree; the jungle grows up to 68 m from its middle | map; its plan is ours | The lift (the ramp is ours, not the lift), Le-Suva, the horns (`MATA_NUI_EXTERNAL_ASSETS.md` LE-01 to LE-04); villagers |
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
  and lights; silhouette and brightest lights). Six materials, picked by name: `stone` (the kit's colour broken
  by one of the ground's rock textures and laid in courses of blocks by the shader, or left a single stone),
  `fibre` (what grew: leaf, seaweed, mat, cane; broken by a ground texture of plants), `earth` (what was moulded
  or packed: a sand dome, snow, ice; broken by the sand's or the ice's texture), `paint`, `glow` (windows,
  flames, fire-lit doorways: shown in the kit's own colour, flames swaying), `halo` (the light a flame throws on
  a wall or on the ground: added to the picture). Which ground texture breaks a kit's stone, fibre and earth is
  set per kit in `CONFIG.matanui.structures`. Each kit's header says what a source shows and what is ours.
- **Layout** (`tools/matanui/09_structures.py` -> `island.json` `structures`): where every piece stands, from
  rules on the site's own ground (never typed coordinates), with what is solid (boxes and circles with a top)
  and what is walked on (decks: a path with a width, a disc, a turned box for a terrace and, with a rise, for a
  flight of a stair; railed or not; a terrace's floor may swell toward its middle, `crown`, and is walked at
  the floor's own height). A site may have a second way out besides its main one (a back way). A piece may be placed at a size of
  its own (a ring of rock from three models, no two alike). It also says what the scatter step must keep clear
  (every solid thing, the ends of every deck, and `keep` circles such as a gate's approach): `06_scatter.py`
  runs after it and puts no rock or plant there. It prints what it built and checks itself (every model in its
  kit, every piece on its ground, the decks' ends on the ground, the widest room between two rocks of a ring).
- **In the game** (`src/js/world/structures.js`, rules in `structuresData.js`): a site is ONE mesh per material,
  made at the level its distance is worth and remade when that changes: everything within 220 m of its edge,
  masses and lights to 560 m, the silhouette to 2.5 km, nothing beyond. The three lines are what still shows on
  a 720-line screen (a window under two pixels, a storey under four, a 20 m wall under six); they were 400 m,
  1100 m and 6 km, which drew every village from everywhere on a 4 km island (4.3). Its solid things and decks
  go to the ground rules once. Four or five draw calls for a whole village.
- **Ground laid by hands** (`layout.py` `PAVED`, material `paving`): inside a village the terrain itself is
  flagstones, level to the stone, toned to the place. Nothing lies on the ground to z-fight with it.
- **Shadows**: the sun's shadow map draws walls' shadows round the viewer; from further off the ground carries
  them baked (`03_export.py` `built_shadow`, from the same boxes and circles).
- **A village above the ground.** A deck may have a thickness (`thick`): bodies on the ground pass under it. What
  stands on such a deck gives the height of its own foot (`foot`), and is solid, and in the camera's line of
  sight, only from there up: one walks under a hut that stands 24 m overhead, and the camera does not close in
  on it from below. A path that climbs as it turns (a ramp round a trunk) is walked like any path: where two of
  its stretches meet, each follows the other's height in the round of the joint. A deck high over the ground
  darkens the ground under it in the baked shadows, and a thing on a deck throws its shadow from its own foot.
- **Under the ground.** A cave is a set of floors under the terrain (decks marked `under`, each with the height
  of its roof and how `dark` it is). To a body under its roof a cave's floor is the ground and the terrain over
  it does not exist, so the rock is wherever the floor is not: a cavern needs no walls in the rules, only an
  outline (a floor of any outline: `poly`). To a body on the hill above, the cave is not there. A cave is dry
  whatever lies over it. Where a mouth opens, the terrain is cut away inside a box (`holes`: the ground's shader
  discards it) and a porch of the kit stands in the cut. Rock under the ground is material `cave`: lit by
  nothing, the kit's colour being the rock as lamp light shows it; lamps are `glow`, their pools `halo`. The air
  follows the floor one stands on: daylight in the porch, 0.6 dark in the tunnel's first stretch, dark beyond
  its turn, where nothing of the open air is drawn at all (no ground, water, sky, plants or surface villages).
  A cavern's site is drawn only to a viewer in a cave. Fighters are lit by the lamps near them
  (`structuresData.js` `lampLight`: the ambient light warms and rises beside a lamp). The camera's arm stays
  over a cave's floor and under its roof.
- **Checked without a browser.** `tools/matanui/walkcheck.mjs` gives the exported island, with every site's solid
  things and decks, to the game's own ground rules (`ground.js`) and walks each kind of body (a villager, a
  Bohrok, Super Tahu, Toaku, Dreadnought: radii 0.45 to 1.35 m) into every site along its way in, then from its
  middle straight out in 72 directions; it says who arrives, who gets out where no way out is, and who stood in
  water or lava. Where a site has flights of a stair it walks up them from before the lowest one's foot and
  says how high each body gets. Where a site names a way to be walked point to point (`climbs`: Le-Koro's ramp
  from the ground to the plaza) it walks it, and for a village on decks it says whether any walk out of it
  ended below the deck. About a second for five villages; `--strict` fails on a leak, a stair or a way not
  climbed, or a fall. `tools/matanui/kits/check.py` reads a kit
  file back and counts, per model and level: triangles with no area, triangles lit from behind, shells whose
  faces look inward (a hut's inside, a doorway's recess: listed to be looked at), how far a level's bounds drift
  from the finest one's, how far the model reaches under its origin. Both print observations; neither replaces
  looking at the village (`koroshots.cjs`), they say when looking again is needed.
- **Solids fitted to what is drawn (0.24.0;** `MATA_NUI_POST_ALPHA_FIXES.md` 3 and 4**).** The boxes and circles
  typed into the layout were up to 2.83 m wider than the pieces they stood for: the invisible walls the testers
  found. `solids.py`, the last step of `09_structures.py`, fits every solid to what its pieces draw between 0.3 and
  1.8 m over the feet of a body standing there, as convex outlines, one set per floor height, with a knee's margin
  (738 shapes became 4 349 outlines); Ga-Koro's walkway floors are traced from their leaves. The pieces did not
  move: re-running the step leaves every one where it was. `tools/matanui/collisionaudit.mjs` stands every body size
  at every place round every site and sets each stop against what is drawn (1 188 places on 0.23.0's island, 9
  now); `tests/integration/world/collision.spec.mjs` holds the limits. In the game, pause, COLLISION (or F4) draws
  what stops a body round the player.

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

### 3.8 Ga-Koro

Kit `koro_ga`, 15 pieces; bible 5.2; plan picture `production/qa/evidence/242`.

| What | As built | From |
|---|---|---|
| Pads | Twelve floating leaves: one of 22 m radius in the middle to fight on, six of 15 m round it, two of 12 m and three of 9.5 m beyond; flat tops 0.6 m above the sea, veins, a lip, a stem going down into the water; none stands exactly on the star the rule starts from | "huge floating pads growing from the seabed" (text); a bright green surface with leaf-vein streaks (the 2001 game's screen); number, sizes and plan ours |
| Rims | 225 three-metre lengths of raised rim round the pads, open where a walkway lands | The bible's brief asks for a raised rim; ours |
| Walkways | 22, each 6 m wide and 38 to 65 m long (1 003 m in all), of long leaves laid lengthwise, 75 pieces; railed for the ground rules, so no body steps off into the bay | "connected by walkways made from a similar material" (text); leaf strips (the screen); the width is ours (a fighter of 5.2 m passes) |
| Shore walkway and gate | One walkway of 50 m from the southern pad to the beach; 7 m up the sand a stone frame 6.5 m wide and 8 m high in the clear, a grille of canes drawn up | "with one connecting to a gate on the beach"; "a stone gate on the beach"; "a portcullis" (texts); its look is ours and its weight mechanism is not built (GA-02) |
| Huts | Eleven: nine curled-leaf huts of 8.4 and 6.8 m, open at the front under a leaning crest, and two ribbed domes of 5.2 m with a dark triangular opening; each opens toward its pad's middle | The two forms the screen shows; "floating green dome buildings" (text); count and placing ours |
| Mats, looms, plants | Ten woven mats of concentric bands before the huts and on the great pad; seven pale frames strung with threads; 13 clumps of Harakeke and 8 of bamboo on the pads | Mat and loom from the screen; "Harakeke plants and Bamboo" grow from the pads (text); the plants' forms are ours (named, not shown) |
| Water under it | The bay inside the village's ground is dredged to 2.6 m so that every pad floats; one pad lies over the north sandbank, where the bed comes within 0.3 m of the surface | Ours |
| Left out | The gate's weight mechanism and Mata Nui stones, Ga-Suva, boats, the pump | No reference: `MATA_NUI_EXTERNAL_ASSETS.md` GA-02 to GA-04 |

In the game (evidence 232 to 242): the gate stands on the sand with the pads beyond it; a fighter walks the
123.5 m from the sand through the gate along the shore walkway to the great pad in 20 s, his feet at 0.60 m
over a bed up to 7.2 m below, never wet; walking at the great pad's edge he is held 21.7 m from its middle;
walking at a walkway's side he is held 3.0 m from its middle. Dreadnought (5.2 m) and a villager (1.75 m) stand
on the great pad beside a hut for scale (234). 21 240 triangles while near, 9 234 at its second level, 1 263 at
its third.

### 3.9 Po-Koro

Kit `koro_po`, 12 pieces; bible 5.3; plan picture `production/qa/evidence/253`.

| What | As built | From |
|---|---|---|
| Ring of rock | 84 pinnacles (groups of spires 13, 18 and 24 m tall, each stood at its own size, 0.7 to 1.45 of the model's, and its own turn) and 82 low rocks between and behind them, on an oval 7 m inside the ground's edge. No two neighbours leave room for a body: where the first laying left any (1.75 m at the widest), a low rock was set in it, and they now overlap by half a metre at the least | "surrounded by huge rocks and there was only one entrance in" (text); tall jagged pinnacles in cream and peach with hard facets and orange-brown caps (the 2001 game's screen); number, sizes and plan ours |
| The way in | One gap on the east side, where the road from the Path of Prophecies arrives: 13 m wide by rule, 16 m clear between the feet of the two pinnacles that flank it, the ring's tallest; two pennants stand inside it | "only one entrance in" (text). The gate itself, "carved into the mouth of a large Matoran head", is a sculpture and is NOT built: the gap is its place (PO-01) |
| Huts | 42 sand domes: two of 9 m, nineteen of 7 m, fourteen of 5 m, and seven groups grown together (a large dome, a smaller on its shoulder, a small one at its foot); an arched doorway in a raised surround, round window holes; in twelve yards round an open middle, every doorway toward its yard | "domed huts hewn from stone and sand" (text); smooth low domes the colour of the sand with round dark holes and an arched doorway, stacked domes (the screen); count, sizes and the yards ours |
| Koli field | 46 x 30 m of open sand behind the middle, a kerb of 28 low stones round it, a stepped terrace of 36 m (five steps, 2.8 m high) along each long side, a pennant at each corner | A "Koli field" "toward the back of the village" (texts); spectators on stepped tan terraces with pennants (the screen); its size is ours; it has no goals (PO-05) |
| Ground | The site's own level sand, 40.2 to 42.5 m; nothing is paved | The screen's village sand |
| Left out | The gate head, the statues of the road, Po-Suva, the field's goals, the bazaar, the pale carved frame at the screen's edge | `MATA_NUI_EXTERNAL_ASSETS.md` PO-01 to PO-05 |

In the game (evidence 243 to 253): from the road the ring stands closed with one way through; a fighter walks the
154.5 m from the road through the gap to the middle in 25 s without leaving a straight line; walking from the
middle at the ring he is stopped 90.7 m out and stays there. From 1.5 km the ring still reads as a crown of rock
on the desert's edge (251). 31 170 triangles while near, 16 444 at its second level, 8 615 at its third.

### 3.10 Ko-Koro

Kit `koro_ko`, 16 pieces (evidence 270 shows each at its three levels); bible 5.5; plan picture
`production/qa/evidence/267`. The one large picture in hand is the 2001 game's screen of the village; a thumbnail
shows the Sanctum's front.

| What | As built | From |
|---|---|---|
| Enclosure | 54 sheets of ice in two rows round the ground's edge: 38 shoulder to shoulder, each overlapping the last by a quarter, and 16 taller ones behind. A sheet is curved in plan with its hollow toward the village, thick at its foot and thinning to an edge, leaning in as it rises, its top one line climbing to a point near one end; 11 to 37 m tall, 9 to 31 m wide, from three models stood at their own sizes. Eleven clusters of ice spikes among them | "hidden beneath a giant block of ice that separated two glaciers" (text); an enclosure of tall curved slabs, white with teal-grey shade, with pointed shards, the sky showing through a gap at the top (the screen); every measure and the two rows are ours |
| The gate | A gap of 13 m between the two tallest sheets of the first row (30 m), toward the gully the way from Le-Wahi climbs, on the south-south-east; spikes of ice to either side outside | "a single gate facing a massive crevasse" (text). Its look is not known and nothing stands in for it; the crevasse is not cut (KO-01, and "next" in section 0) |
| The back way | A vaulted passage through the ice on the north, 6.5 m wide and 7.5 m high in the clear and 9 m long, where the way from Onu-Wahi arrives, beside the Sanctum | "The only other known entrance was a tunnel that led from the Sanctum to the Drifts"; for the 2001 game "an icy tunnel" (texts). Its form (a plain vault) and its place are ours |
| Sanctum | At the back, turned 19 degrees off the gate's line so that the back way passes beside it: a terrace of ice 30 x 20 m and 3 m high under snow; a stair 10 m wide in two flights of six steps; on the terrace a hall 20 x 10 m and 9.6 m high with a bevelled top, a small arched door, a row of windows high on its face and a second on the bevel; six round-topped towers of 10 to 20 m with an arched window each | "A broad stair, about a dozen steps in two flights" to a terrace, "a blocky ice hall with a small arched door and a row of slit windows, under a cluster of tall round-topped ice towers" (the screen and the thumbnail, as the bible reads them); sizes and the towers' number ours. "The Wall took up the entire building": inside, not built |
| Huts | 18 blocks of ice with rounded corners under a cap of snow (7 x 5.6, 5.6 x 5 and 4.6 x 4.2 m), each with a recessed arched doorway shaded teal toward the plaza and a slit window beside it | "huts made of ice on the ground" (text); block-shaped huts with rounded corners, snow caps and recessed arched doorways (the screen); count and placing ours. "or in rooms carved into the glaciers": not built (KO-05) |
| Plaza, trees | Open snow clear to 26 m from the middle; the ways from the gate, from the back way and from the stair's foot to it kept open; ten conifers under snow, two of them by the stair's foot; eight splinters of ice | "an open snow plaza"; "about eight snow-laden, fir-like conifers" (the screen) |
| Ground | The site's own snow, 137.4 to 139.7 m | The screen |
| Left out | The gate, the crevasse, a roof of ice, the Wall of Prophecy, Ko-Suva, rooms in the ice | KO-01 to KO-06; the roof waits for a decision (bible 9.4 no. 5) |

In the game (evidence 256 to 267): from the gully the two great sheets stand either side of the way in with the
Sanctum seen between them; a fighter walks the 101 m up the gully (17 m of climb) through the gate to the plaza
in 17 s; walking at the enclosure he is held by a sheet 81.5 m out; he climbs the stair from 138.10 m to the
terrace at 140.77 m, crosses it to the Sanctum's wall, and walking at the terrace's edge is held there, 3 m
above the snow; he walks out by the back way in a straight line through the vault. Dreadnought (5.2 m) and a
villager (1.75 m) stand at the stair's foot and before the Sanctum's door for scale (260, 261). 15 816 triangles
while near, 7 622 at its second level, 3 947 at its third.

### 3.11 Le-Koro

Kit `koro_le`, 16 pieces (evidence 285 shows them at their three levels); bible 5.4; plan picture
`production/qa/evidence/282`. The one large picture in hand is the 2001 game's screen of the village in
celebration; a thumbnail looks up a great fluted trunk.

| What | As built | From |
|---|---|---|
| The trees that carry it | Twelve: the great tree west of the plaza (70 m, its trunk 9 m thick), six round the plaza's rim and one beyond each lesser deck (62 and 56 m, 6 and 5.2 m thick). Trunks fluted from foot to fork and spreading in buttresses; the fork at seven tenths of the height, so that the crowns hang some 15 m and more over the decks; a crown is six masses of leaf, single great lobed leaves standing out of it | "trees that reached incredible heights" (text); a massive trunk "vertically fluted" (the thumbnail); big lobed leaves in two greens (the screen); the trees' form, number and height ours. The bible's brief asked for 45 to 60 m: they are taller so that the village hangs in the open |
| Plaza | A woven deck 19 m in radius, 24 m over the marsh (its top at 28.7 m), a bound edge, beams under it, rails between the trunks and the walkways; nothing on it but the frame of chimes at its rim | "a bunch of huts on suspended platforms"; "the Le-Koro central plaza" (texts); a straw-yellow woven deck and the chimes (the screen); size, height and plan ours |
| Lesser decks | Five, 10 and 8 m in radius, at the same height, 38 to 43 m from the plaza's middle, each against a tree of its own | The texts' platforms; number and plan ours |
| Walkways | Eight, 6 m wide and 11 to 24 m long (23 pieces): woven slats, a post and two ropes to each side; from the plaza to each lesser deck and to the ramp's landing, and two between neighbouring decks. Railed for the ground rules | The texts' platforms need joining; rope rails ours; the width is ours (a fighter of 5.2 m passes) |
| Huts | Seven standing on the lesser decks (five of 5.8 m across and 8.2 m tall, two of 4.6 by 6.4 m) and five hanging on vines under the rims: beehives wound in coils of russet fibre, round dark openings, a little woven basket ledge under an opening, a tuft at the tip | "dangling huts which resembled beehives"; huts that "hang in mid-air beneath the platform" (a fan's account) against huts that seem to rise from the deck in the screen: both readings are built, as the bible asks; their look is the screen's |
| The way up | A ramp of 17 pieces winding 1.4 turns round the great tree, 6 m wide, rising 24.2 m at one in three, a post and two ropes along its outer edge, a strut under each piece; at its head a landing and a walkway of 13 m to the plaza | **Ours.** The sources give a lift, "carved out of large pods and attached to long vines", whose look is unknown (LE-01). The ramp is not the lift and is not presented as one: it is there so that a fighter can walk up |
| What hangs and grows | Three loops and nine curtains of vine under the rims, sixteen sprays of great leaves on them | "disguised to look like hanging jungle weeds" (the 2001 website); dark looping vines and big lobed leaves (the screen) |
| Under it | The marsh as the terrain step made it, pools and all (1.9 to 5.4 m): nothing is levelled or built; the decks' shadow lies on it | "suspended high above the Fau Swamp"; "the dark swamp that lies beneath their treetops" (texts) |
| Left out | The lift, Le-Suva, the horns and the flute, perches | LE-01 to LE-04 |

In the game (evidence 271 to 282): from the north one comes out of the jungle under the village, the trunks
standing in the marsh and the huts hanging overhead; one walks under it (through a pool, wading). The ramp is
walked by every body size from the ground to the plaza's middle, 121 m (evidence 283); on the game's controls a
fighter walks from the ramp's landing over the walkway to the plaza's middle in 6 s at 28.69 m, is held at the
plaza's rim 18.7 m out and at a walkway's side 3.0 m out, 24 m over the ground, and does not step off (281).
Dreadnought (5.2 m) and a villager (1.75 m) stand on the plaza for scale (274). 22 632 triangles while near,
9 832 at its second level, 1 736 at its third.

### 3.12 Kini-Nui

Kit `kini_nui`, 5 pieces (evidence 298 shows them at their three levels); bible 5.7; plan picture
`production/qa/evidence/295`. The one picture of the 2001 temple in hand is a thumbnail 185 pixels wide; a second
shows the valley from its rim.

| What | As built | From |
|---|---|---|
| Where it stands | On the north bank of the stream that crosses its ground, its front to the south: the platform's middle at (-325.6, 364.9), the ground 62.3 m at its stair's foot and rising behind it (63.8 m under its back); Mount Ihu behind that, the jungle to the south | "in a valley to the west of the Mangai Volcano"; "A stream runs between the temple's two areas" (texts); mountains behind the temple and grass before it (the thumbnail); "jungle to the south and snow slopes to the north" (the distant view, the map). Which bank and which way it looks are ours |
| Platform | 40 x 40 m at its foot, 28 x 28 m on top, 5.6 m high (its rim at 67.92 m), its four sides sloping at 43 degrees, a low plinth course round its foot; dressed blocks of khaki stone, the floor in slabs and swelling half a metre toward its middle | "a broad flat-topped platform with sloping sides" in khaki to olive-tan stone (the thumbnail). The text has "a broad, flattened dome": the crown is the bible's brief for letting both stand. Sizes ours |
| Stair | In the middle of the front: 14 m wide between two cheek walls a metre thick that climb with it; fourteen steps of 0.4 m, 5.6 m over 12 m (0.47) | "wide shallow front steps" (the thumbnail); their number, the cheeks and the sizes ours (the brief said 12 m wide) |
| Pillars | Four, 2.2 m beyond the foot's corners (44.4 m apart): each two tapering slabs side by side, 1.25 m wide at the foot and 0.72 m at the top, one a little the shorter, a dark cleft between them; leaning outward along the platform's diagonal by a ninth of their height; 24 m in front, 18 m behind | "four tall tapering pillars at its corners that lean outward, the front pair taller", each cleft down its length (the thumbnail); heights from the brief; how far they lean is ours |
| Bridge | On the temple's line, 6.5 m before the stair's foot: 21.5 m long and 7 m wide in three lengths on piers, low kerbs, its deck at 62.42 m, 4.5 m over the stream's bed. For the ground rules a railed path 6 m wide that bodies pass under | "A bridge joins the upper and lower areas" (text). Nothing shows it: plain masonry of the temple's stone, ours. Without it no body crosses the stream's cut |
| Valley floor | Clear of trees to 110 m from the stream's crossing (`layout.py` `clear`): open grass on both banks, the jungle at its edges | "Keep long sightlines to the temple across the valley floor"; planting "at the valley's edge only" (bible 5.7) |
| Left empty | The platform's middle (the Suva-Kaita); the south bank (the Amaja-Nui and the giant head); no way down (Mangaia) | KN-01 to KN-05 |

In the game (evidence 286 to 295): from the south bank the temple stands across the stream with the mountain
rising behind it (286, and from 140 m 292). Dreadnought (5.2 m), Toaku and a villager (1.75 m) stand at the
stair's foot and on the floor for scale (287, 289). On the game's controls a fighter walks from the south bank
over the bridge and up the stair to the floor's middle, 61.5 m in 10 s, from 62.42 m to 68.40 m; on the floor
he is held at its rim, 13.9 m out of 14, and on the ground at the foot of its sloping side, 20.9 m out (294).
Every body size does the same without a browser (296: each arrives, leaves only down the stair, climbs 5.60 of
5.60 m, and none falls). From 800 m to the south only the pillars' tops show over the jungle, before Ihu's snow
(293). 530 triangles while near, in two draw calls; 364 at its second level, 186 at its third.

### 3.13 Onu-Koro

Kit `koro_onu`, 32 pieces, the cavern made to a plan the kit shares with the layout (`kits/plan_onu.py`); bible
5.6; plan picture `production/qa/evidence/311`. The pictures in hand are three thumbnails 185 pixels wide (the
village, the mine, the Cavern of Light) and a 2003 concept sheet that is not used.

| What | As built | From |
|---|---|---|
| The way in | A post and lintel doorway of three great stones in the headwall at the west end of Tiro Canyon, 7 m wide and 7.6 m high inside; behind it 135 m of level passage west, a room where it turns, 22 m south to the cavern's door: 166 m in all, ribbed with dressed stone, a lightstone on the wall every third length. The ground is cut away inside the porch; there is no door, portal or loading | 2001, from Po-Wahi: "The sands give way to the rocks of the mountain", a tunnel mouth, "a long, dark tunnel"; 2003: "A post and lintel doorway which leads underground". Its place is found on the terrain (where the canyon's floor meets the headwall on the tunnel's line); its look and every size are ours |
| The cavern | 250 x 200 m, an uneven oval; its floor at 4.47 m, 0.2 m over the canyon's; its wall upright to 6 m and leaning in to a roof 15 to 25 m up; 12 m and more of rock over it. 27 columns from floor to roof, 3 to 5 m thick; 63 stalactites, a lightstone in each | "a massive cavern", "dozens of stone columns stretching up to the high ceiling", stalactites "decorated with Lightstones" (texts); near-black rock with small lights (the thumbnail); size the owner's, plan ours |
| Dwellings | 69: low domes carved from earth, 5, 6 and 7.5 m across, on a footing, in bands of tool marks, a round doorway in a raised collar with the house's light in it, one or two round windows, a vent; 11 round the plaza, 30 along its ways, 27 built half into the wall; a bench or a lightstone on a pike by many. The Turaga's hut, 10 m, south of the stream, two lightstones on pikes before it | Houses "carved from earth", some "built into the cavern wall"; "each house had a lightstone"; "low dark dome huts with glowing round openings" (the thumbnail); lightstones on pikes outside the Turaga's hut; "a large hut with a shrine in front of it". Count, collars, windows and vents ours |
| Public places | A plaza 26 m in radius, flagged, clear; three market stalls on its rim; a stable with a pen by the west way; stone benches; cobbled ways 6 m wide from the door, to the east, west and south | "a plaza", "a bazaar", "an Ussal stable hut", "cobblestone paths, stone benches" (texts); their look and places ours |
| Light | 30 lightstones on posts along the ways and round the plaza, each with its pool on the ground; light in every doorway; lightstones over the doors and in the stalactites. Rock away from them is near black | "lit only by the occasional torch or candle"; "glowing yellow orbs on posts" (the thumbnail, its colours #e2d77c and #f9f7ca) |
| The stream | A thin line of water from the west wall to the east, south of the plaza, a slab over it where the south way crosses | "a small stream" (text); "a thin turquoise line across the middle ground" (the thumbnail). No depth: one walks through it |
| The Great Mine | East of the cavern by 44 m of tunnel with cart rails: a round chamber 50 m across; a ring 7 m wide to walk, kerbed; three terraces stepping 3.2 m each down to a shaft, ochre where lightstones light them; the lift's platform at the middle, 9 m across, hung by four ropes under a three-legged timber gantry with its wheel, a gangway out to it. On the ring: three ore carts, six heaps of ore with lightstones in them, three winches with buckets over the terraces, three tool racks, timber props; nine ladders between the terraces | "A single lift goes down the shaft"; "a deep circular shaft with concentric ring terraces in brown and ochre and a central lift platform" (the thumbnail). The gantry, the gangway and every piece of gear are ours: the texts give mining, no picture shows equipment. The lift does not move |
| Lightvine | 24 clumps: in the tunnels at the foot of the walls, and by the stream. Blue glowing tubular stems, serrated leaves, a small flower at each tip, their light on the ground | "found growing on the ground of the tunnels of Onu-Wahi"; "tubular plants with serrated leaves and small flowers", "a bright blue" (one wiki; another places it elsewhere). Included at the owner's request (bible D-43) |
| Shut | Two bays in the cavern wall closed with stone and crossed timbers, a lightstone over each: the long tunnels to Le-Koro and Ta-Koro are not dug | The Le-Koro Highway; "TA-ONU-LE-KORO" (texts). The barricades are ours |
| Left out | Onu-Suva (its place before the Turaga's hut is kept), the Great Hall, the Takara pit, the Great Sundial, the Cavern of Light, the cove's and the pass's mouths, the crabs | ON-01 to ON-07 |

In the game (evidence 299 to 310): from the canyon's floor the doorway stands in the headwall, Dreadnought (5.2
m) and a villager before it for scale (299); from inside the porch the canyon shows in daylight through the door
(300). On the game's controls a fighter walks from the canyon into the tunnel without a break, 148 m in 24 s,
the light going from day to 0.6 dark; from the cavern's door to the plaza, 111 m in 18 s; he is held by the
cavern's wall and at the mine's kerb; and he walks back out into daylight. The camera was in rock in none of the
samples (310). Without a browser every body size walks the 288 m from the canyon to the plaza and the 241 m on
to the lift, and none leaves the cavern any other way (312). Under the ground a frame is 61 000 to 92 000
triangles in 15 to 58 draw calls, the surface not drawn; both of its sites together are 53 088 triangles.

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

589 pass (`npm test`), 82 of them the island's (`tests/unit/world/`), 5 the performance overlay's. New in the second issue: the rings' block
choice (the regression of 4.4), a ring that begins far out, size-based detail, the view wedge, span codes,
per-model capacities. New in the third: the map's arithmetic (world, chart and screen frames both ways, the
clamp, zoom about a point, pinch, name placement, picking, scale bar, the arrow, bearings, markers by zoom).
New in the fourth: the structures' rules (where a turned piece's points go, a site merged into one mesh per
material, the level of detail by distance with its slack, a solid box handed to the ground rules turned their
way). The pipeline checks itself where the game's tests cannot reach the shipped data: `09_structures.py`
prints whether every model is in its kit, how far every piece stands off its ground, and where the deck's ends
meet the ground; `tools/matanui/koroshots.cjs --walk` walks the fighter through the village in the built game
(evidence 228, 241, 252: the logs and three pictures each). New in the fifth: a piece placed at a size of its own
(the merge scales it); and, outside `npm test`, the two checks of 3.7 that read the shipped files:
`walkcheck.mjs --strict` (evidence 254: every body arrives in all three villages and none leaves but by the way
out; none stands in water or lava) and `kits/check.py --strict` (evidence 255: no triangle without area or lit
from behind in the three kits the game ships, nor in Ko-Koro's). New in the sixth: a turned stair handed to the
ground rules climbs toward its piece's +z (seen failing first with the turn passed through unchanged);
`walkcheck.mjs` with Ko-Koro (evidence 268: every body arrives by both ways, leaves only by a way out, and
climbs 3.00 of 3.00 m of stair); `kits/check.py` on Ko-Koro's kit (evidence 269). New in the seventh, both seen
failing first: a ramp that winds as it climbs is walked from its foot to its head at the ramp's own height; what
stands on a deck is solid, and in the camera's line of sight, from its own foot (a body under the deck walks
through, one on it is held). `walkcheck.mjs` with Le-Koro (evidence 283); `kits/check.py` on its kit (284).
New in the eighth, seen failing first: a terrace with a crown swells toward its middle and is level with its
rim all round, and a body walks it at the floor's own height to the rail. `walkcheck.mjs` with Kini-Nui
(evidence 296; its stair measure now ends where a body first stands at the flights' head, since the floor
beyond may rise); `kits/check.py` with its new measure `within` (triangles that look into their own model) on
Kini-Nui's kit (297).
New in the ninth, the first two seen failing first: a floor of any outline is ground inside it and none outside;
a cave under a hill (its floor is ground to a body inside, the rock round it a wall, the hill over it ground to a
body up there, a lake above does not wet it, one walks in from the open ground and out again); lamp light is full
beside a lamp, none at its reach, never more than all of it. `walkcheck.mjs` with Onu-Koro (evidence 312: a
cavern's walks begin on its own floor and its ways in are walked point by point); `kits/check.py` on its kit
(313). `caveshots.cjs --walk` walks in from the canyon on the game's controls and records, every half second,
the floor stood on, the darkness, whether the surface is drawn and whether the camera is in rock (310).
New in the tenth: a camera is kept in the cave its subject stands in (seen failing first); the map's cave shapes;
the overlay's arithmetic (a steady rate, one reading a window, a long frame shown for 3 s and forgotten, frames
that are no frames left out).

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
| Ga-Koro, the great pad | - | **301 349** | 150 | 124 416 | 62 370 | 77 161, and villages 30 737 (Ga-Koro 21 240; Ta-Koro's third level 9 497, 640 m from its edge and behind the hills) |
| Ga-Koro, on the shore walkway toward the village | - | **133 810** | 70 | 78 336 | 1 990 | 17 178, and villages 29 761 |
| Po-Koro, the middle | 237 849 (village not built) | **279 899** | 161 | 115 200 | 67 424 | 48 680, and villages 41 930 (Po-Koro 31 170; Ga-Koro's third level 1 263; Ta-Koro's 9 497) |
| Po-Koro, the Koli field | - | **284 260** | 161 | 117 504 | 67 424 | 50 739, and villages 41 928 |
| Po-Koro, in the gap looking in | - | **126 797** | 67 | 80 640 | 2 | 8 568, and the village 31 170 |
| Ko-Koro, the plaza's middle | 235 719 (village not built) | **250 426** | 106 | 92 160 | 30 220 | 105 685 (the conifers on the slopes round it), and the village 15 816 in 3 calls |
| Ko-Koro, in the gate looking in | - | **163 668** | 79 | 82 944 | 2 | 49 746, and villages 24 431 (Ko-Koro 15 816; Po-Koro's third level 8 615, 1.3 km off) |
| Ko-Koro, at the stair's foot toward the Sanctum | - | **104 603** | 54 | 57 600 | 2 | 24 640, and the village 15 816 |
| Le-Koro, the plaza's middle | - | **292 397** | 87 | 76 032 | 13 898 | 173 290 (the jungle round it), and the village 22 632 in 2 calls |
| Le-Koro, on the plaza looking across it | - | **306 015** | 89 | 80 640 | 13 898 | 182 300, and the village 22 632 |
| Kini-Nui, on the bridge (the place of the row above, the valley floor now clear) | 329 424 (temple not built) | **297 154** | 112 | 103 680 | 30 024 | 146 559, and structures 10 346 in 3 calls (the temple 530; the rest far villages) |
| Kini-Nui, on the platform looking south | - | **302 521** | 117 | 105 984 | 30 024 | 149 606, and structures 10 362 |
| Kini-Nui, from the south bank toward the temple | - | **215 150** | 118 | 115 200 | 10 886 | 66 479, and structures 16 040 in 9 calls |
| Tiro Canyon, before Onu-Koro's doorway (two more fighters in the picture) | - | **133 908** | 114 | - | - | structures 37 675 built (the porch and tunnel 4 600; the rest far villages) |
| Onu-Koro, in the tunnel's first stretch (0.6 dark; the surface still drawn) | - | **150 149** | 70 | - | - | the cave's two sites 53 088; no surface village |
| Onu-Koro, coming into the cavern (dark; the surface not drawn) | - | **65 971** | 19 | 0 | 0 | the cave's two sites 53 088 |
| Onu-Koro, the plaza (two more fighters in the picture) | - | **91 400** | 57 | 0 | 0 | 53 088 |
| Onu-Koro, on the Great Mine's ring | - | **60 725** | 15 | 0 | 0 | 53 088 |

Where the triangles go now: the terrain 70 000 to 120 000 (35 to 52 tiles of 2304), fresh water and lava up to
67 000 (they are meshed at the height grid's 3 m everywhere), the fighter about 5 600, and what stands on the
island 19 000 to 300 000. The two that have not been reduced are the terrain and the water: both are phase 10
work (coarser fluid meshes away from the viewer, tile split distances, indexed tile geometry).

- One refill of the near ring (a quarter turn of the camera): 0.1 to 0.3 ms.
- Game step: 1.1 to 2.5 ms median; the longest step in 90 after a jump across the island 5 to 19 ms (blocks being built, one a frame).
- Buffers held for what stands on the island: 4 to 6 MB (was 19 to 24 MB); terrain tiles 14 MB at one place.
- A village costs its whole level of detail while it is near, in four or five draw calls:

  | Village | Pieces | Near (to 220 m from its edge) | Second level (to 560 m) | Third level (to 2.5 km) |
  |---|---|---|---|---|
  | Ta-Koro | 119 | 27 398 | 18 562 | 9 497 |
  | Ga-Koro | 362 | 21 240 | 9 234 | 1 263 |
  | Po-Koro | 250 | 31 170 | 16 444 | 8 615 |
  | Ko-Koro | 112 | 15 816 | 7 622 | 3 947 |
  | Le-Koro | 225 | 22 632 | 9 832 | 1 736 |
  | Kini-Nui | 9 | 530 | 364 | 186 |
  | Onu-Koro (its gate and its cavern) | 31 + 282 | 53 088 | (only its porch: 86) | (66) |

- **Villages were drawn from everywhere.** With the first lines (400 m, 1100 m, 6 km) every village was drawn at
  its third level at least from any point of the island, and at its second from 1.1 km: 49 901 triangles of
  villages in a frame at Po-Koro's middle, 18 731 of them two villages out of sight. With the lines set by what
  still shows (220 m, 560 m, 2.5 km) it is 41 930 there and 30 737 on Ga-Koro's great pad (was 39 802). Pictures
  from 600 m, 1.3 km and 1.6 km were taken again at the levels the game now uses (evidence 226, 240, 227):
  no difference shows at 720 lines.
- **What is still drawn in vain.** A village behind a hill or 2 km off in haze still costs its third level
  (Ta-Koro's 9 497 from Ga-Koro's pad): the third level of Ta-Koro and Po-Koro is too rich for what it shows, and
  nothing is culled behind terrain. The villages stand 1.3 to 1.7 km apart, so from any one of them the three
  others lie inside the 2.5 km line: from Ko-Koro that is 19 375 triangles of far villages built, drawn whenever
  the camera faces them, and from Le-Koro 23 322. At Kini-Nui, the island's middle, all five lie inside their
  lines and two of them (Ko-Koro, Le-Koro) inside the second: 36 829 triangles of villages built round a temple
  of 530. The remedy is a leaner third level in the two heavy kits (a
  wall section as a box, a pinnacle as three spikes), not a shorter line. In Ta-Koro's court a third of the frame is forest that the wall
  hides.
- **The largest items are not the villages.** At Ga-Koro and Po-Koro the terrain is 115 000 to 124 000 triangles
  and fresh water and lava 62 000 to 67 000: every lake and river block the camera faces is drawn at the 3 m
  grid whatever its distance (the sea is one plane). Both are phase 10 work; for the water the plan is a coarse
  mesh per block beyond about 400 m (level water merged into large rectangles, rivers left fine), the shader
  fading what depends on depth toward a deep look with distance so that the change of mesh does not show.

No frame rate on a phone has been measured. The budget (30 FPS on Android) is unverified.

### 4.5 Fighters and combat on the island (phase 9)

`tools/matanui/combatcheck.cjs` (evidence 314): each fighter at four places (open sand; Kini-Nui's platform;
Onu-Koro's plaza; 60 m into its tunnel) against three Bohrok that stand still. `tools/matanui/smokecheck.cjs`
(evidence 315, 316): the rest of the game.

| What | Result |
|---|---|
| Moves, all places | Toaku: punch (12 health off an enemy), three punches, kick (96, knocked 10 m), grab and throw (83, 15 m), jump (2.0 m), dodge, ENERGY OVERFLOW, MACHINEGUN IMPACT (180). Super Tahu: his moves; INFERNO SLAM is his ultimate. Dreadnought: punch (60), kick (135, 11 m), crushing grab (60), dodge, WARLORD RAGE. The same under the ground as on it. No fighter ended at a place that is no number or off the ground |
| Toaku's SUPER GALAXY MACHINEGUN IMPACT | Runs its 21.5 s at all four places; afterwards the game goes on. Camera: in nothing, in 322 samples a run |
| Super Tahu's INFERNO SLAM | Runs at all four places: the slam, the planet's destruction in a scene of its own, his victory screen. **It ends the session, on the island as in the horde.** The island is entered afresh afterwards and is whole. Camera: in nothing |
| Dreadnought | No cinematic ultimate (his special is the rage). Camera: in nothing |
| The island afterwards | Mode, what is drawn (ground, water, sky), the floors of the ground rules, the scene's objects, light, fog and darkness: as before, at every place (Super Tahu's ending apart) |
| A run across the island | 40 s forward with a jump every 2.5 s: never under the ground in 480 samples; the game's own step 0.2 ms at the median, 4.7 ms at worst (software rendering apart); 141 terrain tiles at most |
| A jump to every site | The fighter stands on the ground at all eight; arriving takes 17 to 146 ms of script (a server's, not a phone's) |
| The map | On the surface: the surface layer, the mark on the screen and where he stands, following him. Under the ground: the underground layer by itself, the cavern drawn, the mark in it |
| Horde, VS | A horde game reaches its second wave and scores; a CPU VS CPU duel fights (both hurt, eleven and twelve states seen) |
| The performance overlay | Off until asked; on, it reads (under software rendering: 10 FPS, 61 000 triangles, 15 draw calls in Onu-Koro's plaza); off again, it is gone; its choice is remembered |

### 4.4 Defects found and fixed in this issue

- **Travelling to Ta-Koro's rock never returned** (after the rescale). The far ring chose the blocks to build
  inside a square around the viewer and dropped them outside a circle; where the square's corners lay on the
  island they were built, dropped and wanted again without end. One measure now decides both
  (`propsData.js` `nextBlock`, `blockStale`), with a regression test that was seen failing against the old rule.
- **Distant trees were bright green domes** and near ones were lit as if under their own shade: crowns are
  now several masses at every level, take the open sky's shade, and the merged rings use the scene's own light.
- **Kini-Nui's stream fell into its ravine inside the temple's ground**: the fall is moved beyond its edge.
- **A stream on a hillside was white from bank to bank**: white water now needs a slope of about one in ten.

Found and fixed in the fifth issue:

- **Po-Koro's ring let small bodies through.** The first laying left up to 1.75 m between the solid feet of two
  neighbouring rocks: a villager, a Bohrok or Super Tahu could have walked out between them. The pictures did not
  show it and the browser walk (Toaku, straight at the ring in one direction) did not find it. A measure added to
  the layout step did (the widest room between two neighbours); a low rock now closes every such space, and
  `walkcheck.mjs` confirms it for five body sizes in 72 directions.
- **Plants grew in gateways and on walkway ends.** The scatter step did not know what the layout had built. It
  now runs after it and keeps out of every solid thing, deck end and `keep` circle.
- **Every village was drawn from everywhere** (4.3): the level lines are now what still shows.
- **A fall of lava or water was a striped sheet**: fixed in the commit after Ta-Koro's (evidence 230, 231).

Found and fixed in the sixth issue:

- **Ko-Koro's vault was inside out.** Every face of the vaulted passage was wound the wrong way round: in the
  game it would have been a hole one sees through. The kit check's count of inward shells showed it before any
  picture was taken (3, where 0 was expected); the faces were turned and each one's direction verified.
- **The enclosure read as a forest of fins.** The first sheets were narrow with low ends, and blotched by the
  ice ground's frost patches. They are now wide sails with high ends, so that the first row is a wall with
  crests, and take the snow's quiet grain; the 2001 screen was the measure.
- **A village at 139 m had a white plan picture**: the plans are now drawn against each site's own ground.
- **A sheet changed outline between levels** (1.2 m): its point and its two ends are now corners of all three.

Found and fixed in the seventh issue:

- **Nobody could climb a ramp that turns.** The ground rules round the end of every straight stretch of a path;
  on a path that climbs as it turns, the next stretch's round end, held at that stretch's own height, stood over
  the current one as a wall, and where it did not it lifted a body off the ramp. No body got past the foot of
  Le-Koro's ramp (`walkcheck.mjs`: "STOPS at point 1 of 20, 5.18 of 28.69 m", before any picture). In the round
  of a joint a stretch now follows its neighbour's height; a test walks a winding ramp to its head.
- **A deck's edge over a ramp's climbing end was a wall.** The landing first lay over the last metres of the ramp
  (bodies stopped 1.5 m under the top). The ramp now runs on level at its head and the landing lies wholly
  beyond its climbing part.
- **A hut on a deck was a column to the ground** for bodies and for the camera: `foot` (3.7).
- **Le-Koro's crowns hung on the plaza like a roof**, dark from below; and the village stood in a bald clearing
  123 m in radius. The forks are higher, a crown's underside is lit leaf, and the jungle now grows up to 68 m
  from the village's middle (`layout.py` `clear`).

Found and fixed in the eighth issue:

- **The temple looked away from its mountains.** It was first laid out on the stream's south bank, its front
  to the north: seen from its front it had sky and jungle behind it. A far picture taken from the south showed
  what the thumbnail shows, the temple before Mount Ihu ("mountains behind, grass in front"). It now stands on
  the north bank and looks south; the layout rule tries that bank first and beds the platform at the ground of
  its stair's foot, since the ground rises behind it.
- **Nobody could reach the temple.** The stream's cut has banks too steep to climb (`walkcheck.mjs`: "in: STOPS
  38 m short", before any picture). The texts give a bridge; a plain one is built on the temple's line.
- **The stair's cheek walls were inside out.** The kit check's count of inward shells did not see it (the cheeks
  hang together with the steps). A new measure does: `within`, the triangles whose outward line crosses their
  own model an odd number of times.
- **The jungle stood round the temple** (the scatter kept 67 m clear, about the platform's own reach): the
  valley floor is clear to 110 m.
- **From far off the stair was a block**: its third level was one step as high as the whole flight. It is one
  slope now.
- **Whether the floor's rim held a body by its middle or by its girth hung on a rounding**: the solid bands
  under the platform's sloping sides ended a hair above or below the floor, and a body on the floor was pushed
  back by them or not. They end a hand under the rim; the rail holds a body there as on every deck. (The walk
  of evidence 294 was made before this last change and shows the same hold, 13.9 m; the walk check of 296 was
  run after it.)
- **The far picture was taken from inside a mountain** (1200 m to the north is Ihu's flank). A scan of the
  terrain for lines of sight chose the place: the lowland 800 m to the south-south-west.

Found and fixed in the ninth issue:

- **The camera would have left through the roof.** Its arm shortens where the terrain rises over its line, and
  under the ground the terrain is always over it; its floor was the top surface, 40 m up. In a cave the arm now
  stays over the cave's floor and under its roof, and the camera's floor and ceiling are the cave's.
- **A lake over a cave would have drowned whoever walked under it**: the fluid at a place was the surface's. A
  cave is dry.
- **The cavern was black.** Rock lit by nothing, under black fog, showed only its lamps: columns, wall and
  stalactites could not be told from the dark. The far air under the ground is now the lamps' haze, a very dark
  brown against which rock stands darker; the lower rock and the stalactites' points are lighter.
- **The floor inside the porch lay below the ground outside it** (a body sank 0.3 m at the door): the cave's
  floor is set from the ground before the door, not from the lowest point on the tunnel's line.
- **The mine's gear closed its ring** to the largest fighter (`walkcheck.mjs`: "STOPS at point 5 of 8"): what
  stands on the ring stands against the wall, a lane of 3.4 m by the kerb.
- **Far villages were drawn from the tunnel**, 33 000 triangles nobody could see: not drawn from a cave's dark
  stretches.
- **Over the mine's pit the camera's arm collapsed** (no floor under it: taken for rock): the pit is air to the
  camera, and the ring is railed.

Found and fixed in the tenth issue:

- **Under the ground a cinematic's camera went through the roof and into the rock.** Toaku's ultimate at
  Onu-Koro's plaza had the camera over the cave's roof in 9 of 322 samples; in the tunnel, in rock in 80 and over
  the roof in 76; Super Tahu's, over the roof in 52 to 58 of 1050. A shot's camera goes where the shot says, and
  the arenas' limits (a floor, a reach along the gameplay camera's line) know no roof. A cinematic's camera is
  now brought back, last of all, into the cave its subject stands in: along its line to the last place over a
  cave's floor, under that roof, over that floor; where a shot looks at a point in the rock, it is kept by the
  viewer instead. All four underground runs are clean.
- **The map never marked the player under the ground**: it read a flag that did not exist. It now asks the
  ground rules whether he stands in a cave, opens on the underground layer there, and that layer draws the caves.
- **The check that judges the island afterwards judged nothing** for a while: an edit had cut the line's test
  off. Found because a run that should have been flagged was not; every finished run was then read by hand.

Found and fixed in the eleventh issue (0.24.0; the first three by the testers of 0.23.0 on phones, every before and
after in `MATA_NUI_POST_ALPHA_FIXES.md`):

- **Objects popped in.** The near ring chose each instance's level only when it was refilled, every 6 m, so a batch
  of trees and rocks switched together about every 0.9 s at a run; plants vanished at 60 m; only the finest level
  cast a shadow, and only what lay in the camera's wedge; nothing was built ahead of a runner. Now a crossfade by
  each thing's own distance every frame, plants carried into the mid ring, shadows from the level drawn round the
  viewer, rings built toward where he goes. `tests/integration/world/popin.spec.cjs`: 13 of 13 checks failed on
  0.23.0 (up to 15 486 pixels changing at once), 13 pass with none.
- **Ordinary water stood still** while the lava moved: ripples drifting at 0.2 and 0.09 m/s, a river's pattern
  sheared by its own flow until it was stripes, falls only on faces steeper than 60 degrees (Naho Falls is 40), a
  flat sea, Onu-Koro's stream a band of lamp light. Of the water's pixels, those that change in 0.4 s: the sea 0.7 to
  18.5 %, Ga-Koro's lake 10.8 to 39.8 %, the stream 0.9 to 9.4 %; after half an hour the river looks as at the first
  second.
- **Invisible walls** at Ga-Koro's pads and walkways, on the bridge into Ta-Koro and on Le-Koro's platforms and
  bridges: every solid was the circle or box typed into the layout (up to 2.83 m too wide), and Ga-Koro's walkways
  were strips narrower than their leaves. Solids fitted to what is drawn, walkways traced from their leaves; the
  audit of every site went from 1 188 places to 9; every fighter walks every named walkway and bridge to its end.
- **Fitting made kerbs into walls**: Kini-Nui's plinth kerb (0.30 m) and a Le-Koro root tip (0.315 m) reached a
  body's band by a hair. What reaches into it by less than 0.05 m is not a wall.
- **The collision view lost the bridge into Ta-Koro's edges** (75 m lines) whenever one end was behind the camera,
  and drew the lava's edge at the lava instead of at the deck a body is stopped on: long lines are drawn in pieces
  of at most 2 m, and lava's edge under a floor at the floor's top. Found in the view's own pictures.
- **The audit printed a fitted outline's size as "NaN x NaN"**: it prints the outline's extent.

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
- Ga-Koro's plan is ours: twelve pads (the sources give no number), one great pad to fight on, walkways 6 m
  wide, the gate on the beach south of the village as a plain stone frame; its greens are less saturated than the 2001
  game's screen, whose near-pure green read as paint beside this island's plants (bible D-36).
- Po-Koro's plan is ours: a closed ring of pinnacles and low rocks with one gap toward the road, domes in yards,
  the Koli field behind the middle. The gate carved as a head is left out rather than approximated (bible D-37).
- Ko-Koro's plan is ours: an enclosure of ice sheets open to the sky, as the 2001 screen shows it, not roofed by
  the block of ice the texts give (owner to decide: bible 9.4 no. 5); two ways in, the gate toward the gully and
  a vaulted passage on the north for the texts' tunnel from the Sanctum to the Drifts; the Sanctum turned off
  the gate's line so the back way passes beside it (bible D-39).
- Le-Koro's plan is ours: one plaza and five lesser decks at one height, 24 m up, among twelve trees; huts both
  standing on the decks and hanging under them, since the evidence is read both ways. **The ramp round the great
  tree is this project's invention**: the sources give a lift whose look is unknown (bible D-40).
- Kini-Nui's plan is ours: the thumbnail's platform, stair and four leaning pillars, with the floor crowned half
  a metre for the text's "flattened dome"; on the stream's north bank looking south, so that the mountains stand
  behind it; a plain bridge, which the texts give and nothing shows (bible D-41).
- Onu-Koro's plan is ours: where the cavern lies (the nearest place to the map's point under which the rock is
  thick enough), its outline, door, plaza, ways and stream; the level tunnel from the canyon's head; the mine's
  gantry and gear; the two barricaded mouths. Lightvine is in at the owner's request (bible D-42, D-43).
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
(units, axes, levels of detail, the material names, budgets, how it is placed) and one entry per asset with what
the sources give, what reference is missing, the place kept for it in the world, its size and its budget.

- Ta-Wahi (TA-01 to TA-08): the Ta-Suva, the tunnel doorway, the winch, Ta-Kini, the Great Telescope, the Amaja
  Circle, the Toa canister.
- Ga-Wahi (GA-01 to GA-05): the mask carved at Naho Falls in its 2001 form, the gate's mechanism, Ga-Suva, boats
  and the pump, Ga-Kini.
- Po-Wahi (PO-01 to PO-07): the gate carved as a great Matoran head, the Path of Prophecies' heads and arching
  stone, the Quarry's six Kanohi on heads, Po-Suva, the Koli field's goals, the bazaar, the souvenir stand and
  the ferry.
- Ko-Wahi (KO-01 to KO-06): Ko-Koro's gate, the block of ice over the village (a decision first), the Wall of
  Prophecy (an interior: not to be made), Ko-Suva, rooms cut into the ice, Ko-Kini, the cable car.
- Le-Wahi (LE-01 to LE-04): Le-Koro's lift (with the moving deck it needs in the ground rules), Le-Suva, the
  horns and the flute, Le-Kini, the Nui-Rama hive.
- The centre (KN-01 to KN-05): the Suva-Kaita, the Amaja-Nui and the giant head (a decision on their year
  first), the temple's true form if the owner decides for the text's dome, Mangaia (underground: not a surface
  asset).

- Onu-Wahi (ON-01 to ON-07): Onu-Suva, the Great Hall and the Takara pit, the lift as a thing that moves, the
  Great Sundial, the other mouths and the long tunnels (layout work and a decision), the Cavern of Light.

Nothing in the game stands in for any of them: their places are empty. What the kits build (walls, gates,
huts, bridge platforms, floating leaves and walkways, sand domes, a ring of rock, terraces, sheets of ice, a
vaulted passage, trees that carry a village, woven decks, beehive huts, a temple's platform, stair and leaning
pillars) is architecture or landform whose manner a source shows; each kit says what is ours. One thing built
has no source at all and says so: Le-Koro's ramp. One is given by the texts and shown nowhere, and is built
plain: Kini-Nui's bridge. The Great Mine's gear (gantry, winches, carts, ladders, racks) is likewise this
project's: the texts give mining and one lift, the thumbnail a platform and terraces.

## 8. What the vegetation is and is not

The trees and rocks are stylised low-polygon models written by scripts, in the manner of the 2001 game's flat
shapes; they are the game's vegetation, not stand-ins, but they are not what an artist would model: leaves are
single large blades, bark has no texture of its own (it borrows a ground texture's grain), and there is no
undergrowth yet. If the owner wants a richer forest than this can give, the kit contract
(`tools/matanui/kits/README.md`) is also the specification an artist's GLB would have to meet to drop in.

## 9. Limitations today

- **No frame rate has been measured on a phone.** `MATA_NUI_REMAINING_WORK.md` is the list of everything unfinished.
- The six villages and the great temple are built; every landmark structure that needs a hand-made asset is
  not. No villager or enemy anywhere; no undergrowth, grass or reeds.
- Super Tahu's ultimate ends the session on the island as it does in the horde. Under the ground a cinematic's
  camera is kept inside the cave, which squeezes shots framed for an arena.
- Ga-Koro: its plan is this project's; the pads do not move on the water and nothing rocks under a fighter; the
  gate is a plain frame without its mechanism; the leaf huts are shells one looks into, with nothing inside; the
  pads' green is one flat tone with veins, no wet edge where the sea laps it; the stems are not seen through the
  water from above.
- Po-Koro: its plan is this project's; the way in is a gap, not the carved head the sources give; the pinnacles'
  rock texture is the ground's sandstone turned on each face, so strata do not run level round a spire; the
  screen's navy shadows are not reproduced (the island has one light); the Koli field has no goals and the
  village no stalls.
- Ta-Koro: its plan is this project's; no door opens (no interiors, by the brief); the Ta-Suva, the tunnel
  doorway and the winch are missing (no reference); a hut far from the viewer is not shadowed by the wall beside
  it (the built things take the island's large shadows and the near shadow map, not each other's baked ones);
  the whole village is one level of detail at a time, 27 398 triangles while it is near.
- Ko-Koro: its plan is this project's; the way in is a gap, not a gate, and looks down a gully, not across the
  crevasse the texts give; it is open to the sky; the Sanctum's door does not open; the sheets are three models
  at many sizes, so the eye finds the repeats from above; the conifers are tiers of flat white boughs; no light
  comes through the ice (it is drawn as painted snow-ice, not as glass: the brief asks for "restrained
  reflections", and it has none).
- Le-Koro: its plan is this project's and its way up is a ramp the sources do not have; the decks are all at one
  height; nothing sways; the trees are the kit's own (fluted trunks, crowns in six masses), not the forest's, and
  from above their crowns are a shade lighter than the jungle's; the ground under the village is bare marsh (no
  roots, no undergrowth); a deck's underside is one dark colour; from the ground the camera sometimes has a
  trunk between itself and the fighter. On the plaza a frame holds about 290 000 triangles, most of them the
  jungle round it.
- Kini-Nui: its plan is this project's; the platform is the thumbnail's reading, not the text's dome (half a
  metre of crown is all that answers the text); its middle is empty (no Suva-Kaita), and so is the south bank;
  the bridge is plain; the pillars are two bare slabs each; the stone's bands run level through every block (one
  rock texture laid through the masonry), so it reads as banded rock cut in blocks; the slope behind the temple
  is dark bare rock with boulders, not the thumbnail's pale mountains, which begin higher up; from 800 m to the
  south only the pillars' tops show over the jungle.
- Onu-Koro: its plan is this project's; one way in of five; the lift does not move; the stream has no depth and
  no bed; a dwelling's doorway is a lit disc, not a room (no interiors, by the brief); the huts are three models
  and the eye finds the repeats; the rock is unlit by design, so a fighter throws no shadow under the ground
  and no lamp lights the rock beyond its drawn pool; the lamp light on a fighter is the scene's ambient light
  warmed and raised near lamps, not light from a direction; the stalls, the stable and the mine's gear are plain
  inventions; nothing moves (no carts, no crabs, no villagers); the cavern's roof is a dark vault with little
  form; the map's underground layer shows it as plain shapes.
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
- Triangle counts are still high for a modest phone in the forest and at Ga-Koro and Po-Koro (280 000 to
  300 000 a frame: section 4.3 says where they go), and nothing is measured on one.
- The two checks that need no browser test what is solid and what the files hold, not what is seen: a piece
  floating a hand above the ground or a colour that is wrong passes both.

## 10. Change log of this report

- 2026-12-03: first issue.
- 2026-12-03: second issue. World scale (new section 2); rocks and vegetation (3.3); measurements redone at
  the new scale; defects of 4.4; limitations revised.
- 2026-12-03: third issue. The world map (3.6).
- 2026-12-03: fourth issue. Villages begin: the structures system and Ta-Koro (3.7); the paving ground material;
  `MATA_NUI_EXTERNAL_ASSETS.md` (section 7 now points to it); measurements at Ta-Koro (4.3).
- 2026-12-03: fifth issue. Ga-Koro (3.8) and Po-Koro (3.9); materials `fibre` and `earth`, pieces at their own
  size, the scatter's keep-outs (3.7); `walkcheck.mjs` and `kits/check.py`; the level lines set by what still
  shows, measurements at the three villages and what they show about water and terrain (4.3); defects of 4.4;
  `MATA_NUI_EXTERNAL_ASSETS.md` gains Ga-Wahi and Po-Wahi.
- 2026-12-03: sixth issue. Ko-Koro (3.10); turned box decks for terraces and stairs, a site's second way out
  (3.7); the walk check walks every way in and climbs stairs; measurements at Ko-Koro and the far villages'
  cost (4.3); defects of 4.4; `MATA_NUI_EXTERNAL_ASSETS.md` gains Ko-Wahi.
- 2026-12-03: seventh issue. Le-Koro (3.11); the rules for a village above the ground (3.7): decks one walks
  under, things solid from their own foot, paths that climb as they turn; the walk check's climbs and falls;
  measurements at Le-Koro (4.3); defects of 4.4; `MATA_NUI_EXTERNAL_ASSETS.md` gains Le-Wahi.
- 2026-12-03: eighth issue. Kini-Nui (3.12); a terrace's crowned floor in the ground rules (3.7); the kit
  check's `within` measure and the walk check's stair measure (4.2); measurements at Kini-Nui and the far
  villages' cost at the island's middle (4.3); defects of 4.4; `MATA_NUI_EXTERNAL_ASSETS.md` gains the centre.
- 2026-12-04: ninth issue. Onu-Koro, the Great Mine and the way in (3.13); caves in the ground rules and the
  drawing (3.7); `caveshots.cjs`; tests and the walk on the game's controls (4.2); frames under the ground
  (4.3); defects of 4.4; `MATA_NUI_EXTERNAL_ASSETS.md` gains Onu-Wahi (ON-01 to ON-07); bible D-42, D-43.
- 2026-12-04: tenth issue. The first playable Android build (0.23.0); phase 9's checks (4.5); the developer
  performance overlay; the map's underground layer; cinematic cameras kept in caves (4.4);
  `MATA_NUI_REMAINING_WORK.md`.
- 2026-12-04: eleventh issue. 0.24.0, the post-alpha fixes: pop-in, water, invisible walls, the island's collision
  audit and the developer collision view (3.2, 3.3, 3.7; defects of 4.4); `MATA_NUI_POST_ALPHA_FIXES.md`;
  `MATA_NUI_REMAINING_WORK.md` revised.
