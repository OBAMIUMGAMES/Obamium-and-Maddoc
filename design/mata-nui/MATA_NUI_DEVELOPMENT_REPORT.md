# MATA NUI DEVELOPMENT REPORT

Running record of the open-world mode "MATA NUI" of BIONICLE ITALIA: BRAWLERS. Updated at every checkpoint.
Companion to `MATA_NUI_WORLD_BIBLE.md` (what the island is, by which evidence); this file says what is built,
how it was checked, what is still a placeholder and what comes next.

Last update: 2026-12-03 (phase 3 closed, phase 5 started).

## 0. Resume here

**Last completed step:** the island's geography is final enough to build on (terrain generator rewritten, every
landmark reached on foot in the pipeline's own walk test), the sixteen ground textures are in, the game draws
the island with them and with the baked far-view colour, and the world bible is complete.

**In progress:** tuning the look of the bare ground in the game (lighting per region, water edges, material
assignment), from captures of the running game.

**Next, in order:**

1. Finish the ground look pass and capture evidence into `production/qa/evidence/`.
2. Phase 8 can start any time (data is stable): the map screen behind the HUD's map button
   (`#btn-map` exists, no handler yet).
3. Phase 7 first half: vegetation and rock scatter (pipeline step + instanced rendering), Ta-Wahi first as the
   benchmark region.
4. Phase 6: village and landmark kits (Ta-Koro and its bridge first: it is the only landmark the terrain alone
   cannot reach).
5. Underground Onu-Wahi (not started; the ground model already supports levels under the surface).
6. Phases 9 and 10: every fighter and ultimate on the terrain, profiling, APK.

**How to rebuild the island** (each step reads the one before; 2 to 3 minutes in all):

```
cd tools/matanui
python3 01_terrain.py      # heights, water, lava, routes  -> out/terrain.npz, out/placed.json
python3 02_surface.py      # materials, far-view colour, baked shadow -> out/surface.npz
python3 04_check.py        # can it be walked? (observations; --strict to fail on an unreached landmark)
python3 03_export.py       # -> assets/world/matanui/ (what the game ships)
python3 05_textures.py     # only when a material changes -> assets/world/matanui/ground.webp
cd ../.. && npm run build:web && npm test
node tools/matanui/shots.cjs <out-dir> <shots.json> --size=960x540   # captures of the running game
```

`00_coast.py` (the coast mask from the reference maps) is not re-run: its output `data/coast-mask.png` is the
fixed outline. `layout.py` is the one place positions are authored.

**Constraints a new session must know:**

- The reference hosts (biosector01.com, fandom, maskofdestiny, biomediaproject and the rest) are blocked by
  this environment's network policy. The owner declined the proposed environment change on 2026-12-02: do not
  propose it again; work from `design/mata-nui/reference/` and `research/`.
- Web search budget for the session was used up during research.
- No device is attached: every performance figure below is from headless Chromium with SwiftShader (software
  rendering). Nothing here is a phone measurement.
- Research and reference material stay under `design/mata-nui/` and are never packaged: the APK takes only
  `dist/` (`tools/build-apk.sh`), and the game's island data comes from `assets/world/matanui/`.

## 1. Status by phase

| Phase | What | State |
|---|---|---|
| 1 | Research, reference set, world bible | Done. Bible complete (sections 1 to 10, decision log D-01 to D-26). |
| 2 | Game analysis, scale | Done (bible section 3). 1.6 m per unit of the 1000-unit comparative map; island 1301 x 2330 m. |
| 3 | Geography: coast, heights, water, lava, routes | Done for the surface. Underground not started. |
| 4 | Mode, traversal, collision, streaming, camera | Working in the game. Open: menu check on small phones, long-walk memory check, regression captures. |
| 5 | Six biomes and transitions | Ground materials, per-region air and light: in. Look pass in progress. |
| 6 | Villages and landmarks | Not started. Sites are flattened or shaped in the terrain; no structure exists yet. |
| 7 | Vegetation, props | Not started. The ground is bare. |
| 8 | World map | Not started (button only). |
| 9 | Fighters and combat on the island | Fighters walk, fight and recover on it; no enemies are placed; ultimates untested there. |
| 10 | Optimisation, profiling, APK | Not started. Last APK (0.22.0) predates the island. |

## 2. What is implemented

### 2.1 The mode

- Title menu: INIZIO (horde), MATA NUI, VS MODE. Horde and VS are untouched.
- MATA NUI: fighter select, the fighter's selection cinematic, a loading screen, then the island at the place
  kept from the last visit (localStorage) or on Ta-Wahi Beach.
- No waves and no game over on the island: a defeated fighter stands up at the last safe ground; deep water
  carries him back ashore; lava costs 15% health and carries him back.
- HUD: the region and the named place, arrival banners, a map button without a handler yet.
- Code: `src/js/main.js` (the MATA NUI block), `src/js/world/journey.js`.

