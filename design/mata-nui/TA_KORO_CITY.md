# Ta-Koro, the black castle city (0.52.0; lived in since 0.59.0)

The owner's approved plan: a fortress city of dark volcanic stone that climbs behind its walls to a castle, after the 2001
game's screens (`research/02-ta-ga-po.md` 1.2-1.3), in a jagged lake of lava, the Mangai standing straight behind it.

## What the owner asked, and where it is

| Asked | Done by |
|---|---|
| "a realistic walkable layout, no stairs that lead nowhere or huts facing the wrong way" | `tools/landmarks/ta_plan.py` draws the plan (`tools/matanui/data/ta_koro_plan.json`): four levels (0, 4, 8, 14 m), eight stairs between them, four up the wall, 63 houses, each door on a street |
| "rough bricks ... made of the dark volcanic stone" | `tools/landmarks/ta_masonry.py`: brick, chiselled slab, flagstones, round path stones, from the volcanic boulder scan the island uses |
| "gravel asset for the streets but make it volcanic stone" | `ta_path`: the Quaternius path stones' shapes, in that stone |
| "huts circular unless you find proof that they are square" | none found; every house is a round drum |
| "entrances black and the windows lit" | `ta_void` (unlit) doorways, `ta_glow` (unlit) amber windows |
| "shore gate similar to the Ga-Koro one with fire-like glyphs, red stones and Ta-Koro written in Matoran" | `ta_shore` |
| "reuse the cliffs' assets for the rim ... for the rocks beside the shore gate" | `tools/matanui/01b_cliffs.py` `lake`: the lake's shore, the rock's sides, the ridge the shore gate is set in, stacks in the lava (in basalt since, see below) |
| "too dark ... make it less dark so the details pop more while retaining the volcanic look" | the stone's light trebled (`game_export.mjs` `LIT`), its hue and contrast as they were |
| "windows or terraces on the back of the castle" | `ta_city.py` `castle_back`: a terrace on arches with buttresses, tall windows, a door and two torches |
| "a small gap between the merlons and the walls ... check for any other gaps" | merlons and copings sunk into what they stand on and closed at the back; so were dome rings, brackets, balusters, window stones and the gate's red stones. A search for parts that touch nothing finds none that shows |
| "redo the cliffs behind the city ... real volcanic/basaltic cliffs for reference" | `great_a/b/c` and the cleft of the lava fall: `CLIFFS.md` |
| "use the ... new cliff texture asset ... on the bridge as well" | `span_a/b`: the bridge is the same basalt, its road the columns' heads. `ta_bridge` is a stand-in inside it for far away |
| "streets wide enough that even Dreadnought can walk through" | no street under 6 m; the gate's passage 8 by 9 m, the shore gate's 7.6 m high. The arcades are 4 m high: too low for him |
| "aligned the city with the mangai behind it" | `layout.py` `LAKE_OF_FIRE['bridge']`: the bridge leaves straight away from the volcano (it was 57 degrees off) and lands on the east shore; the way from the beach follows the lake's rim to it |
| "a stray brick poking out ... a piece of the side of the stairs ... is missing, check if it happens anywhere else" | bricks keep to a leaning tower's own width; every cheeked stair closed against its wall, the castle's flank stairs widened to it, turrets and arcades closed. `tools/landmarks/open_faces.py` looks for holes from standing height all over the city |
| "a piece of the rim ... is missing its cliffs ... brighter rock pieces stick through" | a ring of cliffs begins at its gap, not at a chance seam; rocks round the lake are bare (`b` in `island.json` `cliffs`), not topped with the pale mean of the ground; the city's rock is ash up to its rim |
| "weird lighter patches in the city from the view from the sky" | pieces drawn as copies read the island's stored sun shade (`sky.bin`) at the island's middle, not where they stand: the Mangai's shadow lay over the city with holes in it. `landmarks.js` now takes each copy's own place, in every village. Ta-Koro's crowded houses are also left out of that 6 m grid, and the far floors are cut in squares |
| "the cliffs assets surrounding the lava lake are stacked weird ... use the basalt cliffs all around" | `basalt_a/b/c` (`CLIFFS.md`): the lake's shore, the city's rock and the gate's ridge are low walls of the same columns, their crest the columns' worn heads sinking into the ash. No other kit piece stands round the lake but the stacks in the lava |
| "the top of the rim, near the walls there's a red-ish seam" | the old ash ground's slope showed between the columns and the wall: `basalt_top`, the columns' heads alone, goes on to the wall's foot, and the ground there and behind the lake's shore is black basalt (`02_surface.py` `brink`) |

