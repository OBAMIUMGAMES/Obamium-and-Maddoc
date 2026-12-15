
---

## Procedural distribution rules

Everything that stands on the island is placed by `tools/matanui/06_scatter.py`. It writes `props.bin` (8 bytes an
instance, in 64 m cells), the model table in `island.json`, and the canopy cover that the ground darkens under. The
result is **78,917 instances**, placed deterministically:

- **Seeded per layer, drawn per place.** Each layer has its own seed. Everything about a candidate is drawn for its
  own grid place, whether or not it is kept: its jitter, its dice, its model, its size, its turn, its shade and its
  hue. A change of ground in one valley therefore never reshuffles another valley.
- **Stable in the game.** Positions are stored, not computed when a chunk loads, so placement is identical across
  chunk reloads and the solids are the same every time. With the kits and `06_scatter.py` unchanged, a re-run must
  give a `props.bin` with MD5 `24591d91ca8338370fdd5719ebaa509c`.
- **No visible grid.** Each layer starts from a jittered grid of candidates at its own spacing: giants 15 m, trees
  9 m, ferns 5 m and so on. A **density field** keeps each candidate with a probability. The field is the product of:
  - the region's weight;
  - the ground material;
  - the slope;
  - moisture (distance to fresh water);
  - distance to the sea and to lava;
  - multi-scale "clump" noise, which makes stands and glades at a body's scale;
  - the exclusions below.
- **Clusters.** For the small plants, each kept candidate is the centre of a clump. Its members fall about it in a
  normal spread, and the clump thins out with its ground. The clumps per layer, as radius × members:
  - bushes 3 m × 5, all one model;
  - ferns 2.4 m × 7;
  - broad leaves 1.8 m × 4;
  - grass 2 m × 7;
  - moss 2 m × 3;
  - moss rocks 4 m × 3.
- **Hierarchy and spacing.** Layers are placed from the largest to the smallest: giants first, then cliffs, shelves,
  spires and columns, trees, young trees, rocks, logs and finally small plants. The big rocks claim their ground
  before the trees, so a rock face never gives way to a sapling. Each kept instance claims a disc of ground on a
  0.5 m raster, sized by its model's "keep" radius at its size, and nothing later stands on it.
- **Variation.** Each instance gets one of the layer's models, a turn about the vertical (256 steps), a size within
  its model's range with a skew toward small ones, and a shade (16 steps). A rock also gets the stone of the ground it
  stands on, so it takes that region's colour and texture. A plant gets a hue variant. Rocks are never stretched: one
  uniform size.
- **Geologically plausible orientation.** Cliffs and shore shelves are turned to face down the slope, with their open
  backs into the face (±14 steps of jitter). A cliff is kept only where the ground really rises behind it, at least
  4 m within 9 m, so none hangs over a rim. A rock with a fitted solid is seated at the lowest ground under it, so on a
  slope its uphill side sinks in and it never floats.
- **Exclusions.** Nothing stands:
  - in water or lava, or within 5 m of lava;
  - on a village's own ground, using its pad mask and its `clear` radius (a village in the trees lets the forest come
    up to its decks);
  - in the Quarry's yard or on the great lake's rim;
  - within 6 m of a built solid or 9 m of a walkway;
  - in a gateway or on a walkway's end (a site's `keep` zones);
  - near a travel path. The margin is per layer: 12 m for cliffs, 9 m for giants, 4 to 6 m for trees and rocks, and
    1.8 to 2.8 m for small plants, so paths, bridges and village entrances stay clear.
- **The geological hierarchy** (spec section 9):
  1. cliffs on and about steep faces, gathered into formations;
  2. spires, basalt columns and slabs;
  3. boulders, which are thick under the faces they fell from and thin on open ground;
  4. moss rocks and stumps;
  5. the ground's own scree and gravel materials.