### 2.2 The island's data and how it is drawn

- One height field, 833 x 1281 samples at 2 m, heights to 1 cm; per sample a ground material, a fluid kind and
  level; region weights and a coarse shadow map at 16 m. Shipped as one extra script, `dist/world/matanui.js`
  (5.15 MB with the texture sheet), added to the page on first entry: the horde and VS modes do not pay for it.
- Terrain: a quadtree of 32 x 32-cell tiles in 4 levels of detail (2, 4, 8, 16 m cells), built within a time
  budget per frame, skirts between levels (`terrainTiles.js`).
- Ground material (`terrainMaterial.js`): sixteen tileable textures in one array texture, blended across each
  triangle by height; steep faces textured from the side; near the viewer the textures are bent to the baked
  far-view colour, far away the far-view colour alone is drawn; baked sun shadow of the whole island; bounce
  light in baked shadow.
- Air and light (`atmosphere.js`): per-region sky, haze, sun and ambient light, blended by where the viewer
  stands; one fixed sun (west-south-west, 42 degrees up); linear fog as in the arenas.
- Water and lava (`water.js`): the sea, rivers and lakes with depth colour, shore foam and flow; lava with a
  moving crust.
- Ground rules (`ground.js`): steps, slopes (slows above 0.7, stops at 1.0, slides above 1.2), wading to 1 m,
  lava bars; levels above one another are supported (decks, for bridges and tree villages) but none is placed.

### 2.3 Locations

"Terrain" means the landform exists in the height field. No location has a structure, a plant or a prop yet,
so none of them looks finished. Evidence levels are those of `layout.py` (`map`, `early`, `text`, `design`);
the bible explains what each is worth.

| Place | Terrain today | Evidence for the position | Still missing |
|---|---|---|---|
| Ta-Wahi Beach | Gentle black-sand beach, 95 m zone | map | Canister, props |
| Great Telescope | A 13 m bluff over the beach | text (spot: design) | The telescope, the Amaja circle |
| Charred Forest | Sloping ground west of the Lake of Fire | text (spot: design) | Every tree |
| Ta-Koro | A rock 48 m in radius in the Lake of Fire | map | The fortress, the bridge (north-north-east side) |
| Lake of Fire | Lava basin 86 m in radius, rock rim 6.5 m | text | Rim detail |
| Mangai | Cone to 228 m with crater and lava pool | map | Smoke, crater detail |
| Tren Krom Break | Lava river from the crater to the lake, one crust arch | map / early | Arch mesh |
| Mangai Lava Falls | The stream drops 13 m into a pit | map (2003 only) | Fall mesh, glow |
| Lake Pala | Lake at 15 m | map | Shore plants |
| Ta-Kini | Position only | map | The temple |
| Ga-Koro | Position only, 45 m offshore in Naho Bay | map | The village, its causeway |
| Naho Bay, Ga-Wahi Beach | Bay, beach south-east of the village | map / design | Plants |
| Naho Falls | 24 m cliff, the Hura-Mafa drops over it | text | Waterfall mesh, the Kaukau sculpture |
| Hura-Mafa River | Winding valley from Ihu's east flank | map | Bank plants |
| Gali's landing | Islet in the bay's mouth | map | Canister |
| Ga-Kini | Anchor in the water beside the map's marker | map ("underwater") | The temple |
| Po-Koro | Level ground at 32 m on the desert's edge | map (between two unlabelled markers) | The village |
| Path of Prophecies | A graded way east of Po-Koro | text (spot: design) | The statues |
| Motara crossing | Four ways meet | text (spot: design) | Signpost |
| Po-Wahi Quarry | A walled yard, one mouth | text (spot: design) | Benched faces, the six giant Kanohi |
| Leva Bay, Po-Wahi dock | Bay and beach at its inner corner | text (spot: design) | The stone dock |
| Tiro Canyon | Canyon with three cliff bands, a stream to Naho Bay | map | Rock detail |
| Onu-Koro | Surface position only | map | Everything: it is underground |
| Onu-Wahi coast | Cove (Onua's landing) | map (moved to the shore) | Canister |
| Papa Nihu Reef | Islets off the north-west coast | map | Reef detail |
| Ko-Koro | A hollow at 80 m between Ihu's west ridges | map | The village, the ice above it |
| Ko-Wahi Beach | Cove below the ice cliffs | map | Canister |
| Mount Ihu | Massif to 323 m, seven ridges | map | Glacier detail |
| The Drifts, North March | Snowfields; the saddle between the mountains | text | Outpost, cable car |
| Ko-Kini | Position only | map | The temple |
| Kini-Nui | A basin at 44 m, stream with an 11 m fall | map | The temple, Amaja-Nui |
| Le-Koro | Marsh ground beside Lake Kanae | map | The trees, the village in them |
| Lake Kanae | Lake with a north-west arm, outlet to the sea | map | Plants |
| Fau Swamp | Flat with pools, 160 m | map | Plants |
| Le-Kini | Position only | map | The temple |
| Kanae Bay, Kumu Islets | Bay; islets off the south cape | map / early | - |

### 2.4 Natural routes

Twenty routes join the regions (list and lines: `layout.py` `ROUTES`, as built in `island.json`). They are not
roads: where the land stands in the way it is cut to a valley, gully or pass whose floor climbs no faster than
0.36 (0.5 on the Ko-Wahi mountain ways) and whose sides open with depth; ground already walkable is left alone.
The world bible (4.8) records that almost none of them has a source: the walkable surface network is decision
D-11.

## 3. Checks and measurements

### 3.1 Walk test (`tools/matanui/04_check.py`, 2026-12-03)

Floods the grid from Ta-Wahi Beach with the game's rules (climb 1.0, wade 1 m, no lava), both ways.

- Reached: 95.4% of the land; 98.4% of the ground a body can stand on.
- Ground a body can stand on: 66.9% of the land. Steeper than a body climbs: 16.9%.
- Every landmark is reached except those meant not to be on bare terrain: Ta-Koro (bridge), Ga-Koro (causeway),
  Onu-Koro and Onu-Kini (underground), the Mangai's crater (lava), the Kumu Islets, the reef.
- Steepest 10 m along any route: 0.89 (onu_ko, the climb to Ko-Koro); all others at or below 0.84.

### 3.2 Automated tests

537 passed on 2026-12-03 before the data was regenerated; the 35 world tests pass on the new data. The full
suite is run again at every commit (`npm test`).

### 3.3 In the game (headless Chromium, SwiftShader, 960 x 540)

Observations of 2026-12-03 over 17 places, not phone measurements:

- First entry: data decoded and textures built in 0.67 s; arrival 0.2 s.
- 33 to 90 draw calls, 53 000 to 148 000 triangles per frame, 62 shader programs, 50 textures.
- Game step 0.7 to 1.2 ms median.
- No console error or warning.
- Open: geometry count rises with every long jump across the island (373 to 584 over 17 jumps); to be
  measured on a continuous walk before it is called a leak or the tile pool filling.

No frame rate on a phone has been measured. The budget (30 FPS on Android) is unverified.

## 4. Sources and what could not be reached

- Used: the owner's PDF (visual reference bible) and its 31 embedded images (`design/mata-nui/reference/`, with
  `manifest.json`), and the search digests recorded in `design/mata-nui/research/01` to `04`.
