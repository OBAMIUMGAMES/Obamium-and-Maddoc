# Imported villages: the pipeline

A village modelled on its own (a GLB from Blender, Codex or anywhere else) becomes a playable part of Mata Nui by
these tools. The new Ta-Koro (`ta_koro.json`, the owner's `TA_KORO_COMPLETE.glb`) is the first; the other five Koro
are meant to go the same way. Everything a village needs is in its configuration (`tools/villages/<id>.json`): the
tools hold no village's numbers.

The log of the Ta-Koro work, its decisions and its measurements: `production/ta-koro-overhaul/TAKORO-CHECKPOINT.md`.

## The steps, in order

```
node tools/villages/import.mjs tools/villages/<id>.json          # 1. source GLB -> assets/world/villages/<id>/ (~15 s)
node tools/villages/textures.mjs tools/villages/<id>.json        # 2. its texture layers (only when they change)
cd tools/matanui && python3 01_terrain.py && python3 02_surface.py && python3 09_structures.py \
  && python3 06_scatter.py && python3 08_chart.py && python3 04_check.py && python3 03_export.py \
  && node walkcheck.mjs --strict && python3 07_travel.py         # 3. the island round it (~12 min)
python3 tools/matanui/04_check.py --strict                       #    its checks as a gate (lava falls, the Lake of Fire's wall)
node tools/villages/import.mjs tools/villages/<id>.json          # 4. again: its collision rests on the new ground
node tools/matanui/10_compress.mjs                               # 5. the GPU pack (ASTC) when the textures changed
node tools/villages/walk.mjs tools/villages/<id>.json --body=toaku   # 6. the walk audit, each body (~50 s each)
node tools/build-web.mjs                                         # 7. the game
node tools/villages/shots.cjs <out-dir> [--hour=19] [--again=0.6]    # 8. pictures in the built game
```

Step 1 writes `footprint.json`, which step 3's terrain reads; step 3 rewrites the island's ground, which step 4's
collision reads (a column's lowest solid rests on it). Do not build (step 7) while step 3 runs: it rewrites
`assets/world/matanui/`.

To add a village: write `tools/villages/<id>.json` (copy `ta_koro.json`'s sections), add `<id>` to
`CONFIG.matanui.villages.list` (`src/js/config.js`), run the steps. Nothing registers the site with the island's
terrain: step 3 finds every pack's `footprint.json` by itself (`tools/matanui/world.py` `village_footprints()`, used by
`01_terrain.py` `village_ground`). A fast travel destination is one entry in `CONFIG.matanui.travel`
(design/mata-nui/FAST_TRAVEL.md).

## The configuration

| Section | What it says |
|---|---|
| `source`, `out` | the GLB, the pack's directory |
| `place` | where the model's frame stands in the world: `at` [x, z], `y`, `yaw` (rad about +y). The village is never scaled: 1 unit = 1 m |
| `edits` | what the source gets wrong, put right before anything is made of it ("Edits") |
| `classes`, `materialClasses` | what each part is (by node name, else by material): drawn (`rock`, `arch`, `brazier`, `prop`, `banner`), an emitter (`flame`, `ember`, `smoke`), a lava fall (`lavafall`), or `skip` (the source's stand-ins for a world the game has: its lava lake, its skyline) |
| `layerNames`, `layers` | the texture layers and which material draws with which |
| `solid` | which classes are solid, which climbable |
| `rocks` | the natural rock reshaped ("Rocks") |
| `lavafalls` | the lava falls made finer and thick ("Lava falls") |
| `cell`, `lod` | the cells (m) the drawn pieces are cut into, and their levels of detail |
| `collision` | the height grids ("Collision") |
| `textures` | the layers' pictures ("Textures") |
| `footprint`, `terrain` | the island's ground round it ("Terrain") |
| `walk` | the walk audit's start, lattice, expected places, bodies ("Walk audit") |
| `shots` | the pictures' cameras, in the model's frame |

Every number has a `why` beside it: the reason it is what it is.

## Edits

`lib/edits.mjs`. A part (by a pattern of its node name) moved, stretched about a point, or removed; or a box added in
each matched node's own frame (`add`: `part`, `box` [w, h, d] m, `at` its middle, `material` by name, `uv` repeats a
metre), moved, turned and sized with that node, as a new part "<node> · <part>" (one a node, however many primitives
it has). An edit that matches nothing, or adds in a material the source has not, stops the import: the source changed
under it. So does an added box thinner in plan than the collision's cell x √2 (its node's size counted): the
collision casts a point down every `collision.cell` m, and anything thinner is caught only here and there, a dotted
line a body walks through. Ta-Koro's: the bridgehead moved 10 m to meet the bridge's end; the two side stairs to the sanctum lengthened
from their heads (0.72 m a metre was a wall to the ground rules; 0.55 is walked); a barrel that stood inside a stair
removed; the 24 houses' Matoran-sized doorways (1.8 m wide, no Toa passes one, empty rooms behind) shut by a timber
leaf 0.44 m thick set in the middle of the 0.64 m wall: a doorway that looks like a way in must be one, so these look
shut (the first leaves, 0.12 m, let Tahu through; `walk.shut` checks it).

## Drawing

The drawn parts are cut into cells (`cell` m on the model's plan), each simplified to every level of detail
(meshoptimizer; `lod.levels` [share of triangles, distance]) and written to `village.glb` quantized
(KHR_mesh_quantization: int16 positions, int16 texture coordinates over +-`uvRange`, uint8 colours). A part longer
than `lod.cut` m (default: the cell) is cut along the cells' lines, its cut edges kept at every level; a shorter one
goes whole to the cell its middle is in. Each cell's box is written to `village.json` (`lo`, `hi`), and the game
(`src/js/world/village.js`) draws a cell at the level its distance to the nearest point of that box is worth (with
hysteresis; `cellDistance`), one material for all. Keep the cells small enough that their boxes are tight: Ta-Koro's
were 64 m, parts up to 64 m long went whole into them, and their spheres (up to 107 m round) put nearly the whole
village within level 0 and in view from anywhere in it; at 32 m the view and the shadow's square cull what they do not
see (the import's `cells` line gives the fullest cell; `CONFIG.perf.imports.budgets.village` holds the budgets, for
64 m cells). One material for all: Lambert, lit as the island's stone (sun, fill, the island's large shadows, the shadow map), its colour from the
texture layer its vertex colour's alpha names, at the layer's true size, its relief from the matching normal layer.
A part that glows (a window, coals) is its own light; the rock just over the lava takes the lava's light.

## Rocks

`lib/rocks.mjs` (tests: `tests/unit/villages/rocks.test.mjs`). A source's natural rock is often a few large flat
facets: a caldera buttress 84 m high in 161 triangles reads as a spike of shards. Each part named in `rocks.parts` is
welded (texture seams kept), refined (edges longer than `edge` m split, conforming), smoothed (Taubin: no shrinking),
given relief (strata, joints and roughness, in metres, along the rock's own up and across), and its normals made with
creases at its real edges. Points it must keep are held (`pin`: where it meets architecture, the bridge's deck, the
lava's surface; a buttress's crown is lowered by `crown`). The architecture's spikes are not rock and are not touched.
The texture is the Poly Haven scan `dark_rock` (charcoal basalt: no grout on natural rock), with a broad variation of
the same picture over it (no visible repeat).

## Lava falls

`lib/falls.mjs` (tests: `tests/unit/villages/falls.test.mjs`), drawn by `src/js/world/villageFx.js`. A source models
a fall as a strip of quads on its texture (u across, v down). Each is welded into that grid, cut `columns` across and
each source row into `rows`, bulged out the way it falls by `bulge` [share of its width, at most m] (its sides stay on
the rock: a thick sheet, not a flat card), and laid out in metres: across from its middle line, down its surface from
its lip. Its foot is where its surface crosses the lake's level (the source runs a fall on under the lake): the
length-weighted middle of the line it crosses on, and that line's length (`spread`).

In the game every fall takes the island's own lava fall look and clock (`src/js/world/water.js`: threads and sheets
of cooling rock drawn down it at the speed a parcel gathers as it falls), each at its own pace, with a surge running
down it now and then and its sides crusting over (`CONFIG.matanui.villages.fx.falls`). One opaque draw for all. A foot
every `fx.falls.foot` m along where each strikes the lake is given to the island's lava splash and steam
(`water.addLavaFeet`). The lava's damage is the island's: the falls are drawn, the lake below them burns.

## Emitters

The import records where the model's fires, embers and smoke are (`village.json` `emitters`: each one's bottom
middle, height, width and extent along x and z) and does not draw the source's flame meshes. The game
(`villageFx.js`) stands tongues of flame on each fire (one a `fx.flames.tongue` m of its width), cards turned to the
camera about the upright, outlined, torn and licked upward by noise, flickering and swaying each at its own pace; loops
embers up from the model's embers; and raises the island's soft smoke sprites from its smoke. All the fires are one
additive draw, made only while the viewer is within `fx.flames.reach` m; no lights, no shadows from flames. The
performance ladder (`effects`) trims the outer tongues and the embers first.

