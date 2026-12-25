# Parkour: research, move breakdown and animation spec

Status: approved by the owner, with fixes (all done), and **in the game since 0.62.0**. How it runs there: `docs/TRAVERSAL_SYSTEM.md`, "Parkour: one clip, any obstacle". Tonua's moves are made and run on the test course; he is not a playable fighter.

Second version. The owner found the first "clunky and robotic", with arms held out and limbs turning in odd ways, and asked
for the movement to be learnt from ready-made animations. It is now built on recordings of real movers.

Made by `tools/parkour/`, on the game's own rigs, inspected in Blender:

| File | What it does |
|---|---|
| `capture.py`, `cmu_takes.py` | read recordings into one plain skeleton (the recordings are not in the repository) |
| `perform.py`, `recorded.py` | a recorded performance played by a fighter: refitted to the bones, warped to the obstacle, hands and feet held where they bear weight, timed by body size; and who plays which |
| `body.py`, `moves.py` | climbs, ledges, slides and Dreadnought's landings, made by hand as contacts, flights and body turns |
| `mix.py` | blends parts into one move, with recorded running steps before and after |
| `limbs.py` | the last pass on every move, see below |
| `catalogue.py`, `bake.py`, `blender_review.py`, `page/`, `page_models.mjs` | obstacles shown and `choose()`, baking, Blender check, the review page |

## Why the first version looked wrong, and the pass that prevents it

1. **Limbs turning about their own length.** Recordings and blends lose a limb's turn about itself when it is nearly
   straight; forearms span and elbows flipped to the other side. Every elbow and knee is now a hinge, and the side it bends to moves
   round no faster than a real one.
2. **Hands and feet snapping at a hold.** They now start to turn before they arrive.
3. **No weight.** Hips stopped or started at up to 50 times gravity at landings. They are now held within about
   3 g down and 8 g up, so a body sinks into a landing and gathers before a push, while hands and feet stay where they hold.
4. **Passing through things.** Free hands and feet are lifted over ground and rock before they get there.

## What real movement says

| Move | What is copied from it |
|---|---|
| Speed, step and kong vaults | One hand and passing legs over thin walls; hand and foot over deeper ones; hands-first dive with the knees through the arms over wide ones. The kong goes hands first, the dash feet first. |
| Wall run and climb-up | First foot near hip height, one or two steps, arms reach at the top of the rise; then chest above the edge **before** the push down. |
| Ledge descent | Turn, hands on the edge, feet to the wall, hang, push off with the feet while letting go, spot the landing. |
| Roll | Out of a forefoot landing, forearm first, diagonal across the back from one shoulder to the opposite hip; the head never touches. Lab studies measured clearly lower peak force than a stiff landing. |
| Games | Named contact points, the clip warped between them, hand and foot locks: the way it is meant to run in the game. |

## How one animation fits every obstacle

A move is not a fixed clip but contacts on the obstacle (hands, feet), ballistic flights between them,
and turns of hips, chest and head. Lengths are shares of the fighter's height, so the same score is solved again for
any height, depth and rough surface. Checks per frame: body under the ground, body in the rock, planted hand or
foot away from its hold, and the largest turn of any bone in one frame.

## Three weights

| | Tonua 1.75 m | Super Tahu 3.0 m, Toaku 3.6 m | Dreadnought 5.2 m |
|---|---|---|---|
| Feel | quick, light, showy (dives across the wide boulder and rolls out) | athletic, one strong push, fluid | heavy: long contacts, deep knees, load before every push |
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

Rocks (0.62.2) are stepped over and up, not vaulted or pulled up on: a rough, sloping side gives a foot a hold and the hands
none. To half his height and 1.15 deep: a running step over. Too deep: a step up. To 0.98 with a sloping side: a foot on the side,
the next on the crown. Upright: the mantle. Tonua keeps his vaults over rocks.

## Falling (0.62.1)

The falls taken from the animation pack read as frozen and twisted, and swapped pose twice on the way down. The new ones are
made for each fighter (`fallPose` in `tools/parkour/library.mjs`), after what the recordings of drops show (CMU 01_07, 01_09,
01_10, 01_11, 01_13; drops of about a metre, so the long fall itself is authored, not measured):

- the arms rise to the shoulders' height or over it with the elbows bent, and come down again at the touch;
- the trunk stays near upright; both legs reach down for the ground before it comes, then the knees take the weight;
- and from writing on animation: one steady pose that keeps moving, no two limbs in step, no new pose at the landing.

Read (search excerpts): https://gamedeveloper.com/design/center-of-mass-tools-and-techniques-for-animating-natural-human-movement ,
https://www.redbull.com/us-en/how-to-rip-perfect-entry-cliff-diving . Pose pages of meshy.ai and animationmentor.com refuse
automatic reading: not used. No recording's motion is in these clips.

## Landings, vaults and the climb sideways (0.62.3)

- **A long fall** (over 15 m) ends on the ground, not in a jog: a fist and a knee for Toaku and Super Tahu, a knee under all his
  weight for Dreadnought. Made for each of them, over the recorded take-offs and runs, not taken from a recording.
- **Platform to platform**: level, the landing is a stride of the run; higher, a foot goes on the edge and the leg drives him up.
- **Vaults** keep the speed he came with. None goes into a slide.
- **Sideways on a wall** hands and feet move as in the pack's Braced Hang Shimmy, each held on the real rock.

## Recordings used and studied

| Source | Licence | Use |
|---|---|---|
| Parkour Mocap (GLB) by codepawl, https://huggingface.co/datasets/codepawl/parkour-mocap-glb | Apache 2.0, credit | vaults, mantles, drops: movement refitted to our rigs |
| CMU Graphics Lab Motion Capture Database, http://mocap.cs.cmu.edu (FBX form: https://huggingface.co/datasets/gbionics/cmu-fbx) | free to use, also in products; the raw data is not to be resold; credit | runs, dive rolls and turns in the air (127_06, 127_24, 128_11, 16_55, 90_08): refitted; ladder and ledge takes studied |
| Universal Animation Library 1 and 2 by Quaternius, https://quaternius.com/packs/universalanimationlibrary2.html | CC0 | studied only |
| LAAS-CNRS parkour database, https://gepettoweb.laas.fr/parkour/ (Maldonado, Bailly, Soueres, Watier 2017) | none stated | studied only (pull-up and landing timing); no motion taken from it |
| Game Animation Sample, https://www.fab.com/listings/880e319a-a59e-4ed2-b268-b32dac7fa016 | not for use with AI, Unreal only | not downloaded; its public description of the method only |
| BONES-SEED, https://huggingface.co/datasets/bones-studio/seed | academics and qualifying start-ups only | not used |

The review page carries the credits; the game's credits must carry them too once the moves are in it.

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