- **The vegetation hierarchy:** giants, then mature trees, young trees where the canopy opens, bushes, ferns and broad
  leaves, then grass and moss, with fallen logs and leaf litter (the `jungle_floor` and `mud_leaves` grounds).
  Le-Wahi's glades are irregular openings left by a slow noise, where grass grows and no tree does. Forest edges fade
  with the density field rather than stopping at a line.

**Instances by layer.** The canopy covers 20.8 % of the land. The busiest 64 m cell holds 522 instances.

| Layer | Instances | Layer | Instances | Layer | Instances |
|---|---|---|---|---|---|
| giant | 959 | cliff | 1,043 | shelf | 47 |
| spire | 179 | columns | 68 | tree | 5,694 |
| conifer | 875 | fir | 93 | palm (Le) | 1,429 |
| palm (Ga) | 203 | quiver | 33 | charred | 2,620 |
| bamboo | 1,001 | young | 1,576 | slab | 364 |
| ice | 380 | boulder | 5,209 | boulder (coast) | 454 |
| moss rock | 1,172 | basalt | 592 | stump | 126 |
| log | 220 | charred litter | 485 | harakeke | 2,478 |
| bush | 8,973 | scrub | 538 | broad leaf | 603 |
| fern | 29,267 | grass | 11,178 | moss | 1,058 |

---

## Regional design decisions

The geography was not touched: the coastline, the heights, the rivers, lakes, lava and caves, the villages and the
landmarks are those of 0.25.0. The overhaul changed what the ground is made of, what stands on it, how the water,
lava and sky look, and what can be climbed and vaulted. Instances per region, from `props.bin` by the region weights:

| Region | All | Giant trees | Trees and logs | Undergrowth | Cliffs and shelves | Rocks and stumps |
|---|---|---|---|---|---|---|
| Ta-Wahi | 5,765 | 2 | 2,854 | 171 | 182 | 2,556 |
| Ga-Wahi | 10,229 | 0 | 1,343 | 8,404 | 54 | 428 |
| Po-Wahi | 1,744 | 0 | 54 | 458 | 184 | 1,048 |
| Le-Wahi (with Kini-Nui's valley) | 55,271 | 956 | 8,757 | 44,149 | 57 | 1,352 |
| Ko-Wahi | 4,372 | 1 | 988 | 786 | 535 | 2,062 |
| Onu-Wahi (surface) | 1,536 | 0 | 14 | 127 | 78 | 1,317 |

- **Ta-Wahi: volcanic.**
  - **Grounds:** from the lava out, basalt faces and sheets with their scree, crust by the lava, heat-cracked ground
    and ash fields. Scoria lies on the Mangai's flanks.
  - **Rocks:** fractured basalt from the lunar scans (592), plus the island's basalt columns near the lava and its
    slabs.
  - **Life:** sparse. The Charred Forest is snags and charred litter, with scrub only far from the lava.
  - **Network:** routes are dark basalt in columns, 8 of them, on safe fractured scarps. Vaults are 10 boulders and
    ridges beside the paths.
  - **Kept:** Ta-Koro, the Lake of Fire, the lava rivers, the lava fall.
- **Ga-Wahi: lush coast.**
  - **Shore:** pale beaches, a wet band at the sea, rocky shore stretches, eroded pale cliffs (`cliff_tan`) and the
    coastal cliff and shelf scans.
  - **Plants:** palms in clumps on the beaches, bamboo in stands near the water, harakeke (2,478) on the upper beach
    and the plains, ferns and broad leaves by the fresh water, and jungle only in patches inland.
  - **Network:** routes are 6 overlooks of the water. Three are outcrops at Naho Bay and Naho Falls, because the coast
    has few natural steps.
  - **Water:** the automatic dive and the climb back out onto the pads are unchanged, and checked.
  - **Kept:** Ga-Koro, Naho Bay, Naho Falls.
- **Po-Wahi: desert.**
  - **Grounds:** layered canyon walls textured from the side, sandstone between them, the Motara's dunes, and grit
    and gravel at the foot of the faces.
  - **Rocks and life:** the island's own spires on the crags (179), Namaqualand boulders and cliffs, and quiver trees
    and dry scrub, kept sparse on purpose.
  - **Network:** the most climbing of any region outside Ko-Wahi, 13 routes (12 with two tiers), with ledges to
    shimmy, rocky shortcuts and 14 vaults. Canyon walls are never climbable whole: only the modules set into them are.
  - **Kept:** Tiro Canyon and the Po-Koro landmarks.
- **Le-Wahi: rainforest in storeys.**
  - **Trees:** six giant configurations (956 instances) over mature isle trees, with young trees in the canopy's gaps
    and at glade edges.
  - **Undergrowth:** bushes, ferns (29,267 across the island, most of them here), broad leaves and moss in clumps,
    fallen logs, stumps and moss rocks.
  - **Grounds:** forest soil, roots under the giants, and mud and leafy mud in the swamps.
  - **Network:** routes are mossy rock with vines beside the line, 9 of them. Vaults are 16 roots, logs and boulders.
    Trees are not climbable.
  - **Kept:** Le-Koro, its platforms and its vine ladder. The forest comes up to Le-Koro's decks (its `clear`
    radius) without blocking them.
