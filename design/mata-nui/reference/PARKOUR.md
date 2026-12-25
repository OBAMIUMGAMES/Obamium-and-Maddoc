# Parkour: research, move breakdown and animation spec

Status: animations made, **waiting for the owner's approval on the 3D page**. Nothing here is in the game yet.

Made by `tools/parkour/` (Python scores solved on the game's own rigs, inspected in Blender):
`moves.py` (the ten moves), `body.py` (solver), `rig.py`, `catalogue.py` (obstacles shown, and `choose()`, the
rule that picks a move), `bake.py`, `blender_review.py`, `page/` (the review page), `page_models.mjs`.

## What real movement says

| Move | What is copied from it |
|---|---|
| Speed, step and kong vaults | One hand and passing legs over thin walls; hand and foot over deeper ones; hands-first dive with the knees through the arms over wide ones. The kong goes hands first, the dash feet first. |
| Wall run and climb-up | First foot near hip height, one or two steps, arms reach at the top of the rise; then chest above the edge **before** the push down. |
| Ledge descent | Turn, hands on the edge, feet to the wall, hang, push off with the feet while letting go, spot the landing. |
| Roll | Out of a forefoot landing, forearm first, diagonal across the back from one shoulder to the opposite hip; the head never touches. Lab studies measured clearly lower peak force than a stiff landing. |
| Games | Named contact points, the clip warped between them, hand and foot locks: the way it is meant to run in the game. |

## How one animation fits every obstacle

A move is a score, not a fixed clip: contacts on the obstacle (hands, feet), ballistic flights between them,
and turns of hips, chest and head. Lengths are shares of the fighter's height, so the same score is solved again for
any height, depth and rough surface. Checks per frame: body under the ground, body in the rock, planted hand or
foot away from its hold, and the largest turn of any bone in one frame.

## Three weights

| | Tonua 1.75 m | Super Tahu 3.0 m, Toaku 3.6 m | Dreadnought 5.2 m |
|---|---|---|---|
| Feel | quick, light, showy (spin over the wall, flip off the boulder) | athletic, one strong push, fluid | heavy: long contacts, deep knees, load before every push |
| Hands on the rock | shortest | short | long |
| Low obstacles | jumps and passes | jumps and passes | steps on and over |
| High, fast landing | roll | roll | knee and fist, ploughs on (a rolling version exists to compare) |

## Which move for which obstacle (`catalogue.choose`)

Heights and depths in shares of the fighter's height; first line that fits wins.

| Height | Depth | Move |
|---|---|---|
| up to 0.30 | up to 0.32 | hurdle, no hands |
| up to 0.50 | up to 0.26 (Tonua 0.40) | one-hand vault (Dreadnought: step on and over up to 0.50) |
| up to 0.50 | up to 0.52 | hand-and-foot step vault |
| up to 0.50 | up to 1.15 | long vault (Dreadnought: climbs over) |
| up to 1.05 | any | mantle |
| up to 1.65 (Dreadnought 1.35) | any | jump, ledge catch, pull-up |
| higher | any | wall climb, ending in the ledge catch as soon as the edge is in reach |

## Sources

- Roll and landing forces: https://informahealthcare.com/doi/abs/10.1080/10255842.2020.1714932 ,
  https://oasis.library.unlv.edu/ahs_fac_articles/292 , https://pmc.ncbi.nlm.nih.gov/articles/PMC3761764/table/table005 ,
  https://www.jssm.org/jssm-12-122.xml-abst , https://www.ncbi.nlm.nih.gov/pmc/articles/PMC5611495/
- Vaults: https://en.wikipedia.org/wiki/Vault_(urban_movement) , https://parkour.fandom.com/wiki/Turn_Vault
- Wall run and climb-up: https://breakingmuscle.com/go-run-up-a-wall-how-to-do-a-parkour-wall-run/ ,
  https://breakingmuscle.com/get-up-that-wall-mastering-the-parkour-climb-up/
- Dive and roll: https://en.wikibooks.org/wiki/Parkour/Advanced_Moves/Diving_Roll ,
  https://breakingmuscle.com/fitness/how-do-you-roll-gymnastics-vs-parkour ,
  https://breakingmuscle.com/fitness/lessons-in-parkour-how-to-safely-land-on-your-feet
- Motion warping in games: https://kinemation.gitbook.io/motion-warping-for-unity/fundametals/motion-warping-ik ,
  https://nccastaff.bournemouth.ac.uk/jmacey/MastersProject/MSc24/02/ ,
  https://mocaponline.com/blogs/mocap-news/parkour-animation-games-guide

Read as search excerpts, not in full.