## Collision

`lib/columns.mjs`, `lib/holes.mjs`, `lib/ramps.mjs` (tests in `tests/unit/villages/`). A grid of columns
(`collision.cell` m) cast down through the solid parts: each column's solids from the faces it meets going down (a top
enters, an underside leaves). The lowest solid that reaches the ground becomes a mound (natural rock climbable, masonry
not); every solid with room under it becomes a grid deck (a top and a bottom: walked on, passed under where the head
room is, pushed off its sides). Faces a model leaves out because it takes them to be hidden (under a roof slab, on top
of a seat's block) are put back first (`closeHoles`). Each listed stair becomes a ramp (a 'path' deck through its
treads: walked, not pushed against). The ground rules themselves (`src/js/world/ground.js`: step 0.6 m, drop 0.9,
head room) are the island's and are not changed for a village.

Two mends after the columns are read, both reported by the import (where, how many, how high). An overhang lip (a
slab reaching past what it caps, with no face under it) takes the underside of the span beside it. A seam
(`collision.seams`: a column lower, by more than `depth` m, than the columns on both sides of it no more than `width` m
apart, along a row or a file) takes the highest span of the lower side: a model leaves hairlines between a roof and its
parapet, the ground is read at a body's centre, and a body walking the roof fell through a slot narrower than itself
into the room under it. No body is narrower than 1.5 m, so a seam of 0.5 m closes no way a body could take; doorways,
crenels and steps stay as they are (unit tests columns 20-21). Then room shut in (no way into it `seal` m high) is
solid. The stairs are fitted, and the terrain fitted under the village (`footprint.json`), on the model as it is: the
seams are closed, and the walls laid down, on the ground bodies walk only.

