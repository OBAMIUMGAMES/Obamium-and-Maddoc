# Ga-Koro, the city on the lilies (0.57.0)

The owner asked: the huts have "a weird lip above the entrance ... put a wood piece there"; more giant lily pads with huts, at different
heights, in a layout that makes sense; the Kolhii field of the canon; one telescope only; no seams, missing textures, clipping or
floating things.

## What the sources say

| Told | Source |
|---|---|
| Huts of woven kelp on giant lily pads in Naho Bay, joined by walkways | biosector01.com/wiki/Ga-Koro; the MNOG pictures |
| "Hahli wanders south through the square, and then across a causeway to a lilypad with a large gate marked 'Ga-Koro Kolhii Field'" | MNOG II walkthrough, chapter 1 (biosector01.com) |
| One telescope | the owner's note, 2026-12-23 |
| Nokama wears the Noble Rau | the owner's Turaga masks |

Not in any source: a measured plan, the leaves' heights and number. Those are this project's.

## What was built

| Asked | Built |
|---|---|
| more leaves | 18, from the water to 9 m over it, each on a stalk of its own; 25 ways of leaf, plank and trestle |
| huts | 14 in four forms besides Nokama's, thatched to the ground; the lip is gone, a carved beam on two posts stands over each door |
| Nokama's house | three domes, her Rau on the boss |
| the Kolhii field | a leaf of 27 m, its gate with the name in Matoran letters, two goals, stands, pennants |
| one telescope | on the watch leaf, the highest |
| living | market, Suva, net dryers with a water wheel, boat builder's crane, stage, canoes, lamps, scallops, jars |
| the way in | a sandstone gate on the beach with the village's name, stones bedded on the flat of the sand |

The leaves have no rails and no unseen walls: one may jump off anywhere.

## Where it is made

`tools/matanui/data/ga_koro_plan.json` is the plan; `tools/landmarks/ga/` makes the pieces (`ga_plan.py` checks it, `ga_boats.py` the wheel
and canoes, `ga_gate.py` the beach gate); the lilies and stones are still `village_ga.py`'s, whose older huts, pads and walkways are not
used. Two 1024 px sheets, three levels. The kit `koro_ga.glb` is gone: nothing placed it.

## Checks

`walkcheck.mjs --site=ga_koro` (51 ways, five bodies), `gapcheck.mjs`, `koroshots.cjs`. Cost: 210-730 k triangles, 76-244 calls in the
views looked at. Not measured on a device.