- **Ko-Wahi: alpine.**
  - **Grounds:** snow wherever it can lie, bare alpine rock on faces too steep for it, snow among rocks between,
    and ice on scoured shoulders and at the sea. The snowline rises with Mount Ihu.
  - **Trees:** firs on the foothills, and the island's snow-laden conifers in sheltered low ground.
  - **Network:** the densest, 18 routes on icy rock with a snowy top, many with two tiers. They make ascents and
    shortcuts with resting shelves. Vaults are 12 boulders, ridges, debris and ice blocks.
  - **Kept:** smooth ice walls stay non-climbable, and the slide slopes are unchanged and checked.
- **Onu-Wahi: surface and underground.**
  - **Surface:** dark cave rock on its faces, brown rock below, sediment, scree and dry earth.
  - **Network:** 4 shale routes and 7 vaults of mining rubble.
  - **Underground:** Onu-Koro, the Great Mine, the cavern dimensions, the entrances, the ladders and the lightstone
    lighting are unchanged. The cavern's rock takes the new photographed `rock_brown` texture. No decorative assets
    were added in the tunnels. New underground formations were not made; see the limitations.
- **Kini-Nui: ancient jungle.**
  - **Grounds:** mossy outcrops on the valley's faces, and roots and moss on the jungle floor round the temple.
  - **Plants and rocks:** an old-jungle ring of trees, bushes, ferns and broad leaves at 100 to 300 m from the temple,
    with moss rocks. The valley floor stays open.
  - **Network:** 3 routes of grey temple stone with moss, in the surrounding formations, and 4 vaults. The temple is
    not made climbable.

---

## Permanent climbing route registry

The network is placed by `tools/matanui/10_routes.mjs` and stored in `assets/world/matanui/routes.json`. The full
description is in `design/mata-nui/env-overhaul/ROUTES.md`, which covers:

- the entry format;
- the cue language;
- the placement;
- the validation;
- regeneration;
- rendering and cost.

**What is climbable.** Only registered faces, their ledges and the ladders. The island's own cliffs, the village
walls, trees and props are not.

**Modules.** A route is a cliff module of the region's rock set into a natural step of the terrain. The terrain itself
is not reshaped. A module has one tier, or two with a resting shelf between them. Each one goes where a climb leads
somewhere.

**Cues, not markers.** A climbable face is a separate block of rock standing proud of the hillside. It has:

- a worn, lighter line of holds up its middle;
- a pale, worn lip at the ledge;
- strata with light lips and dark grooves;
- sides that flare into the slope.

No other rock on the island carries these marks.

**61 routes.** Every one is validated with Toaku, Super Tahu and Dreadnought by the game's own traversal controller,
up to standing on its mantle destination and back down over the edge.

