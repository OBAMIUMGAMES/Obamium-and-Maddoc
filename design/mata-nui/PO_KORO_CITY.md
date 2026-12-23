# Po-Koro, the carvers' city

The owner asked: go back to Po-Koro; seen from above much of it is unused; the gravel of the Quaternius pack for the streets, after
a better layout faithful to the lore; a better and bigger market district; the Kolhii field rebuilt; "it needs to feel like a
breathing and living city". Huts of Ta-Koro's measures.

## What the sources say (read before anything was laid out)

| Place | Source |
|---|---|
| The way in: a stone path to "a marvelous stone gate"; "the path is overlooked by six magnificent, enormous stone faces" | MNOG, wallofhistory.com/read/pokoro |
| Through the gate one stands "into the middle of a thriving marketplace. The sounds of animals and bartering fill the air"; a bazaar, a merchant of Koli balls, Husi birds for barter | same |
| Onewa's hut "with an open door to my left", carving stone heard in it; he is making beds | same |
| "I head down to look at the Koli field": the biggest in Po-Wahi; "four goals, set up on each side of a square"; stands | same |
| Huki's hut, "just on the other side of the Koli field" | same |
| The quarry (left at the carver's fork): "filled with enormous mask carvings. Below each mask is a small hole"; it opens on the Nui-Jaga's nest | same |
| "It had a sandy main street"; "surrounded by a wall"; "Villagers lived in stone huts and caves"; "carved from rock and ... intended to blend into the surrounding area"; Husi and Mahi flocks, Dikapi for scouts and messengers | thegreatarchives.com/encyclopedia/po-koro |
| "organic-looking shelters built from rock and sand"; "strange cliff formations dominate the land" | official site 2001, thegreatarchives.com/sources/official-bionicle-website-2001 |

| Matoran heads on either side of the road, carved by Hafu; oval stones with a Matoran's face, the Mata Nui Stones | biosector01.com/wiki/Mata_Nui_Stone; en.brickimedia.org/wiki/Hafu |

Not in any source: a measured plan, colours, the Suva's place. Those are this project's.

## The real places it looks to

Sandstone domes and slickrock weathered smooth, their beds a faint wave; canyon walls with hollows and bare ledges, sand banked against
their feet; towns cut from one stone, the houses heaped on each other. For the quarry: Gebel el-Silsila and the unfinished obelisk of
Aswan (benches cut down in steps, narrow trenches round a block before it is split off, rows of wedge holes, dolerite pounders and
picks, sledges and ramps), and the Library of Congress' photographs of derricks and block yards.

## What was built (0.53.0), and carved anew (0.55.0)

The owner's corrections (2026-12-23): no bricks, no lit windows, houses that grow out of one ground; the huts of the version before;
a real quarry apart from the town; a bigger market with Koli balls and cloth that hangs as cloth does; the gate as in the concept art, the
whole Matoran's head with a keyhole for its mouth; no paving; one road, no branch of it; the name outside the gate, beside the road; the Suva looks at
the entrance; goals one cannot see through. "Only because something looks blocky/flat in the mnog game it doesn't need to translate
that way in the game." The layout and every piece were approved on a model page before they came into the game, and are set down here
exactly as they stood there.

| Told | Built |
|---|---|
| a stone path to "a marvelous stone gate" overlooked by six enormous stone faces | a road of worn slabs half under sand comes up out of the desert between six Matoran heads on their blocks to a gate of two leaning spires, a boulder wedged between them, a Matoran's head whose mouth is the way in |
| "surrounded by a wall"; "strange cliff formations dominate the land" | a canyon of peach and salmon sandstone, its foot under banked sand; one way in |
| the gate opens on a thriving market: beasts, bartering, a merchant of Koli balls | right inside: 41 stalls of eight kinds (Koli balls, masks, carved stones, cloth, fruit, spices, pots, rope), three great cloths down the middle of the street, flags, a pen, wells |
| "organic-looking shelters built from rock and sand"; "stone huts and caves"; "intended to blend into the surrounding area" | 50 clusters of domes of one smooth honey stone, no two alike beside each other, doors and holes black, sand banked at their feet and low at their doors; on the floor and on four ledges (3.2, 6.8, 3.0 and 2.6 m), seven carved stairs |
| Onewa's hut with an open door on the left hand of whoever comes in | the greatest cluster, on the south ledge, his Komau over the door |
| the Koli field, four goals, a square; Huki's hut on its far side | a square of 30 m sunk three metres, six tiers round it, four solid goals; Huki's hut with the X on its door |
| a quarry of enormous mask carvings, reached by a way of its own | where the island's map has the PO-WAHI QUARRY: through a gorge into a yard cut down in benches; the six Toa's masks half cut free; derricks, tripods, staging, sledges, stacks, split blocks, spoil |
| the Suva in the open | in a round hollow ringed with stones in the middle of the town, its great mask to the gate |

**The market fits every fighter** (Tonua 1.74 m, Tahu 3.0, Toaku 3.6, Dreadnought 5.2 with horns to about 6). A stall's counter is 1.15 m high, its street
edge clear of any cloth: the awning's front edge hangs at 4.1 m or more, right over the counter and not beyond it, so that the greatest stands at the
counter and still sees who sells. The seller has a stone floor 0.55 m up with a bench on it (seat 1.04 m over the street, middle of the stall, 1.8 m behind
the counter's middle): a Matoran set there looks a Toa in the chest and Dreadnought in the face. The three street cloths are 13.6 x 18 m, about a metre
apart; neighbours share a pair of masts, and every mast stands in the gap between two stalls. Their lowest point is 7.1 m over the street.

**The name by the road** is cut 0.1 m into the wall (tools/landmarks/po/carve_name.py), the bottom of the cut the wall's own stone in about half its tone.

**What is walked on.** The town's floor, its cliffs, the quarry and the gorge are each cut into fields along a grid (62 to 70 m), and every field keeps a
height grid of its own. `seam` in landmarks.json gives that spacing: within 4 m of such a line a field's grid goes one point (0.4 m) further than what is
drawn, so that two fields' floors overlap (`landmarksData.joinSeams`). Without it a body fell 0.6 m through the main street's middle. Outside the gate the
sand of the road takes on the desert's tone within 40 m, so that no edge of it shows from afar.

The letters by the road read PO KORO; two Mata Nui stones stand off it.

Ours, told nowhere: the number of houses, the ledges, the streets' lines, the lamps, how the quarry's yard is laid out.
Left out: the Nui-Jaga's nest under the masks, the Husi and Mahi themselves (the pen stands empty).

## How it is made

Tools (`tools/landmarks/po/`): `plan.py` (the layout), `po_*.py` (the forms, carved as distance fields and thinned), `scene.py` (what stands where),
`outline.py` (the plan as the island reads it: `tools/matanui/data/po_koro_plan.json`), `game.py` (the forms as the game's models; the
ground, the cliffs, the road, the quarry and its gorge cut into fields, so that only what is in view is drawn), `lods.mjs` (two coarser
levels; a field keeps its borders, so that it meets its neighbour at any level), `paint_po.py` (the pictures, 1024 each). Then
`tools/landmarks/game_export.mjs`, `tools/landmarks/file_lists.mjs po`; `tools/matanui/po_ground.py` (the land under and round it), `po_place.py`
and `09_structures.py` `po_koro()`.

The stone, the rock and the sand are painted over the world from three sides by the way a face looks (`landmarks.js` `triMaterial`), not laid on
each piece: nothing is stretched, and there is no seam where a house grows out of its ledge or a cliff out of the sand. The streets are the Quaternius
pack's gravel showing through that same sand (`po_ground`: one skin, the corner's fourth number says how much).

Checks: `solid.py` (no shell inside out), `audit.py` (nothing off the ground), `node tools/matanui/gapcheck.mjs --site=po_koro`,
`passcheck.mjs --site=po_koro`, `koroshots.cjs --site=po_koro|po_quarry --walk`.