### A city people live in (0.59.0)

| Asked | Done by |
|---|---|
| "a bit lifeless next to the other villages ... breathe life in the city" | 48 kinds of things in 26 quarters and by the houses (`tools/landmarks/ta/`): a market of four stalls on the square, forges with moulds and a lava well on the west terrace, gardens and drying racks on the east, a yard of targets for the disc throwers, the Guard's house by the gate with its map and the gate's winch. Every place is tested against streets, stairs, doors and the other things (`ta_life.py`) |
| "the metal flames ... on the shore gate" | flame glyphs cut in the stone (`ta_flames.npz`) |
| "the bridge that has an uneven walking surface" | `ta_road`: one level deck in the entrance's flagstones, let into the city's paving; the basalt spans lie 0.34 m lower, under it |
| "square tops ... with merlons" | `tower`: flat tops, merlons; no pointed roofs |
| "do not give vakama's house an interior", "make the red stones smaller" | done so |
| "weapons/tools and the molds" from the owner's Stud.io models | `ta_arms.npz`: the outlines and bodies of the Matoran tools; racks, tool walls, moulds and stalls are made from them. No Matoran yet |
| "a metal/gold-ish statue of toa tahu mata in an heroic pose" | `ta_statue`, his parts from the owner's model, posed; the left hip's piece turned with its leg, its socket as in the set |
| "put the story board here" (the castle's hall), "can tonua sized matoran/turaga sit on it" | `amaja`: the sand circle, seats for 1.74 m bodies, a wall of seven carved stones over it, Vakama's seat facing the door |
| "remove any glowing balls ... use the appropriate light sources" | lamps, braziers and pits hold coals and flames. No light is cast in the game, so what a fire warms is baked: `ta_game.py` writes where they all burn (`tools/matanui/data/ta_koro_fires.json`), `ta_city.py` `shade` and `ta_game.py` `warmed` lay it on the stone, and `room` lights a closed room from its own fires |
| "fix that stray brick and check for similar misplaced assets" | `ta_city.py` lets no loose brick stand off its wall (`LOOSE` in its log); `tools/matanui/drawn_page.mjs` and `gapcheck.mjs` look over the whole city |
| "gaps near the outside of the walls where you can see through the basalt and you can see lava" | the columns' heads (`basalt_top`) ended 4 to 5 m short of the cliff's own crest: they now lie under it all round. `tools/matanui/rimcheck.mjs` looks down through that strip |

In the game a quarter is one mesh a material, thinned by what no eye finds (`po/lods.mjs --fine`, 2.5 mm), so 48 kinds of things
are not 48 draws. The wall's stairs are 3.4 m wide: beside their new railing Dreadnought had too little room.

## How it is made

- `tools/landmarks/ta_city.py`: sixteen pieces, three levels of detail each built for its distance. The city's floors, stairs,
  arcades and castle are five pieces in the plan's own frame (X right as one walks in, Y into the city from the gate, Z over
  the gate's ground); walls, towers, houses and lights are pieces stood many times.
- **Shared repeating pictures**: all pieces draw with the same four 1024 pictures (4 m a repeat); each corner's own tone
  (occlusion, soot, one stone unlike the next) is a vertex colour, stored divided by 2.4 (`tones`). The old fort had a picture
  of its own for every piece.
- `tools/matanui/09_structures.py` `ta_koro` places everything from the plan. A piece's mound has one height at each point, so
  floors over a way under them (arcades, gate passage, castle hall and roofs) are decks.
- The ground inside the walls lies 0.35 m under the paving; the floors are the pieces' own.
- The Suva stands on the shrine terrace over the great stair.

Checks: `node tools/matanui/passcheck.mjs`, `walkcheck.mjs --site=ta_koro`, `koroshots.cjs --site=ta_koro`,
`tests/unit/world/landmark-copies.test.mjs`.