| | |
|---|---|
| By region | Ko-Wahi 18, Po-Wahi 13, Le-Wahi 9, Ta-Wahi 8, Ga-Wahi 6, Onu-Wahi 4, Kini-Nui 3 |
| By purpose | overlook 27, waterview 15, plateau 9, ascent 5, kini 3, canyon 1, shortcut 1 |
| By form | scarp 58, outcrop 3 |
| By tiers | two tiers 39, one tier 22 |
| By look | icy 18, sandstone 13, mossy 9, basalt 8, shore 6, shale 4, temple 3 |
| Height | 4.97 to 20.99 m, median 14.72 m |

The registry follows, as `tools/matanui/routesdoc.mjs` writes it from `routes.json`. Each route cell gives how the
fighter got up, the time, and whether he came back down. Each vault cell gives what VAULT did from the front and then
from the back. Teleport to any entry with `__game.trav.teleport('<id>')`.

{{REGISTRY}}

---

## Vaultable obstacle definitions

**73 vaults**, in the same registry, placed beside the travel paths and on the approaches to routes, never on a path.

| | |
|---|---|
| By region | Le-Wahi 16, Po-Wahi 14, Ko-Wahi 12, Ta-Wahi 10, Ga-Wahi 10, Onu-Wahi 7, Kini-Nui 4 |
| By kind | boulder 32, ridge 14, root 8, log 7, debris 6, driftwood 4, ice 2 |

**The classes.** Each one is drawn by `traversal/sites.js` in its region's materials. Every one sits on a registered
box, and its drawn faces stay within a few centimetres of the box.

| Kind | What it is | Regions |
|---|---|---|
| boulder | a low boulder of the region's stone, part-buried | all |
| ridge | a low ridge of bedrock across the way | Ta, Po, Ko, Onu |
| root | exposed roots arching from the ground | Le, Kini |
| log | a fallen trunk with bark and cut ends, mossy in the forest | Le, Kini |
| debris | rock debris; mining rubble in Onu-Wahi | Po, Ko, Onu |
| driftwood | a bleached log on the shore | Ga |
| ice | an ice block | Ko |

**The rules** (`10_routes.mjs`):

- **Size and ground:** each fighter must be able to vault it, so its top is 0.75 to 1.6 m over the ground where it
  is approached or landed on. The ground must be level enough on both sides.
- **Spacing:** at least 38 m apart.
- **Orientation:** along the contour, or down the slope where the contour does not fit, so a walker crossing the slope
  meets it.
- **Kept only if** every fighter gets over it from both sides, landing on the ground past the far side.

Depending on his height, a fighter gets either the vault clip or a leap over a low obstacle.

---

## Traversal integration

- **Cliff modules** (`traversal/sites.js`) are built on their registered boxes:
  - the climbable face moves at most 0.14 m either side of its collision;
  - the top stays within 3 to 4 cm of its deck;
  - the sides and the talus only bulge outward;
  - the foot sinks 1.2 m into the ground, so no gap shows.

  What is drawn therefore matches what stops a body: no invisible wall, and no hand in the air.
- **Regional accents.** Moss and vines hang beside the line in Le-Wahi, never on it. Ko-Wahi rock has ice on its lips
  and snow on top. Shore rock is salt-pale with weed at its foot.
- **Fitted solids.** Scanned rocks and giant trees stop a body by convex pieces fitted to what is drawn at a body's
  height, not by their outlines (`tools/matanui/solids.py fit_prop`, run by `06_scatter.py`). The pieces are stacked
  in tiers up the model's sides, so where a slope has buried a rock to its shoulder, a body meets the shoulder and not
  the foot. The fit per class (step, agreement, tolerance, cap):
  - rock: 0.2 / 0.12;
  - cliff: 0.75 / 0.25 / 0.3;
  - shelf: 0.3 / 0.15 / 0.3;
  - giant: 0.5 / 0.2 / 0.25, up to 4.5 m.

  There are 2,537 pieces in all. In the game, only the tiers that the ground (or a deck beside it) brings a body to are
  made, and the last 0.3 m under a top is stepped over.
