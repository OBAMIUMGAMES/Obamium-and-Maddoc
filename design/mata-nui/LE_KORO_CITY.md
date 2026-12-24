# Le-Koro, the city in the trees (0.57.0)

The owner asked: the quality of the other villages; the Turaga's hut has lost its boss with the mask; many ropes hold nothing; the lift
working for every fighter; more giant trees, huts and platforms, the bigger layout to make sense, each platform at its own height;
platforms for Gukko birds, reachable, with nests that do not fill them; "a living and breathing city up in the trees".

## What the sources say

| Told | Source |
|---|---|
| Treetops over the Fau Swamp; platforms and hanging huts woven like hives; reached by a pod drawn up on a vine | biosector01.com/wiki/Le-Koro; MNOG, chapter 6 of the walkthrough |
| The Gukko Bird Force, led by Kongu, flies from the village | biosector01.com/wiki/Gukko_Force |
| Matau wears the Noble Mahiki | the owner's Turaga masks |

Not in any source: a measured plan, the number of platforms, the disc range's place. Those are this project's.

## What was built

| Asked | Built |
|---|---|
| more trees and platforms | 18 giant trees bear 19 platforms from 11 m under the plaza to 15 m over it, 18 bridges of rope and plank between them |
| Matau's hut | five hives in one, his Mahiki on a boss over the door |
| huts | 12 on the platforms in three forms, seven hung under them |
| ropes | all drawn anew from hold to hold: a post, a trunk, a house or a beam at each end; looked at in the game from every platform's side |
| the lift | an open cage by the plaza's tree, 7 m/s; it comes when called and carries Toaku, Tahu and Dreadnought |
| Gukko birds | three roosts over the water, 6.6, 10.8 and 14.6 m over the plaza: nest, perches, water, room to land |
| living | stalls, Suva in the middle, disc range, hammocks, fruit, drums, lamps on lines |

## Where it is made

`tools/matanui/data/le_koro_plan.json` is the plan; `tools/landmarks/le/` makes the pieces (`le_plan.py` checks widths, heights and
clearances: 5.6 m clear for Dreadnought), `tools/matanui/09_structures.py` sets them on the island. One 1024 px sheet, three levels.
No tree crown may stand within 9 m of a platform; the unseen floor under the village bears a third of its former stones.

## Checks

`walkcheck.mjs --site=le_koro` (40 ways, five bodies), `liftcheck.cjs` (three fighters, both ways), `gapcheck.mjs`, `koroshots.cjs`.
Cost: the plaza looking west draws 1.74 M triangles in 263 calls (0.56.0: 1.67 M in 252); most of it is the swamp forest, not the
village. Not measured on a device.