- Not reached: every page and image behind the PDF's URLs and behind the research URLs (hosts blocked, change
  declined); the HTML file the PDF mentions (not attached); the film, the games, the comics and the guide books
  themselves.
- Consequence: nothing in the build has been compared with a primary source. The bible tags every statement
  with what it rests on, and its section 9 lists what was not found.

## 5. Interpretations (design decisions) that shape the build

Full log: bible section 10. The ones a player meets first:

- The coast's low and steep stretches come from noise weighted by region, not from a source; the five authored
  beaches are where the maps or texts put a landing.
- Ta-Koro has one bridge, facing the beach approach; the Charred Forest lies west of the lake.
- The Quarry stands inland in the Motara; one dock, on Leva Bay.
- Ko-Koro's ground is at 80 m, lowered from the mountain's own 117 m so it can be walked up to.
- A crust arch over the lava river and the walkable North March are ours (the texts give a cable car).
- Region sizes: Ko-Wahi is larger than Po-Wahi in the build; a wiki digest calls Po-Wahi the second largest.
- Outline: the build's length to width is 1.79; the official dimensions give 2.0. The north and south ends
  come from an early concept painting.

## 6. External assets required

Nothing that needs an artist-made model has been substituted with a primitive, because no structure is built
yet. The bible's section 9.3 lists 32 unresolved assets with what is known of each. Those that procedural
modelling is least likely to carry, and for which a GLB specification will be written before they are built:

- The six giant Kanohi of the Quarry and the Kaukau sculpture of Naho Falls (2001 form: no image in hand).
- Ta-Koro's gate, towers and bridge platforms.
- Ga-Koro's huts and lily-pad platforms; Le-Koro's tree huts and lift.
- Kini-Nui (its form is disputed between the text and the one thumbnail) and the six Kini and Suva.
- The Great Telescope.
- The named plants (no visual reference at all for most of them).

## 7. Limitations today

- The ground is bare: no tree, plant, rock prop, building, bridge or statue anywhere.
- Underground Onu-Wahi does not exist.
- The map button does nothing.
- No enemy lives on the island.
- Waterfalls and the lava fall are steep fluid surfaces, not fall meshes.
- Ground textures are procedural paintings, not photographs of anything; they repeat every 6 m.
- All light is one fixed afternoon.

## 8. Change log of this report

- 2026-12-03: first issue.