- **Solid streaming.** Solids are streamed round the player (`propsData.js solidStream`), nearest cell first:
  - built within 1.5 ms a frame, and at once within 48 m;
  - taken back from the ground beyond 225 m, in O(1) (`ground.js removeObstacle`).

  A run through the densest rock fields at 12 m/s held at most 13,957 obstacles, with a p99 of 0.35 ms a step.
- **Prop stand-off.** The placed props whose solid stands off what is drawn by more than 0.35 m (in 2 or more
  samples) fell from 5,746 with the outline solids to 1,608 with the fitted ones. Open samples fell from 26.8 % to
  2.85 %.
- **Placement protects the network both ways.**
  - The scatter keeps paths and entrances clear.
  - The placer rejects any module or vault that a prop's solid, a village's solid or deck, a travel path (7 m), a
    landmark's standing place or water would touch.
  - The placer writes `keepClear` footprints for a future scatter to honour (see the limitations).
- **Lateral climbing** was added during the overhaul. On a face, holding the stick more to the side than up or down
  climbs across the face between its sides (`climbing.js sideStick`, `CONFIG.traversal.climb.side`), shown with the
  braced shimmy. It is checked by `network-lateral`, which was watched failing with the feature switched off.
- **Unchanged.** Water exits, automatic dives, the lava hazard and recovery, slope sliding, ladders and the vine ladder
  all keep the 0.25.0 rules, and the location checks re-run them on the new island.

---

## Developer map and testing tools

| Tool | What it does |
|---|---|
| **Developer route map** | Turn on the traversal debug view with pause → TRAVERSAL, or F6. The world map then shows the developer layer: every route (a triangle, with a line to its mantle top), vault (a diamond) and ladder (a bar with rungs) on its layer (surface or underground), coloured by validation status, with a legend of counts. Tap a mark for its card: region, kind, id, purpose, tiers, height, status, distance and bearing. **GO THERE** teleports to it. Code: `mapView.js devMarks / devCounts`, `worldMap.js setDev`, `CONFIG.matanui.map.dev`. Checked in the game by `tools/matanui/devmapshots.cjs`, with pictures in `production/qa/evidence/env-overhaul/devmap/`. |
| **Traversal debug view** (F6) | Draws climbing faces and volumes, ledge anchors, entry and mantle anchors, vault boxes, the VAULT probe and its landing point, the dive edge, the predicted landing, the collider, the ground normal, water and lava marks, and the path of the last 2 s by mode. Its panel shows the state, the plan and the three nearest routes. **PageDown / PageUp** tour the network by teleporting. |
| **Collision view** (F4, pause → COLLISION) | The ground's colliders and walls, including the props' fitted pieces. |
| **Teleport** | `__game.trav.teleport('<id>')` for any route or vault, `__game.trav.routeList()`, and `__game.travel` for direct coordinates. |
| **Time of day** | **Keys:** F7 / Shift+F7 move the clock an hour on or back, F8 stops or runs it, F9 sets its speed (×1, ×10, ×60). **Pause menu:** TIME (+3 h). |
| `tools/matanui/routecheck.mjs` | Validates every route and vault per fighter on the real ground, with the game's controller. Exits with 1 on any change. |
| `tools/matanui/collisionaudit.mjs` | Audits every site's solids against what is drawn (`--placed`: every placed prop; `--props`: every model on level ground; `--strict`: exits with 1 on findings). |
| `tests/integration/traversal/locations.spec.cjs` | The in-game location checks, with teleport, per fighter: the old checks and `--only=network`. |
| `tests/integration/traversal/other-modes.spec.cjs` | Horde and VS Mode with the traversal build. |
| `tools/matanui/envshots.cjs`, `envcompare.py` | The 21 fixed cameras (and `--night`) for before and after, with the numbers of every view, and the comparison sheets. |
| `tools/matanui/perfscenes.cjs` | 12 fixed scenes and 2 straight runs at three speeds, for comparing builds. |
| `tools/envassets/fetch.py`, `flora_kit.py`, `scan_rocks.py`, `tools/matanui/kits/check.py` | The asset pipeline and its kit check. |

