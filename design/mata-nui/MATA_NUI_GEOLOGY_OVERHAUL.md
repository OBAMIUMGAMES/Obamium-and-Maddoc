# Mata Nui: geological reconstruction, terrain texturing and vegetation overhaul

This is the report of the owner's specification "MATA NUI - GEOLOGICAL RECONSTRUCTION, TERRAIN TEXTURING AND VEGETATION
OVERHAUL" (12 sections, with a 13th on the rendering budget), continuing from 0.28.1. The work ships in build **0.29.1
(versionCode 39)**. 0.29.0 (versionCode 38) went to the owner first; 0.29.1 corrects how far the rooted rocks are drawn
(section 9, "A size that counted the roots"). Every after-picture and number below is 0.29.1's.

- **Baseline:** 0.28.1 (versionCode 37), commit `eaabb2b`; its web build `dist-281` is the APK's. Every "before"
  picture and number comes from it.
- **Commits:** `5498de7` (first checkpoint: the lattice, seven new grounds, the cover, the roots), `aec9b70` (roots finished, fine patches the default, the island regenerated), `5db053b` (the climb survey's retry along a face), `915855d`, `64ca18d`, `29d5f58` (this report's first parts and its checks), `4c8f1ac` (APK 0.29.0), `eb733b9` (0.29.1: a rock's size without its roots); then this report's last sections, the evidence and APK 0.29.1.
- **Progress record:** `production/env-overhaul/GEOLOGY-CHECKPOINT.md`.
- **Evidence:** `production/qa/evidence/env-overhaul/geology/` (before/after sheets at fixed cameras, rock examples,
  the anti-tiling comparison, the meadow with and without its grass, the numbers).

Three things to know before reading on:

1. **No phone was measured.** Every performance figure here comes from headless desktop Chromium with SwiftShader
   (software WebGL2). Triangles, draw calls and programs are exact counts of the frame. Times are a desktop CPU's
   software rasteriser: they compare two builds or two settings on the same frames, and nothing else. **This report
   claims no frame rate on Android.** The owner's test on the Galaxy S24 is the performance check; the PERF overlay
   (pause → PERF, or F3) now also shows the adaptive quality (`Q 100%` at full detail distances).
2. **The specification mentions attached gameplay screenshots; none arrived with it.** The work went by its text and by
   pictures taken of 0.28.1 at fixed cameras (section 11).
3. **One thing the specification asks for was measured and not shipped as the default:** hex tiling of the ground
   textures. It is built, tested and one word of configuration away, but it costs 40-95% more frame time than the
   cheaper scheme on the software renderer for ground that looked the same in the comparison pictures (section 3).
   GPU texture compression was evaluated and not done (section 2).

---

## At a glance

| Spec | Asked | Done | Report |
|---|---|---|---|
| 1 | Whole rocks with roots under the ground, no flat caps; collision and traversal from the final geometry | Every open scan's rim bent into its ground (boulders under, cliffs back into the hill); every level a closed solid; seats, colliders, climbs and vaults read the new kit. 10 roots of 7,238 rocks show | 1 |
| 2 | The listed Poly Haven grounds at true size; GPU compression where supported; Ga-Wahi not one green | All 16 in the game, each at its photographed size; 42 ground materials (35); compression evaluated, not done | 2 |
| 3 | Anti-tiling without blur or lost contrast, continuous across tiles, benchmarked | Fine patches by default (5 m, 4 bands); hex tiling with explicit gradients built, tested and measured, not the default (it cost 40-95% more frame time) | 3 |
| 4 | Grass cards from grass_medium_01/02: instanced, wind, distance fade, by biome | 8 cards in one atlas; instanced in 24 m patches; wind; each tuft fades by its own distance; masks by biome, moisture, slope and water | 4 |
| 5 | Ferns from fern_02 with mobile levels, by geography; none in snow, Po-, Ta-Wahi, deep Onu-Wahi or water | 4 plants x near mesh, middle mesh and card; instanced; masks by shade and fresh water, none where forbidden (tested island-wide) | 5 |
| 6 | Biome materials; the blue and yellow outlines | Ga-Wahi a mosaic of five grounds, Le-Wahi leaf litter, coast sand, scree; the outlines were fixed in 0.28.1 and stay fixed with the new grounds (`terrain-bend.test.mjs`) | 6 |
| 7 | Micro, medium and macro layers | Kept from 0.28; the macro colour map now carries the grass and ferns, and the cover hands over to it | 7 |
| 8 | Detail distances with hysteresis | Grass to 40 m (none past 56), ferns 40 m meshes and 64 m cards; ground, rocks, trees, props and buildings already met the targets | 8 |
| 9, 13 | About 60 FPS on the S24, at least 30; the budget measured before it is spent; adaptive quality | Measured first (`budget.cjs`); the cover paid for by retiring 40,000 props; adaptive quality at 16.67 / 33.33 ms. No phone was measured | 9 |
| 10 | Nothing else changes; no permanent climbing routes | Island, villages, fighters, combat, traversal values, camera, water, lava and map unchanged; no route added | 10 |
| 11 | Before and after pictures, looked at | 21 fixed cameras, 0.28.1 above 0.29.1 | 11 |
| 12 | Tests, fighters, deliverables | 889 tests; survey, walk and location checks for the three fighters; APK 0.29.1 with the owner's signing identity | 12 |

---

## 1. Rock formations

### What was wrong

Every scanned rock is a shell: a photogrammetry scan sees a cliff from the front and a boulder from above. 0.27 closed
each shell so that it had no hollow back (a generated disc behind the scan). But the closure began at the scan's own
edge: a boulder's underside was a floor at its lowest point, a cliff's back a wall standing on the scan's outline, a
section cut from a long cliff ended in a plane. Wherever the ground fell away from one of those, a flat cap or a sliced
end showed. 0.28 seated the rocks on the ground that is drawn, and still let a cliff's back stand up to a fifth of its
height out of its hill.

### What was done: roots

Every open scan now has **roots** (`tools/envassets/scan_rocks.py`, "the roots"; the kit is rebuilt from the processed
scans in seconds, nothing was re-baked):

- The band of the scan round its rim is **bent away from the side it was scanned from**, by a smooth field of the place
  across that side. A boulder's lower flanks turn down and under it. A cliff's top and sides turn back into the hill,
  its top diving as it goes back; its foot goes straight down.
- The closure behind the scan is carried along by the same field, so what was closed stays closed: every level of every
  model is still a closed solid (`tests/unit/world/scan-rocks-closed.test.mjs`).
- The rock's own scanned surface is what turns under. Where a boulder leans out of a slope its flank shows, not a cap;
  where a cliff's end stands free it curves back into the hill, not a cut.
- The depth wanders by a noise of the place (±22%), so no two roots are alike.
- A part of the scan that stands out in front of its rim keeps its place: an overhang stays an overhang.

| | Band bent (of the outline's inner radius) | How far (of the rock's height) | Where it goes |
|---|---|---|---|
| Rocks on the ground (boulders, shore shelves, stumps) | 0.46 | 1.25 down, and 0.3 of the band inward | under the rock |
| Cliffs | 0.34 | 0.8 back; the foot 0.35 down; the top dives 0.5 of the way back | into the hill |

In metres, for each model at the size 1 the island scales from: the cliffs' roots reach 5.8-14.0 m back into their
hill and 3.4-6.2 m below their feet (Mount Ihu's cliff the most: 14.0 m back, 6.2 m down; the coast cliffs 5.8-11.6 m
back and 3.6-5.0 m down; the desert cliffs 6.8-7.4 m back and 3.4-4.4 m down); the shore shelves' 2.9-3.1 m down; the
boulders' 0.8-2.4 m; the stumps' 1.1-1.2 m. Scans that are closed all round (the mossy rocks, the basalt boulders,
three of the desert boulders) need none and have none. 20 of the kit's 38 models have roots.

This is neither an extrusion nor a lowering: nothing was extruded and capped, and no rock was moved down. The models'
origins, sizes and seats are the scans' own; the roots lie behind and below them.

### Placement, collision and traversal follow the geometry

- **The kit says what each point is.** The finest level of every model carries `_ROOT` per vertex: 0 the rock as
  scanned, up to 1 along the bend, 2 the closure behind it. The placement pipeline and the tests read it; the game does
  not draw by it.
- **A cliff stands exactly as high as it did.** The pipeline used to read "where a cliff meets its hill" off the kit's
  mesh: its rearmost point and the top of its back. With roots the rearmost point is the root's end, metres lower, and
  the first rooted island had cliffs standing out of their hills or sunk 3 m into them. `scan_rocks.py` now records
  that line from the scan before it is bent (`rockdetail.json` `back`), and `06_scatter.py` seats by it: the same rule
  as 0.28.1, to the centimetre.
- **A cliff is placed only where its roots are in the hill.** For each candidate the pipeline measures the cliff's deep
  roots and closure against the ground, in sixths of its width; where more than a tenth of a sixth stands over 0.15 m
  out, it turns the cliff (up to ±24 of 256) or leaves the place. 977 cliffs and 216 formation sections stand
  (0.28.1: 995 and 223), and 64 shore shelves and 25 shelf formations.
- **Collision is the drawn geometry.** A rock's standable top and its solid are made from the kit's mesh, as before, so
  they follow the roots without a line of code. A fighter stands on a rounded flank where a cap's edge was.
- **The traversal survey was re-run** on the final island (`tools/matanui/traversecheck.mjs --write`): 56 natural
  climbs, each climbed by Toaku, Super Tahu and Dreadnought; 31 vault obstacles; 5 places without a climb. All as
  0.28.1 but one vault obstacle (32 before). No climbing route was added.

Three things were found by that survey. The first two were fixed in the kit, not in the survey:

1. A cliff's foot bent back as far as its top made the face lean in over its own foot. Dreadnought no longer climbed a
   cliff he climbed in 0.28.1. The foot now goes straight down.
2. A tenth of the band drawn inward narrowed a cliff's face at its ends; the same climb failed again. Cliffs' bands are
   not drawn inward.
3. On the final island one climb, `ta_c08` (5.2 m of rock toward Ta-Kini), was climbed by Toaku and Dreadnought and
   not by Super Tahu: he held on 2.6 m up. The kit's coast cliff there now has a rounded crest that dives back into its
   hill, and where his hands found the lip his pull-up ended on its front shoulder at a slope of 1.21, just past the
   1.2 at which a fighter starts to slide. One metre along the same face all three top out. The climbing rules and the
   rock are right; the survey was choosing its spot on a 2 m grid. `findClimb` now tries a candidate that only some
   fighters climb again 0.5-1.5 m along its face before it gives up on it. Four climbs moved by up to 23 m (`ta_c08`,
   and `ta_c03`, `ko_c06`, `kini_c02`, whose first-ranked candidates were partial and now pass a step along); every
   climb passes for all three (`tests/unit/traversal/network.test.mjs`, which failed first on `ta_c08`).

### How well the roots are hidden

`tools/matanui/rootcheck.mjs` seats every scanned rock as the game does and counts the deep-root and closure points
standing more than 0.15 m over the ground (or over the water that covers it):

| Kind | Rocks | Showing (over 2% of their points) | Share of points shown | Worst point (m) |
|---|---|---|---|---|
| Shore shelves | 64 | 0 | 0.17% | 0.25 |
| Coast cliffs | 768 | 9 | 0.10% | 15.44 |
| Coast boulders | 378 | 1 | 0.01% | 0.26 |
| Desert boulders | 3,950 | 0 | 0.00% | 1.23 |
| Desert cliffs | 148 | 0 | 0.00% | 1.74 |
| Mount Ihu's cliffs | 61 | 0 | 0.00% | 0 |
| Mossy rocks, basalt boulders, stumps | 1,869 | 0 | 0.00% | 0 |
| **All** | **7,238** | **10** | **0.05%** | 15.44 |

The first rooted island, before the placement read the kit correctly: 435 of 7,302 rocks showing, 1.75% of the points,
51 of the 63 shore shelves. The island before the final kit: 129 showing.

What still shows is a few points of nine coast cliffs (up to 1.1-2.8 m, where a cliff's foot stands at the top of a
bank and the ground falls away in front of its root) and the one worst point: a `cliff_coast_b` at (-1044.6, 18.6) on
the brink of Ko-Wahi's 95 m sea precipice, 10 of its 831 deep-root points hanging over the drop. Looked at in the game
from the sea below and along the ledge (`geology/rocks/cb-sea-base.jpg`, `cb-coast-base.jpg`), it reads as one solid
outcrop: what hangs is the rock's own lower face, textured as rock, with no cap or cut. Listed under Limitations.

`tests/unit/world/rock-integration.test.mjs` holds the island to this: no more than 2.5% of rocks showing, 0.8% of the
points, no rock over 12%, none of the shelves, boulders or the other cliffs, and no cliff sunk by more than half its
height.

### Examples

`geology/rocks/rocks-before-after.jpg`: four models of the kit, whole, out of the ground: as 0.28.1 had them (left
two) and as 0.29.0 has them (right two), each from the front and from behind.

- **Mount Ihu's cliff** (`cliff_mount_a`): 0.28.1's back was a wall standing on the scan's outline; 0.29.0's top and
  sides go back and down into the hill, the deepest roots of the kit (14 m back and 6 m down at size 1).
- **A coast cliff** (`cliff_coast_d`): the same, and its ends curve back instead of ending in a cut; the foot goes
  straight down.
- **A shore shelf** (`shelf_coast_a`): 0.28.1's was a slab with a sheer edge; 0.29.0's edge curls down 2.9-3.1 m, so
  where the beach falls away in front of it rock shows, not a slab's edge.
- **A coast boulder** (`boulder_coast_a`): its flanks turn down and under it; no floor at its lowest point.

The preview draws a back face in magenta. In 0.29.0 the cliffs show a little of it at their brows' corners from the
front (1-3.5% of the picture; 0.28.1 about none), where the top turns back over itself into the hill, and more from
behind, inside the hill. In the game the rock is drawn front faces only, so a fold shows the rock surface behind it,
not magenta. In the game, close up from in front and above (`geology/rocks/brow-mount.jpg`, Mount Ihu's cliff at
(206.9, -305); `brow-coast.jpg`, a coast cliff at (-838.6, -555)), the brows are whole rounded rock with no gap: see
Limitations.

`geology/rocks/cb-sea-base.jpg` and `cb-coast-base.jpg`: the island's worst exposed root (above), in the game. At the
fixed cameras of section 11, `g-rock-contact-a/b` and the Mount Ihu, Hura-Mafa and coast cameras show rocks seated in
the ground.

### Not done

- **No rock was replaced by another CC0 model and none was rebuilt by hand in Blender.** The specification allows it
  "if needed"; the roots made every open scan whole, so the 38 models are the ones 0.28 had.
- **The rocks' own textures are as they were.** A root's band is the scan's texture stretched along the bend: where a
  cliff's end shows, its last metre is blurrier than its face.

---

## 2. Ground textures

All sixteen Poly Haven materials the specification lists are in the game, each drawn at the size it was photographed
at (the API's `dimensions`). Thirteen were already in the asset cache; `rocky_trail_02`, `coast_sand_02` and the two
grass sets were fetched (`tools/envassets/catalog.json`, `manifest.json`). All are CC0.

| Listed | True size | In the game as | Status |
|---|---|---|---|
| rocky_trail_02 | 2 m | `soil_trail`: trodden ways in Ga-Wahi and Le-Wahi | new ground |
| rocky_trail | 2 m | `gravel` | as 0.28.1 |
| rocks_ground_06 | 3 m | `scree`: Mount Ihu's scree and talus | replaces rock_ground_02 |
| gray_rocks | 1.8 m | `gray_rocks`: cobbles on the river margins | new ground |
| coast_sand_02 | 15 m | `sand_coast`: the upper beaches | new ground |
| burned_ground_01 | 1 m | `ash`: the Charred Forest's floor, Ta-Wahi's beach | now at 1 m (was 1.5 m) |
| dark_rock | 2.42 m | `basalt`: Ta-Wahi's rock | evaluated and used; replaces dark_rock_02 |
| grass_ground | 2.51 m | `grass_ground`: Ga-Wahi's thinner meadow | new ground |
| leafy_grass | 2 m | `grass`, `moss` | as 0.28.1 |
| sparse_grass | 2 m | `grass_sparse` (new), `alpine_soil` | new ground |
| aerial_grass_rock | 15 m | `grass_rock`: Ga-Wahi's stony crests | new ground |
| rocky_terrain_02 | 90 m | the medium layer's green channel | as 0.28.1 |
| forest_leaves_02 | 3 m | `forest_leaves`: Le-Wahi's leaf litter | new ground |
| forrest_ground_01 | 2 m | `jungle_floor` | as 0.28.1 |
| snow_02 | 2 m | `snow` | replaces ambientCG Snow006 |
| snow_field_aerial | 80 m | the medium layer's snow channel | as 0.28.1 |

- **42 ground materials** (35 in 0.28.1), each at its own repeat: 1.0 m (the ash) to 15 m (the two aerial scans).
  No two share a scale because none was chosen: each is its scan's own.
- **An aerial scan of 15 m is too coarse under a fighter's feet.** Within 14 m of the viewer (fading to 45 m)
  `grass_rock` and `sand_coast` take the fine grain of a close-range material of their kind (`grass_ground`,
  `sand_beach`), about its own mean: the island's `island.json` names it (`grain`).
- **The channels shipped:** colour, and a height in the colour's alpha (it orders the blend between materials and
  gives the relief shading). No normal map, roughness, AO or displacement is shipped for the ground: the renderer is a
  Lambert one with a height-derived bump. No tessellation, no runtime displacement.
- **One sheet:** `assets/world/matanui/ground.webp`, 10 x 9 slots of 512 px with an 8 px gutter, 5.5 MB (4.4 MB in
  0.28.1). On the GPU: one array texture of 44 layers of 512 px with mipmaps, 61.5 MB (48.0 MB).
- **Ga-Wahi's ground** (share of the region's land cells, 0.28.1 → 0.29.0): the one green that covered 70.6% is now
  a mosaic of five greens and the ways between them.

  | Ground | 0.28.1 | 0.29.0 |
  |---|---|---|
  | `grass` (damp meadow) | 70.6% | 34.4% |
  | `grass_ground` (thinner meadow) | - | 17.7% |
  | `grass_sparse` | - | 6.8% |
  | `grass_rock` (stony crests) | - | 3.7% |
  | `soil_trail` (trodden ways) | - | 3.2% |
  | `gray_rocks` (river cobbles) | - | 2.7% |
  | `sand_beach`, `sand_dune`, `sand_coast` | 12.6% | 14.2% |
  | `ash` | 1.1% | 3.5% |
  | rock, scree, gravel, alpine soil, basalt, mossy outcrop | 13.3% | 12.3% |
  | mud, leaf mud | 1.8% | 1.0% |

  Over the whole island, 5.3% of the land changed from `jungle_floor` to `forest_leaves` (Le-Wahi's leaf litter) and
  1.2% from `grass` to `grass_ground`. The `ash` in Ga-Wahi is partly a side-effect at its border with Ta-Wahi (below
  and Limitations).

### GPU texture compression: evaluated, not done

The specification asks for GPU-compatible compression "where supported". It was not done, for three reasons:

1. **It cannot be verified here.** The phone's formats are ASTC and ETC2; the desktop the checks run on decodes
   neither path the same way, and a wrong upload is a black ground on the phone with every test green.
2. **It needs shipped compressed data or a transcoder.** ASTC 4x4 with mipmaps for 44 layers is about 19 MB on disk
   and does not zip (the sheet is 5.5 MB of WebP); Basis would add a WebAssembly transcoder to a game that has none.
3. **What it would buy is memory, and the measured memory is not the limit.** The ground array is 61.5 MB of the
   166.6 MB of textures the scene holds (157.3 MB in 0.28.1, at the same fixed cameras).

It is the right next step with the phone in hand: ASTC 6x6 would take the ground array to about 9 MB.

---

## 3. The repetition

0.27-0.28 kept the photographs from repeating by **patches**: a noise of 13 m split the ground into 8 bands, each
reading every material shifted, turned and scaled by its own numbers. A band was a few metres wide and tens long, and
a 2 m photograph repeated six times along it. That is the owner's "reduces the effect but does not sufficiently solve
it".

Two things were built and measured.

**The lattice** (`antiTile.mode: 'hex'`; Mikkelsen's hex tiling). Every material is read on a lattice of triangles
0.78 of its own repeat across. Each lattice point reads the photograph shifted by its own random offset and turned by
its own small angle; inside a triangle the three readings meet along the grain (the higher-standing one wins within a
narrow band: no cross-fade blur). Where a texel is smaller than a pixel that choice gives way to the lattice's smooth
shares, with the contrast three averaged readings lose given back about the material's mean (Heitz and Neyret's
variance-preserving blend): the first version chose at every distance, and trodden earth was salt and pepper from 8 m.
Gradients are explicit (`textureGrad`), so the mip level is the ground's. The lattice is laid in world space in each
material's own repeats: it is the same on both sides of a terrain tile's edge, at every level of the quadtree. The
paving is read whole; strata and wind ripples are shifted, never turned.

**Fine patches** (`antiTile.mode: 'patch'`, `noise: 5`, `levels: 4`). The same patch scheme with patches about one
photograph across: 5 m of noise in 4 bands, where 0.28 had 13 m in 8. No stretch longer than a repeat or two reads the
same photograph.

The benchmark, on identical frames at 1170 x 540 (the whole frame drawn to its last pixel on the software renderer;
relative only):

| Mode | Ta-Wahi beach | Po-Wahi | Ga-Wahi meadow | Mount Ihu slope |
|---|---|---|---|---|
| No anti-tiling | 1,048 ms (76%) | 590 ms (89%) | 781 ms (74%) | 670 ms (87%) |
| Fine patches (shipped) | 1,383 ms (100%) | 666 ms (100%) | 1,049 ms (100%) | 772 ms (100%) |
| Hex lattice | 2,224 ms (161%) | 1,302 ms (195%) | 1,451 ms (138%) | 1,188 ms (154%) |

(Measured on the 0.29.0 build of each mode; 0.29.1 does not touch the terrain shader.)

The lattice reads every ground texture three times where patches read it once or twice, and it shows: 40-95% more
frame time. In the comparison pictures (`geology/anti/`: the same four cameras in each mode) the ground looks the same
in both: no repeat is visible in either.

**The game ships fine patches.** The lattice stays in the code, tested, and is one word away
(`CONFIG.matanui.terrain.antiTile.mode: 'hex'`). On the phone it is worth trying where there is frame time to spare:
it is the stronger method on paper, and the software renderer overstates what texture reads cost a GPU. The
specification's own instruction decided it: "start lightweight and benchmark".

Not done by blurring: `PHOTO_EVEN`, the share of each scan's own broad light and shade that the bake removes, went
from 0.85 to 0.5. The scans keep more of themselves than in 0.28.1.

---

## 4. Grass

**The scanned grass geometry is not in the game.** `grass_medium_01` and `grass_medium_02` hold 28 clumps of 24,730
and 7,842 triangles. `tools/envassets/cover_kit.py` stands those clumps together and photographs them from the side in
Blender into **eight cards** (two meadow, two lush, one seeding, one sparse, two dry in the sets' own dry colours) of
256 x 128 px, 1.0 x 0.5 m each. They share one 1024 px atlas with the ferns: `cover.webp`, 238 KB.

Two things make a card read as grass at the game's camera:

- **A card is a tuft, not its blades.** The fighter is 9.5 m ahead of the camera and the screen 1170 px wide: a scanned
  blade is narrower than a pixel from 7 m on, and a cut-out of sub-pixel blades is speckle. So the body of each clump
  is closed where its blades stand thick, in their own colour averaged and darkened; only the tips stay single blades.
- **The cards are the island's colour, not the scan's.** The scans are half as bright as the ground they stand on in
  the game. Each card is brought to a mean a little deeper than the ground's own palette, and in the shader a tuft
  takes the colour of the ground under it at its foot and more of it far off. Where the grass gives out, the ground it
  stood on is the same colour.

How it is drawn (`src/js/world/groundCover.js`, `groundCoverData.js`):

| | |
|---|---|
| A tuft | 3 crossed cards (6 triangles), alpha cut-out, no blending and no sorting |
| Instancing | one instanced draw for each 24 m patch of ground: per tuft its place, size, turn, card and distances |
| Placement | a lattice of 0.72 m, each point moved by its own numbers; a tuft where its number falls under the grass mask there, times what its ground lets grow. The same place has the same tufts on every visit |
| Variation | 8 cards; size 0.8-1.3; any turn; a tone per tuft (0.82-1.12) and a little warmer or cooler; dry cards by the dry mask; seeding grass in drifts of 9 m; sparse cards where the mask is thin |
| Density with distance | all tufts to 11 m, half at 26 m, a fifth at 40 m, none at 56 m. Each tuft has its own distance and sinks into the ground over its last 5 m: nothing pops. Far tufts are drawn up to 30% wider, so fewer cover as much |
| Wind | in the vertex shader: a slow wave travelling over the ground and each plant's own sway on it. No per-instance work on the CPU |
| Light | lit as the ground it stands on, from either side; the sun's shadow map read once a vertex, at the foot |
| Collision | none |
| Making a patch | at most 1.2 ms a frame, nearest first; kept until 1.3 x its reach away |

The old grass and fern props are retired: 75,092 props in 0.28.1, 34,168 now (the rocks, trees, bushes, flax, moss,
logs and litter as before; their counts by kind are in `06_scatter.py`'s log).

---

## 5. Ferns

`fern_02` has four plants of 784 to 2,384 triangles. Each is in the game three ways:

| | Triangles | Drawn |
|---|---|---|
| Near mesh | 299-519 (collapsed in Blender from the source) | to 12 m |
| Middle mesh | 89-140 | 12-40 m |
| Card | 6 (the plant photographed from the side) | 40-64 m |

The fronds stay recognisable: the meshes are the scan's own fronds with its own leaf picture, and the levels cross
over in a dither 5 m wide. The meshes are instanced, one draw for each model and level (8 at most), filled with the
ferns the camera can face (62° to either side of its heading, and all within 9 m), again every 4 m it moves. A fern's
normals are bent toward the sky so that it is lit as the ground it covers. Scale 0.9-1.75, most near the least. No
collider: a fern stops nobody and hides nothing a fighter needs to see.

---

## 6. Where things grow, and what the ground is

The masks are made offline (`tools/matanui/06_scatter.py`, "the ground cover") and shipped as `cover.bin`: three
channels (grass, how dry, ferns) on a 6 m grid, 1.2 MB before compression.

**Grass** by biome, moisture, height, slope and water: thick on Ga-Wahi's damp ground and thinner on its dry crests;
in Le-Wahi's glades and thinly under its canopy; dry tufts in Po-Wahi, on Onu-Wahi's surface and the alpine ground
under the snow line; clearings at two scales break every meadow. **None** on lava ground, in water, on the wet beach,
on snow, on rock, on paving, in caves, or within 2.5 m of anything built.

**Ferns:** thick through Le-Wahi's wood (its ways kept clear) and round Kini-Nui; in belts along shaded fresh water
in the green regions (the Hura-Mafa, Lake Naho, Naho Falls and Bay); at Ga-Wahi's forest edges; here and there on the
mountain's shaded foothills and by cave mouths; more about tree trunks and rocks than between them. **None** in
Ko-Wahi's snow, Po-Wahi, Ta-Wahi, within 40 m of lava, or in water.

What the masks hold (`06_scatter.py`'s log): grass over 35.0% of the land (mean 0.12), ferns over 16.7% (mean 0.074).

| Region | Mean grass | Share of it dry | Mean ferns |
|---|---|---|---|
| Ga-Wahi | 0.35 | 0.19 | 0.056 |
| Le-Wahi | 0.19 | 0.01 | 0.225 |
| Onu-Wahi (surface) | 0.10 | 0.85 | 0 |
| Ko-Wahi (below the snow) | 0.05 | 0.59 | 0 |
| Ta-Wahi | 0.04 | 0.84 | 0 |
| Po-Wahi | 0.04 | 0.98 | 0 |

`tests/unit/world/cover-island.test.mjs` holds the shipped island to these rules: no fern mask in Ko-Wahi's own
country, Po-Wahi, Ta-Wahi or the sea; ferns thick in Le-Wahi's wood and present by Ga-Wahi's river and Naho's falls;
every fern and tuft on ground that grows it (never in water, on rock, snow, ash or paving); Ga-Wahi's grass thick but
not a carpet; dry tufts where the land is dry; the same plants on every visit. `ground-cover.test.mjs` holds the
runtime to them (density with distance, each tuft's own distance, fern levels, the adaptive quality).

The game then asks the ground itself at each plant's own place: its material must let it grow, its slope be under
0.85, and no water or lava may stand over its foot. That last check is there because of a bug found by the island-wide
test: the masks are 6 m cells and a stream is narrower, and a fern stood in a stream by Le-Koro.

**The materials by biome** were kept as 0.28 set them (rock by geology, each region its own) and added to:

- Ga-Wahi is a mosaic (damp meadow, thinner grass, trodden ways along its routes, stony crests, cobbles by the river)
  instead of one green.
- Le-Wahi has leaf litter under its canopy and trodden ways.
- The upper beaches are coast sand; the wet sand below them is as it was.
- Mount Ihu's scree is the new scree, with talus among it.
- The Charred Forest's floor is the burnt ground at its true size.
- Ice crystals stand only on cold ground at their own place: with the rocks moved, two of 210 had been drawn from a
  cold cell's share onto grass and moss beside it (`tests/unit/world/terrain-placement.test.mjs` caught it).

---

## 7. Medium and long distance

The ground is three layers, as 0.28 built them, each now knowing about the vegetation:

| Layer | What | To |
|---|---|---|
| Micro | the photographs, each at its true size | fading between 100 and 170 m |
| Medium | aerial forms of 2-60 m (rock, grassland, sand, snow), read at two scales | the horizon |
| Macro | the island-wide colour map, one pixel a 3 m cell (`surface.png`) | the horizon |

- **The macro map carries the cover.** Where the grass mask is thick the far colour is a little deeper and greener;
  where ferns grow, darker. From Mount Ihu, Ga-Wahi's meadows and Le-Wahi's undergrowth are where they are on the
  ground, not a noise.
- **Grass and ferns hand over to it.** A tuft takes more of the ground's far colour with distance and is gone at 56 m;
  the ground it stood on is that colour.
- Soil, rock, snow and their transitions far off are the materials' own mean colours under the place's tint, as in
  0.28.

---

## 8. Detail distances

The existing systems are kept: the props' five representations with dithered cross-fades, the rings, the view wedge,
the impostors of the villages, the terrain's quadtree with its hysteresis. A thing's distances are by its size on the
screen (metres of distance per metre of its span, between a least and a most), not fixed. All of it is in
`CONFIG.matanui` and read at load.

| | The specification's target | 0.28.1 | 0.29.1 | Where |
|---|---|---|---|---|
| Ground materials | 100-150 m | fade 100-170 m | the same | `terrain.look.detail` |
| Large rocks | 100-150 m | instanced to 80-240 m (20 m per m of span), then the merged ring to 220 m and beyond | the same rule; a rooted rock's span is what shows of it (section 9) | `props.detail.rock`, `props.rootSpan` |
| Trees | 80-120 m | instanced to 90-120 m, then the merged rings | the same | `props.detail.tree` |
| Small props | 60-80 m | instanced to 60-240 m (6 m per m of span) | the same | `props.detail.near` |
| Buildings and landmarks | 150-200 m | full to 220 m, middle level to 560 m | the same | `structures` |
| Grass | 25-40 m | props of 0.3-0.6 m, gone at 15-30 m | all to 11 m, half at 26 m, a fifth at 40 m, none at 56 m | `cover.grass.keep` |
| Ferns | 40-60 m | props, gone at 25-40 m | meshes to 40 m, cards to 64 m | `cover.fern.reach` |

The rocks', trees' and buildings' distances already met the targets after 0.28 and were not raised: the heaviest
camera was already at the triangle ceiling before this pass (section 9). Hysteresis: a patch of cover is made at its
reach and let go at 1.3 x it; the ferns' meshes are filled again only after 4 m of movement or a turn of 25°; the
props' and the terrain's are 0.28's.

---

## 9. Performance and the rendering budget

### Measured before anything was allocated

`tools/matanui/budget.cjs` (new) draws a frame whole, then without the sun's shadow pass, then with each kind of
thing hidden in turn: what a kind costs is what the frame loses without it.

Not re-measured for 0.29.1: the run was stopped before it finished. `node tools/matanui/budget.cjs` gives the
split by kind of thing; the per-camera counts below are 0.29.1's.

### What changed, at fixed cameras

`production/qa/evidence/env-overhaul/geology/compare/numbers.md`: the 21 fixed cameras, 0.28.1 (`dist-281`) and
0.29.1, each after 60 s of settling at 1170 x 540. Counts are exact for the frame; times are not compared.

| Camera | Triangles 0.28.1 | 0.29.1 | Change | Draw calls 0.28.1 | 0.29.1 |
|---|---|---|---|---|---|
| `g-charred-floor` | 384,269 | 378,974 | -1.4% | 134 | 132 |
| `g-ga-grass-near` | 395,417 | 427,751 | +8.2% | 208 | 225 |
| `g-ga-meadow` | 415,129 | 452,455 | +9.0% | 217 | 233 |
| `g-hura-bank` | 353,287 | 373,888 | +5.8% | 174 | 182 |
| `g-ihu-panorama-po` | 551,526 | 519,312 | -5.8% | 173 | 173 |
| `g-ihu-rocks-down` | 633,408 | 574,926 | -9.2% | 186 | 189 |
| `g-ihu-rocks-side` | 682,956 | 651,998 | -4.5% | 167 | 163 |
| `g-ihu-rocks-up` | 847,902 | 767,803 | -9.4% | 212 | 205 |
| `g-le-floor` | 802,297 | 860,736 | +7.3% | 250 | 271 |
| `g-le-undergrowth` | 1,067,443 | 1,087,712 | +1.9% | 302 | 314 |
| `g-naho-shore` | 449,029 | 448,560 | -0.1% | 228 | 235 |
| `g-rock-contact-a` | 801,817 | 731,513 | -8.8% | 199 | 187 |
| `g-rock-contact-b` | 830,347 | 753,603 | -9.2% | 189 | 186 |
| `g-slope-down` | 728,072 | 658,292 | -9.6% | 192 | 186 |
| `g-slope-up` | 667,499 | 607,342 | -9.0% | 137 | 136 |
| `t-ga-grass` | 400,091 | 431,608 | +7.9% | 202 | 216 |
| `t-hura-river` | 394,376 | 432,442 | +9.7% | 176 | 187 |
| `t-ihu-summit-down` | 642,412 | 610,023 | -5.0% | 232 | 225 |
| `t-ihu-summit-ga` | 599,344 | 579,320 | -3.3% | 202 | 201 |
| `t-ihu-summit-le` | 631,719 | 594,601 | -5.9% | 224 | 214 |
| `t-ta-beach` | 490,935 | 480,467 | -2.1% | 230 | 230 |

- **Rocks and slopes draw 3-10% less** (`g-ihu-*`, `g-rock-contact-*`, `g-slope-*`, the summit cameras): about 6% fewer
  rocks stand on the regenerated island (the collision audit checks 8,872 placed rocks and giants, 9,451 in 0.28.1; a
  cliff stands only where its roots are in the hill), and the old grass and fern props are gone.
- **The grass country draws 6-10% more** (`g-ga-*`, `t-ga-grass`, `t-hura-river`, `g-hura-bank`, `g-le-floor`): the
  cover, a little more than the 40,000 grass and fern props it replaced. Draw calls there rise by 8-21.
- **Over all 21 cameras, 2.7% fewer triangles.**
- **The busiest camera** is `g-le-undergrowth`: 1,087,712 triangles and 314 draw calls (0.28.1: 1,067,443 / 302;
  0.29.0: 1,129,919 / 316). That is 3.6% over the 1.05 M triangle ceiling and 3.3% over its 304 draw calls, within
  "a few percent", and 1.9% over 0.28.1 (below, "A size that counted the roots").
- **Programs** up to 90 (88); **textures** the scene holds 166.6 MB (157.3 MB): the seven new grounds and the cover's atlas.

### The same twelve scenes as 0.28.1's report

Not re-measured for 0.29.1: the run was stopped before it finished. The 21 fixed cameras above are the comparison
with 0.28.1; `node tools/matanui/perfscenes.cjs --run` repeats the twelve scenes.

### Where the budget went

- **Near (0-40 m):** the grass and the ferns' meshes are new here, paid for by retiring 40,000 grass and fern props
  that were drawn to 15-40 m.
- **Medium (40-150 m):** ferns as 6-triangle cards to 64 m; rocks, trees and the ground's photographs as 0.28.
- **Far (150 m on):** nothing added to draw. The far colour knows the cover; the medium layer and the merged rings
  are 0.28's.
- **Waste removed:** a fern beyond 12 m is 89-140 triangles instead of its near mesh; forest floors grow a third of the
  tufts first planned there; patches are 24 m instead of 16 m (fewer draw calls); the cover casts no shadows and
  blends nothing. And, in 0.29.1, distant cliffs drawn for roots nobody can see (below).

### A size that counted the roots (0.29.1)

0.29.0's busiest fixed camera, `g-le-undergrowth` (Le-Wahi's forest floor), drew 1.13 M triangles: 7.6% over the
1.05 M ceiling AGENTS.md sets for the phone (`le-dense-new` of 0.26.4, which the S24 ran at 50-60 FPS), where 0.28.1
was 1.6% over. The same place and camera, split by kind on both builds and on the fix (triangles a frame, the sun's
shadow pass included; draw calls after the slash; `kindsplit.cjs`, a scratch probe that hides one kind at a time):

| | 0.28.1 | 0.29.0 | 0.29.1 |
|---|---|---|---|
| Whole frame | 1,060,531 / 299 | 1,123,007 / 313 | **1,080,800 / 311** |
| Terrain, water, villages | 188,564 / 100 | 188,564 / 100 | 188,564 / 100 |
| Grass and ferns (new) | - | 50,459 / 26 | 50,459 / 26 |
| Props near, instanced (0.28.1: with its 40,000 grass and fern props) | 531,073 / 73 | 519,895 / 61 | 514,123 / 60 |
| Merged mid ring | 212,733 / 48 | 204,751 / 47 | 206,137 / 47 |
| Merged far ring | 18,718 / 28 | 17,150 / 28 | 17,100 / 28 |
| Merged horizon ring (distant rocks, lone trees) | 86,212 / 32 | **114,101 / 32** | **81,666 / 31** |

The cover was the visible suspect and is not the cause: of its 50 K triangles, the ferns' meshes are 41 K (40 near
meshes of 299-519 triangles, 228 middle meshes of 89-140) and the grass 9 K; drawing the ferns' meshes to 8 and 24 m
instead of 12 and 40 m saved 15 K and ferns would have been cards from 8 m. The excess was in the **horizon ring**:
+28 K triangles of rocks kilometres away. A rock's span (`propsData.js modelExtent`) decides how far it is drawn
(about 40 m per m of span for a scanned cliff) and whether the horizon takes its 60-face level or keeps its 200-face
one, and it was measured over every point of the rock's finest level - the roots included. Rooted, `cliff_mount_a`
measured 25.6 m across instead of 11.2 m, the coast cliffs up to 35% more: they were kept on screen further, at finer
levels, for roots that lie in the ground.

**The fix:** the span counts what shows. Points the kit bent more than three quarters of the way into their roots, and
the closures, are left out of it (`_ROOT`; `CONFIG.matanui.props.rootSpan: 0.75`); the rock's height and reach, which
cull it and decide what it shades, still hold every point. Against 0.28.1's kit, the median scanned rock measures its
size to the percent, the cliffs -6% to +3% (`cliff_mount_a` +17%), boulders, shelves and stumps 5-18% less (the small
ones sit at the minimum distances anyway). Collision, traversal and the meshes are untouched: nothing but the draw
distances and levels reads the span. Regression test: `props.test.mjs` ("a rock's span is what shows of it"), seen
failing first.

The probe now reads 1.08 M triangles; the fixed camera, after its longer settle, 1,087,712 and 314 draw calls:
**+3.6% over the ceiling** ("a few percent"), +1.9% over 0.28.1, with the grass and ferns whole.

### The adaptive quality

`CONFIG.matanui.quality`; `groundCoverData.js adaptQuality`. The island follows its real frame time, smoothed over
2.5 s.

| | |
|---|---|
| Target | 16.67 ms. Quality returns while the frame time stays under 18.5 ms, by 3% a second |
| Limit | 33.33 ms sustained. Quality falls while the frame time stays over 33.3 ms, by 6% a second, to no less than 55% |
| Between the two | it holds: no hunting |
| What it scales | distances inside shaders only: the cover's reach (x quality) and the distance to which the ground keeps its photographs (x 0.7 at the lowest) |
| What that looks like | tufts and ferns sink into the ground a few metres nearer, over seconds. Nothing is rebuilt and nothing pops |
| A single long frame | changes nothing |
| In a test or a capture | off: quality stays full, so a picture does not depend on the machine |
| On the phone | the PERF overlay shows it (`Q 100%`) |

It does not change the lattice or patch mode, the shadow map, the resolution or the props' distances: those are
settings (Limitations lists them in the order to lower).

---

## 10. What was not changed

The island's size and coast, Mount Ihu's height and position (642.4 m at its summit), the villages' places and
footprints and their architecture, the characters and their dimensions (Toaku 3.6 m, Dreadnought 5.2 m), combat,
animations, the traversal's mechanics and values, the camera, the water and lava animations, the map. No file of
theirs changed but `main.js` (the cover's atlas is loaded, the island is told the frame's real time, a test hook for
the renderer) and `perfOverlay.js` (the quality on its second line). `04_check.py`: every route's length, heights and
steepest step as before. No permanent climbing route was added. Toaku, Super Tahu and Dreadnought: section 12.

---

## 11. Before and after

`production/qa/evidence/env-overhaul/geology/compare/`: 0.28.1 above 0.29.1 at the same camera, hour and resolution
(`tools/matanui/envshots.cjs --only=...`, `envcompare.py`), and `numbers.md`.

Each sheet was looked at whole and side by side with 0.29.0's picture at the same camera: 0.29.1 changes no picture
that can be told apart from 0.29.0's (the distant cliffs it draws at a coarser level are the same shapes at that
distance).

| Camera | What changed, 0.28.1 to 0.29.1 |
|---|---|
| `g-charred-floor` | the burnt ground at its true 1 m: finer grain, no larger blotches repeating; the trees as they were |
| `g-ga-grass-near` | the river bank's 3D tufts and shrubs are fewer: the cards stand there, low and pale at 10-30 m, and read less than the old props did from this camera |
| `g-ga-meadow` | a trodden way of bare earth crosses the meadow in front of the fighter; the flax and the tree as they were |
| `g-hura-bank` | tall grass cards round the fighter's feet where 0.28.1 had a lawn and scattered shrubs |
| `g-ihu-panorama-po` | the same mountain; its rocks sit in the scree, none on a plinth |
| `g-ihu-rocks-down` | the rock lip in front of the fighter is rounded where it had a sheer cut; Ga-Wahi below is several greens, not one |
| `g-ihu-rocks-side` | the new scree (rocks_ground_06) at its 3 m; the outcrops at the top left turn down into it |
| `g-ihu-rocks-up` | the slabs on the snow are whole rocks turning into it; one more slab stands to the right, and the ice crystal by it is gone (the rocks moved) |
| `g-le-floor` | leaf litter under the canopy where the floor was one dark green; small ferns between the trunks |
| `g-le-undergrowth` | brown leaf litter instead of 0.28.1's bright moss green, with the fern meshes scattered over it: darker and browner than before, as a forest floor under a closed canopy is |
| `g-naho-shore` | as before: sand, water and the falls are untouched |
| `g-rock-contact-a`, `-b` | the rock under the fighter's feet curves down into the ground; a boulder beside him in 0.28.1 now stands elsewhere |
| `g-slope-down` | a slab on the snow slope ahead turns into it; the coast cliff on the left is the same rock, set back |
| `g-slope-up` | the same slope and rocks |
| `t-ga-grass` | fewer dark shrubs on the meadow; the grass cards are faint at this distance; the meadow's ground varies in tone |
| `t-hura-river` | fewer dark shrubs; bare patches and trodden ground among the grass |
| `t-ihu-summit-ga`, `-le`, `-down` | the summit's boulders sit in the snow and scree; the far view is 0.28.1's at this size |
| `t-ta-beach` | coast sand with its ripples on the upper beach; the scattered black rocks are fewer and lower |

What the pictures show less well than the game: grass cards are made to be seen near the fighter and moving in the
wind, and in several of the fixed pictures they show faint. `geology/cover/` holds the same frames with and without
the cover: Ga-Wahi's meadow from the game's own camera behind Toaku (`meadow.jpg`), where the tufts read clearly round
him and thin out with distance, and Le-Wahi's undergrowth at the `g-le-undergrowth` camera (`le-undergrowth.jpg`).

---

## 12. Validation

### Unit tests

889 tests pass on 0.29.1 (`npm test`), 30 more than 0.28.1's 859. The pass's own:

| File | What it holds | On 0.28.1 |
|---|---|---|
| `tests/unit/world/scan-rocks-closed.test.mjs` (from 0.27, unchanged) | every level of every rock model is a closed solid | passes on both: the roots kept every closure closed |
| `tests/unit/world/rock-integration.test.mjs` (rewritten) | every scanned rock's roots lie in the ground: no closure and no deep root stands over it (cliffs, shelves, boulders); no cliff sunk by more than half its height | cannot run: 0.28.1's kit has no roots to measure. On the first rooted island it failed: 435 of 7,302 rocks showed their roots |
| `tests/unit/world/props.test.mjs` (1 new, 0.29.1) | a rock's span is what shows of it: points bent more than `rootSpan` into their roots, and closures, do not count | failed first on 0.29.0's code (span 24 where 4 shows) |
| `tests/unit/traversal/network.test.mjs` (unchanged) | every surveyed climb passes for all three fighters | failed on the regenerated island at `ta_c08` until the survey tried a face a step along |
| `tests/unit/world/cover-island.test.mjs` (8) | the shipped masks: no ferns in Ko-Wahi's country, Po-Wahi, Ta-Wahi or the sea; ferns in Le-Wahi's wood and by fresh water; every plant on ground that grows it; Ga-Wahi's grass not a carpet; dry tufts where the land is dry; the same plants on every visit; the kit as the config names it | cannot run: the cover is new |
| `tests/unit/world/ground-cover.test.mjs` (13) | the runtime: density with distance, each tuft's own distance, patches that never share a tuft, nothing on water, rock or a steep face, fern levels and facing, the adaptive quality's drift, what grows on each ground | cannot run: the functions are new |
| `tests/unit/world/terrain-lattice.test.mjs` (8) | the patch default; the lattice's shares (each 0..1, summing to 1, continuous across triangle edges, a function of the place alone); the shader's three readings with their own gradients and the paving's plain path | cannot run: the functions are new |
| `tests/unit/world/terrain-placement.test.mjs` | (0.28's) ice crystals only on cold ground | caught two crystals drawn onto grass by the moved rocks, during this pass |

### The island's checks

| Check | Result |
|---|---|
| `04_check.py`: the routes (length, heights, steepest 10 m) | every route as before |
| `04_check.py`: reached on foot from the start | 95.2% of the land, 97.4% of the ground a body can stand on |
| `walkcheck.mjs --strict`: every village and landmark, walked into and out of by five body sizes (a villager to Dreadnought), every climb and stair | passes (exit 0): every body arrives, and of 72 directions out none leaves but by the way out |
| `traversecheck.mjs --write`: the climbs and vault obstacles for the three fighters | 56 climbs, all pass for all three; 31 vault obstacles (32), all three get over each; 5 places without a climb |
| `rootcheck.mjs`: deep roots and closures over the ground | 10 of 7,238 rocks, 0.05% of the points (section 1) |
| `collisionaudit.mjs --props --placed --strict`: what stops a body against what is drawn | run on both builds' code and data. The villages and landmarks: the same 10 places where a body is stopped with nothing drawn as 0.28.1 (Ga-Koro 1, Le-Koro 4, Kini-Nui 3, the Onu-Koro gate 2), none new. Models on level ground: 33 stand off their model somewhere at some size (36), none newly; the coast shelf and two coast rocks no longer do. Placed rocks and giants with samples standing off more than 0.35 m from what is drawn: 3.04% (2.95%). The cliffs' share rose (Mount Ihu's cliff 4.1% to 9.1%, five coast cliffs by 2-5 points) and the shelves' and coast boulders' fell (a shelf 14.5% to 3.7%, a boulder 15.7% to 5.2%); the widest gap is the same place as 0.28.1's, 0.86 m (0.83) (Limitations, 11) |

### In the game, the three fighters

`tests/integration/traversal/locations.spec.cjs` drives each fighter through 42 checks in the built game: every
region's climbs (approach, climb, sideways, the top), a vault obstacle in each region, the swims and dives, the lava,
the villages' entries, the debug route list, and no error on the page. All 42 pass for each of the three: Toaku 42/42, Super Tahu 42/42, Dreadnought 42/42 (exit 0 each; `geology/locations.md`).

These ran on 0.29.0's web build. 0.29.1 changes how far rocks are drawn and at what level, and nothing a fighter
touches: a rock's collision, seat and mesh are made from its kit, not from its span (`modelExtent`'s span is read only
by the props' rendering distances, `edgesOf` and `nearMost`).

### Looked at in the game

- **Cliff brows** (`geology/rocks/brow-mount.jpg`, `brow-coast.jpg`): the kit's preview shows a little back face at the
  corners of cliff brows (Limitations, 6). Close up in the game, Mount Ihu's cliff and a coast cliff are whole rounded
  rock at the brow, with no gap.
- **Sea-cliff streaks** (`geology/rocks/cb-sea-281-vs-290.jpg`): the vertical streaks on a sheer sea cliff seen from
  the sea are the same in 0.28.1 and 0.29.0 (Limitations, 10).
- **The 21 fixed cameras** (section 11), each looked at side by side with 0.28.1.
- **The cover, with and without** (`geology/cover/meadow.jpg`, `le-undergrowth.jpg`): the same frame drawn with the
  grass and ferns and without them, in Ga-Wahi's meadow and Le-Wahi's undergrowth. The tufts stand round the fighter
  and thin out with distance; the ferns sit in the forest's shade. A fighter's shadow reads weaker in thick grass
  (Limitations, 12).

---

## Limitations, and what to check on the phone

1. **No phone was measured.** The adaptive quality, the cover's distances and the ground's photograph distance are the
   levers if the S24 runs under 60 FPS. In this order, all in `CONFIG.matanui`: `quality.min` (lets the adaptive quality
   go lower than 55%), `cover.grass.keep` and `cover.fern.reach` (the cover's distances), `terrain.look.detail` (the
   photographs' fade), `props.detail` (rocks, trees, small props), the shadow map's size.
2. **Hex tiling is not the default** (section 3). It is one word away and worth a try on the phone where there is frame
   time to spare.
3. **GPU texture compression was not done** (section 2): it cannot be verified here, and memory was not the limit.
4. **Material borders where a split claim meets a single one.** Ga-Wahi's grass and Le-Wahi's floor are now several
   grounds each, and where they meet another region's single ground, that ground can win a cell it shared before:
   grass became `ash` on 923 cells in Ga-Wahi and 305 in Ta-Wahi (around x 400-600, z -100, where the two regions
   overlap), and `sand_dune`, `alpine_soil` or `basalt` on about 2,800 more. About 3,700 cells in all, 0.7% of the
   land, all in transition zones, all of them grounds that belong to one of the two neighbours. The fix is for the split
   claims to vote as one in `02_surface.py`, which re-makes the whole island; it was not re-made for this.
5. **A few roots show** (section 1): ten rocks of 7,238, the worst a coast cliff's foot hanging over Ko-Wahi's 95 m sea
   precipice. Seen in the game it is rock, not a cap or a cut.
6. **Cliff brows fold.** Where a cliff's top turns back into its hill, the bent band can lie over itself at the brow's
   corners (1-3.5% of a cliff seen from in front and above, in the kit's preview). The game draws front faces only, so
   what shows there is the rock behind the fold. A smoother bend at the corners belongs to the next pass over the kit.
7. **The rocks' textures are as they were.** A root's band is the scan's texture stretched along the bend: the last
   metre of a cliff's free end is blurrier than its face.
8. **The survey's climbs moved.** Four natural climbs moved (up to 23 m) because the survey now tries a face again a
   step along it; their ids are the same, and `ROUTES.md` lists their new places.
9. **Pushing on past a summit** (from 0.27): 16 of 1,155 tries slide back over a rock's brink. Unchanged.
10. **The vertical streaks on sheer sea cliffs** seen from the sea below are the far colour map, laid from above, on a
    face it barely covers. Unchanged from 0.28.1 (`geology/rocks/cb-sea-281-vs-290.jpg`: 0.28.1 above, 0.29.0 below).
11. **A cliff's collider on a slope.** A rock's solid is fitted to its drawn mesh at a body's height over level ground.
    Placed on a slope, a body meets the rock at another height, where a rooted cliff's sides, now turning back into
    the hill, are narrower: around the cliffs more of the solid stands over 0.35 m off what is drawn (Mount Ihu's
    cliff 9.1% of samples, 4.1% in 0.28.1; all placed rocks 3.04%, 2.95%), while the shelves and coast boulders
    improved. The widest gap is 0.86 m, at the same cliff as 0.28.1's 0.83 m. The fit can be made at more than one
    height (`solids.py` already does it for the villages' trunks); that re-makes the island, and was not done here.
12. **A fighter's shadow reads weaker in thick grass.** In the meadow with a low sun (`geology/cover/meadow.jpg`) the
    ground under Toaku's shadow is 7% darker than the grass around it, against 25% with the grass hidden. Each tuft
    is shaded by one reading of the shadow map at its foot. The tufts rooted in the shadow do darken (the patch at
    his feet), but a low sun's shadow is a thin strip, and tufts rooted just in front of it stand in the sun and cover
    it. Reading the shadow per pixel on the cards would fix it, at one more texture read per grass pixel.

---

## How to regenerate

```
python3 -I tools/envassets/fetch.py                       # the CC0 sources into tools/envassets/cache (git-ignored)
python3 -I tools/envassets/cover_kit.py                   # cover.webp, cover.glb, cover.json (Blender)
blender -b --factory-startup --python tools/envassets/scan_rocks.py -- --stage assemble    # the rock kit, with roots
for s in 02_surface 09_structures 06_scatter 08_chart 04_check 05_textures 03_export; do python3 tools/matanui/$s.py; done
node tools/matanui/walkcheck.mjs --strict && node tools/matanui/traversecheck.mjs --write && node tools/matanui/rootcheck.mjs
npm run build:web && npm test
```