Cast down, a face is found only where it passes over a column's point: an upright wall never, a battered one at one
point in a row. A wall modelled as a single skin (the outer face only, leaning in, no inner face: Ta-Koro's houses)
was therefore missing from the collision above the height where it passed over a point, and the room under its roof
open past it; bodies walked into houses whose doors are shut. With `collision.walls`, every face of the classes named
steeper than `steep` (not the stairs walked as ramps) is laid down as a wall in the columns whose points lie square
behind it, no deeper than a row of cells across it, over the heights it covers there (`columnWalls`, unit tests columns
24-29). Behind it, not in front of it: a wall modelled whole is laid down inside itself and grows nothing. Square behind
it, not beside it: nothing grows past a jamb, and a doorway stays as wide as it is modelled. The pieces are added to
the columns' spans once the overhang lips are mended (`columnLayers` `walls`), not cast with the model: a column just
inside a skin, its pieces one with the floor and the roof, reads as solid to the roof's top beside the room's roof, a
lip by the cast's rule, and the mend cut it open from the floor to the roof's underside (houses 043, 050, 058, 059,
065 and 069 stayed open so; columns test 29).

A stair walked as a ramp lowers its own treads under the ramp's slope, and the landing's floor under its level stretch
at the head (`lowered`), so that a body climbing the ramp meets nothing more than a step over its feet. Everything the
ground bodies walk is made of goes through that lowering (`columnLowering`): the model's faces (`lowerHits`), the walls
laid down (`lowerHits` on `columnWalls`' pieces) and what the seams close in a ramp's columns (`columnLayers` `lower`).
Laid down unlowered, the landing's edge at a stair's head (a retaining face, its capstone) stood across the ramp at the
landing's height, and a body climbing it was stopped short of the head (Ta-Koro: all 15 ramps, the sanctum podium's
terrace stairs among them; ramps test 7, columns test 30). `tests/integration/world/collision.spec.mjs` reads each
village pack's ramps and fails when anything in a ramp's level stretch stands over its lowered floor.

Where a deck meets a wall beside it (a roof slab and its parapet, a wall walk and the tower it runs into), the decks
are joined to the wall (`collision.junctions`; `overTiles`, unit tests columns 22-23). The wall's column has its mound
and no deck, and the ground reads a grid with a point missing as its nearest point: in the quarter of each cell nearest
the wall the deck was not there, and the wall's mound sloped from its top down to the floor of the room under the
slab. A body on the roof whose centre crossed that quarter went down into the room (storehouses 048 and 054 and the
rooms under the sanctum's podium were entered so). A column with no deck, next to a deck no more than `step` m above
its ground, is given that deck at its ground's top, as thin as nothing: the junction reads as the roof, or as a side
as high as the wall, which bars the body as the wall's mound does. A column lower than that (a street under an eave)
is left alone: the deck's edge stays an edge.

## Terrain

`tools/matanui/01_terrain.py` (`village_ground`), from the import's `footprint.json`. The island's ground is lowered
under the village (`sink`: hidden by it, never through it), raised to it where the village must meet the land
(`terrain.raise`: a bridgehead's headland, a ramp down to the beach; each raise's outline rounded over `round` m and its
corners softened over `soften` m, so no part of the model's angular plan shows as a plate), cut where the lava must lie
(`terrain.lava`), and left alone beyond. No raise comes over the place a lava fall strikes the lake (the footprint's
`pools`, one per fall, `terrain.pool` [m kept clear round its splash, m over which the rise comes back]): a fall
strikes the lava, not a slope; `04_check.py` reports each fall's foot, ground or lava (`--strict`: ground fails). A
rock's root is a steep ridge behind it (Ta-Koro's buttresses: `grade` 2): at a gentle grade its nose runs on for
tens of metres at the front, and the two at the caldera's south once buried their falls and filled the lake's
southern arm. `terrain.reserve` keeps a corridor clear for something to come (Ta-Koro's: the tunnel to Onu-Wahi, not
built). The change is in the island's height data, so every level of detail and every streamed tile carries it.

## Textures

`textures.mjs`. One layer per surface family, from a Poly Haven scan (cached by `tools/envassets/fetch.py`, licences
in `tools/envassets/manifest.json`: all CC0) or the source's own picture, regraded to the layer's `mean` colour and
evened (`even`) so its repeat does not show; occlusion laid into the colour. Two sheets (colour, normal) packed for the
GPU by `tools/matanui/10_compress.mjs` (ASTC; webp otherwise). 1K layers: no 4K or 8K reaches the game.

## Walk audit

`walk.mjs`, `walkplan.py`. The game's own ground rules on the island as exported, with the village's collision handed
to them as the game hands it: from `walk.from`, every lattice point a body could stand on is either reached or not
(Toaku 0.9 m radius, Super Tahu 0.75, Dreadnought 1.35). A body walks as the game moves it (`lib/walkstep.mjs`: moves
of at most 0.17 m from where it is, each resolved by the ground, so a wall that pushes it back is never tunnelled), and
steps up only what the ground rules let it. Then it hops (`walk.hop`): from every place reached, one lattice step
towards each neighbour with its feet `share` of its own jump's top over the floor (`CONFIG.traversal`: jumpVel and the
arena's gravity), coming down a little at a time as the game drops a body, pushed clear of what it lands beside. What
only a hop reaches is counted apart (`floors.onFoot`, an expected place's `hop`; blue in the plan). Each of
`walk.expect`'s places must be reached by every body in `walk.bodies`, on foot or by a hop, and none of `walk.shut`'s
(a room behind a shut door) entered by any, either way; `walkplan.py` draws the result from above. To see a fault caught, import a changed copy of
the configuration elsewhere (`import.mjs <copy> --out=<dir>/<id>`) and walk it there (`walk.mjs <copy> --packs=<dir>`).

## Pictures

`shots.cjs`: the built game in headless Chromium (SwiftShader), the fighter put at each shot's place, the camera at its
`eye`. `--again=<s>` takes a second picture `s` seconds of the island's clock later from the same camera: what moves
(lava, fire, smoke) has moved, what stands has not. With `--frames=<n>` it takes `n` more, each `s` seconds after the
last: the frames of a clip. `motionmap.py <first.jpg> <out.png>` marks where a clip's frames differ from its first
(magenta on the first frame, dimmed) and gives the share that changes from each frame to the next: the lava and the
flames should move, the stone should not, and no frame should repeat the one before it. SwiftShader is a CPU
rasterizer: its timings compare builds on identical frames and are no phone's; its triangle and draw-call counts are
exact.