---

## Water, waterfalls and lava

`src/js/world/water.js` and `spray.js` handle all of it on the GPU, with no fluid simulation:

- **Three waters:**
  - **Ocean:** deep blue, turquoise in the shallows, with moving highlights.
  - **Fresh water:** greener and clearer.
  - **Underground water:** dark and mineral-milky; this is Onu-Koro's stream.
- **Shore:** a wet band on the shore (the terrain shader's `uWet`) and the `sand_wet` ground, where the sea has wet
  the sand.
- **Falls:**
  - streaks that run down the falls' curved meshes, at their own speed and without stretching;
  - foam at each fall's lip and in its boil at the foot;
  - mist over the water falls and steam over the lava fall, as cheap billboards.
- **Lava:** a molten surface, still animated, with a crust thickening toward the banks, and the crust and
  heat-cracked grounds round it.
- **Hazards:** the same as 0.25.0. Lava damage and recovery, swimming and diving are unchanged, and no solid water or
  lava barrier was restored.

Evidence: 24 pictures in `production/qa/evidence/env-overhaul/water/`.

---

## Day and night

**The clock** (`src/js/world/daynight.js`, `CONFIG.matanui.daynight`):

- **Length:** 48 real minutes a day, configurable.
- **The sun** follows the equinox path at latitude 23° N: east at 6:00, 67° up to the south at noon, west at 18:00.
- **The moon** is full and follows 12 hours behind the sun.
- **Phases:** six, with smooth blends between them: dawn, morning, midday, afternoon, sunset and night.
- **Events:** `phase` and `hour` events, for future NPC schedules, Rahi behaviour and music.
- **Pause and save:** world time stops when the game is paused. The hour is saved with the journey
  (`matanui.daynight` in local storage).

**The look of each hour** is blended from keys: sun and moon light colour and power, ambient, sky gradient, fog, water
colour and stars. At 15:00 the keys bend nothing, so the hour shows the island's designed look.

- **Sun and moon** (`atmosphere.js`): their discs, the twilight glow and the stars, with the air of each region bent
  by the hour. Nothing changes underground, so Onu-Koro keeps its own independent light.
- **Horizon shading** (`horizon.js`, `assets/world/matanui/sky.bin`, written by `03_export.py`). For each 6 m cell,
  the island's horizon height is stored at 8 bearings. Every lit shader (ground, props, villages, water) shades by the
  light's real bearing and height against that horizon (8 bearings from east through south to west), so late in the
  day the ground east of Mount Ihu falls into its shade. This is cheap, with no real-time shadows over the whole
  island.
- **Village lights:** the villages' lights and halos shine more after dark (`structures.night`).
- **Night grade** (`src/js/world/nightGrade.js`): night stays readable on a phone. The grade sits on three.js's
  tone-mapping step:
  - colours lean toward moonlit blue by the hour's `grade`;
  - bright lights keep their colour;
  - blacks lift by `lift`.

  The fighters' reflection maps, which are daytime skies, dim with the hour. The night keys are ambient 0.8, moon
  0.22, water 0.16 and grade 0.62.
- **Shadows:** the sun's shadow casters are re-picked only when the light turns more than 2°.
- **HUD and developer controls:** a clock under the place name. For testing, see the time controls in the tools
  table above.
- **Tests:** `tests/unit/world/daynight.test.mjs` (14) and `nightgrade.test.mjs`.

---

## Removal of the test geometry

The trial courses of the traversal build are no longer in normal play. These were:

- the Po-Wahi and Le-Wahi walls and boxes;
- the Ko-Wahi ice wall.

They are listed in `TRAVERSAL_TEST_ROUTES` and registered only when `CONFIG.traversal.network.testCourses` is true,
which makes them a developer-only test area. The location checks turn it on for themselves.

Le-Koro's vine ladder and Onu-Koro's mine ladders are part of the villages and stay. `network.test.mjs` fails if
normal play registers a test course.
