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

## What was built (0.53.0)

| Told | Built |
|---|---|
| hidden beneath a block of ice that parted two glaciers | two glaciers of leaning blades, 400 m of them, close the village in; the block hangs wedged between them over the Sanctum, open sky over the plaza |
| a bridge of ice over a deep chasm, a wall, one gate | an arched bridge over a chasm with ice walls; a wall of ice blocks 9 m high with buttresses, one gate, a stair up to its walk |
| the Sanctum, its mask, its Wall of Prophecy | a hall one can walk into: the Akaku over the fire, the letters lit on the wall; its court up a broad stair from the plaza |
| the only other way in: a tunnel to the Drifts, red flags along the way | a tunnel through the glacier from the Sanctum's court out onto the snow, crystals of light in its walls, flags along the way |
| villagers live in caverns in the glaciers or in huts of ice | huts of Ta-Koro's measures (Matoran and Turaga alike) along the streets and on two terraces; doors and lit windows cut in the ice behind them |
| the Kolhii field at the foot of the Sanctum; "a precariously thin ice bridge" | the field sunk before the court with its two goals; the thin bridge between the two upper terraces |
| Nuju; star-watchers | Nuju's house with his Matatu over the door, telescopes on the terraces |
| Kopeke's statues | three masks of ice round the plaza, two more by the tunnel's mouth in the Drifts |

Ours, told nowhere: the number of houses, the frozen pool, the terraces' shapes, the lamps.

Tools: `tools/landmarks/ko_plan.py` (the layout, `data/ko_koro_plan.json`), `ko_city.py`, `ko_ice.py`, `ko_masonry.py` (six pictures of
1024, painted, shared by every piece), `tools/matanui/ko_ground.py` (the ground), `09_structures.py` `ko_koro()` (what stands where).
A landmark marked `open` in `landmarks.json` is lit without the island's horizon: the hanging block took the shade of the ground 60 m under it.

Walked by a fighter 1.8 m across (`tools/matanui/koroshots.cjs --walk`): over the bridge through the gate; up to the Sanctum's court and into
the hall; out by the tunnel; over the thin bridge; up the west and the gallery stairs; down to the field; the glacier stops them.
