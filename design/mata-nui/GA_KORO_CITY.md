# Ga-Koro, the city on the lilies (0.57.0, corrected 0.57.1)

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
| more leaves | 18, from the water to 9 m over it, each on a stalk of its own; 25 ways, all of planks on piles (0.57.1) |
| huts | 14 in four forms besides Nokama's, domes of great folded leaves as before 0.57 (`ga_leaf.py`); the lip is gone, a carved beam on two posts stands over each door |
| Nokama's house | two domes, her Rau carved in the boards of a wooden oval, plain wood, let into the leaves |
| the Kolhii field | a leaf of 27 m, its gate with the name in Matoran letters, four goals, one in the middle of each side as in Po-Koro, stands, pennants |
| one telescope | on the watch leaf, the highest |
| living | market, Suva, net dryers with a water wheel, boat builder's crane, stage, canoes, lamps, scallops, jars |
| the way in | a sandstone gate on the beach with the village's name, stones bedded on the flat of the sand |

The leaves have no rails and no unseen walls: one may jump off anywhere.

## The owner's corrections (2026-12-24, 0.57.1)

| Asked | Done |
|---|---|
| "revert back to the previous huts style in ga koro but keep the porches" | folded leaves again on every house, the porches kept; windows rimmed with a rolled leaf |
| "I only want the ones made of planks" | the leaf ways are gone |
| "give the longer bridges support beams like the ones you can see in mnog" | the 11 ways over 16 m: tall post pairs, two beams across them (5.75 m clear for the tallest), crossed props lashed with pale rope, struts under the deck; the posts stop a body |
| "the kohlii field has 4 goals not 2" | four, facing the middle |
| "all signs texts must look etched or carved on the sign they're on , no colored writing" | `tools/landmarks/carve.py` cuts the letters into the sign's own wood or stone: both gates here, Ta-Koro's shore gate, Onu-Koro's 13 way stones (Ko-Koro's ice and Po-Koro's stone were cut already) |
| "why is the turaga mask colored ... why does it stick out so much" | Nokama's Rau and Matau's Mahiki: plain wood, their depth pressed to 0.36 m, the shield laid flat on its dome (`le_pieces.seat`) |
| "the leafs covering the benches should be taller" | 3.9 m clear over the stands' upper step, where a head stands at 2.74 m; the square's shade leaf measured, 3.2 m over its benches |

## Where it is made

`tools/matanui/data/ga_koro_plan.json` is the plan; `tools/landmarks/ga/` makes the pieces (`ga_plan.py` checks it, `ga_boats.py` the wheel
and canoes, `ga_gate.py` the beach gate); the lilies and stones are still `village_ga.py`'s, whose older huts, pads and walkways are not
used. Two 1024 px sheets, three levels. The kit `koro_ga.glb` is gone: nothing placed it.

## Checks

`walkcheck.mjs --site=ga_koro` (51 ways, five bodies), `gapcheck.mjs`, `koroshots.cjs`. Cost: 210-730 k triangles, 76-244 calls in the
views looked at. Not measured on a device.
