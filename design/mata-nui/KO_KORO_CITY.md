# Ko-Koro, the village of ice

The owner (2026-12-23): "do ko koro with the same artistic quality of ta koro ... research the lore and build the city, feel free to
modify the environment as you wish and build assets in a lore friendly way, be as faithful to reference pictures you find, be faithful
to how similar real life natural places look, create a believable layout of the city while staying faithful to the lore"; and: "read
how ko koro is in lore before doing anything".

## What the stories say

| Fact | Where from |
|---|---|
| "hidden beneath a massive ice block that separated two glaciers" | 2001 site; encyclopedia (thegreatarchives.com/encyclopedia/ko-koro) |
| "at the end of a snowy valley, set into one of the steep cliffs that rose on the far side. It was accessible only by a bridge of ice which stretched over a deep chasm. The village was protected by a wall" | Mask of Light, the novel (same page) |
| a single gate facing a massive crevasse, always watched by the Sanctum Guard; two guards at the Sanctum's door | encyclopedia; the 2001 game |
| the only other way in: a tunnel from the Sanctum to the Drifts, whose way is marked with red signal flags | encyclopedia; the 2001 game |
| "Villagers lived either in caverns inside the glaciers or in huts made of ice" | Makuta's Guide to the Universe, p. 18 |
| huge crevasses all round | encyclopedia; the 2001 site |
| the Sanctum: a hall of ice; in its middle a pot over a fire; a great mask looks down on the room; the Wall of Prophecy, read by the villagers; a long room beyond it leads to Nuju | the 2001 game (local research 03 2.5-2.7) |
| the Kolhii field lies at the foot of the Sanctum, reached down a ladder from its court; "a precariously thin ice bridge" joins the village's two upper parts | the 2003 game |
| the Ko-Suva stands in the open | the 2001 game and comic |
| quiet folk: scholars, star-watchers, trackers; Kopeke carves statues of ice | encyclopedia; the 2001 site |
| in the Drifts, ruins where statues stand together | the 2003 game |
| ice bridges round Mount Ihu "built by the Matoran in honor of Kopaka" | encyclopedia, Ko-Wahi |

The 2001 game's own pictures (`reference/05-ko-wahi`): tall curved fins of pale and blue-green ice stand round the village and lean
in over it, open to the sky in the middle; block huts wider at their foot, with an arched door and a cap of snow that hangs over;
a broad stair in two flights up to a terrace; on it the Sanctum: a hall with leaning walls, two rows of small slots, faceted
towers behind and beside it with oval windows; spires of clear ice; conifers heavy with snow; a floor of streaked ice.

Not told anywhere: the number of huts, the village's size, the look of the gate and the wall, how the terraces join. Those are ours.

## The real places it looks to

Icefalls and serac fields (blocks and fins where crevasses cross), outlet glaciers with their dark and pale bands, the blue of old
ice seen where a face is fresh and deep, white where it is weathered and full of air; ice caves with scalloped walls; the
bergschrund where a glacier pulls away from its mountain; snow lying on every ledge and hanging over every lip.

## What was built (0.53.0), and carved anew (0.54.0)

The owner's corrections to 0.53.0 (2026-12-23): no bricks, the houses and the Sanctum look made of ice and snow and grow out of the
ground; the tops octagonal; no lit windows; real glaciers, ice walls and icicles as the model; the writing on the gate carved in the
ice; the city rises in levels, with stairs; no field, no statues; the Suva in the middle of its ice, facing the gate; clumps of
snow, none before a door; the block over the Sanctum no longer heavy. "Only because something looks blocky/flat in the mnog game it
doesn't need to translate that way in the game": the old games give the design, not its flatness. The layout and every piece were
approved on a model page before they came into the game.

| Told | Built |
|---|---|
| hidden beneath a block of ice that parted two glaciers | two glaciers close the village in; over the Sanctum they bend forward like a frozen wave and part in a crack behind it, the block a wedge broken in three in that crack; open sky over the plaza |
| a bridge of ice over a deep chasm, a wall, one gate | an arched bridge over a chasm; a wall of packed snow and ice, one gate, the village's name carved in the ice over it |
| the Sanctum, its mask, its Wall of Prophecy | a hall one can walk into: the Akaku over the fire, the letters on the wall; two broad flights of stairs up to its court |
| the only other way in: a tunnel to the Drifts, red flags along the way | a tunnel through the glacier from the Sanctum's court out onto the snow, flags along the way |
| villagers live in caverns in the glaciers or in huts of ice | 48 huts carved of snow and ice, their tops octagonal, doors black, windows unlit, of Ta-Koro's measures; doors and windows cut in the ice behind them |
| "a precariously thin ice bridge" | the thin bridge between the two uppermost terraces |
| Nuju; star-watchers | Nuju's house with his Matatu over the door; telescopes on three roofs only (the owner's word), far from each other: his and two tall huts by the wall; two more stand on the terraces' ground |

Left out: the Kolhii field (told of the 2003 game only; huts and the Foot street stand there), Kopeke's statues, the pot over the fire.
Ours, told nowhere: the number of houses, the levels (0, 3.5, 8.5 and 14 m), the terraces' shapes, the lamps, the clumps of snow.

Tools: `tools/landmarks/ko_plan.py` (the layout, `data/ko_koro_plan.json`), `ko_carve.py` (how a wall is carved: soft edges, a skirt of
drifted snow, holes), `ko_city.py`, `ko_ice.py`, `ko_masonry.py` (six pictures of 1024, shared by every piece), `tools/matanui/ko_ground.py`
(the ground), `ko_place.py` (what stands where), `09_structures.py` `ko_koro()`. The Sanctum's hall (`ko_hall`) is a piece of its own,
drawn near its door only. A landmark marked `open` in `landmarks.json` is lit without the island's horizon: the hanging block took the
shade of the ground 60 m under it. A stair that runs off the axes is a `clear` with `foot`, `d`, `w`, `run` (`landmarksData.planeWay`).

Fallen ice (the owner's word on the first ones, six-sided crystals: "they look unrealistic"): what comes down from a glacier is blocks,
about as broad as high, split along flat breaks, tilted, half sunk, their edges worn white, snow on what looks up. `ko_city.py`
`rubble`: each block is let down until the ground closes over all of its underside and moved until it lies in nothing else; one that
finds no room is left out. `node tools/matanui/blockcheck.mjs` looks at every one of them where the finished island puts it: "0 off
the ground, 0 in something else". The tunnel to the Drifts falls in one even slope; its mouth stands in a bank of snow run down to the
hillside, closed between its arch and its hood.

Rooms in the ice (the owner's word: "the huts/entrances encased in the walls look a bit unnatural"): round a door or a window the ice
lies in one plane with it, in its colour, and rises out of it softly; those one above another share one tall hollow; the glacier's own
sheet stops behind them (`ko_city.py` `in_glacier`, `ko_ice.py` `ROOMS`). Paths and the plaza run down into the snow at their edges.

Trees: the island's own spruces (the Quaternius pack's, under snow), planted by `ko_place.py` where their boughs have room. The pack's
pines are bare for a quarter to half their height; `tools/envassets/stylized_flora.py` `low_boughs` sets their own lowest tier again
under itself down to the ground, and every bough stands at every distance (`bough_sheet`), so none is a bare pole from afar. One on a terrace says how far over the island's
own ground it stands (`up` in the site's `trees`, `props.raised` in `island.json`, `store.lift` in the game): the ground under the city
is flat, and without it the trees stood in the terraces up to their tops.

The letters on the Sanctum's end wall (the Wall of Prophecy; what the lore's own said is not told, the words are ours): MATA NUI / TAHU
GALI LEWA / ONUA POHATU / KOPAKA NUJU / KO KORO.

Gaps and seams: `node tools/matanui/gapcheck.mjs --site=ko_koro --radius=125` (any village by its name, or `--all`).

Walked by a fighter 1.8 m across (`tools/matanui/koroshots.cjs --walk`): over the bridge through the gate; up every stair; into the
Sanctum and round its fire; out by the tunnel; over the thin bridge; the glacier stops them.
