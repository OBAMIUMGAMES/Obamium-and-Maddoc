# Mata Nui: climbing the island itself, and vaulting its obstacles

Corrective integration pass, sections 2 (no placeholder traversal blocks), 3 (slope-based and designer-tagged
climbing), 4 (world-based vaulting), 9 (traversal per biome) and the traversal part of 12 (validation). It replaces
the environment overhaul's *permanent climbing network* of cliff modules and vault boxes (sections 12-15 of
`design/mata-nui/reference/ENV_OVERHAUL_SPEC.txt`, recorded in `ROUTES_PROGRESS.md`). How the traversal itself works
is in `docs/TRAVERSAL_SYSTEM.md`.

**Nothing on the island is built for climbing or vaulting.** No face, ledge or box is registered in normal play;
the only registered climbing aids are the ladders (Le-Koro's vine ladder, Onu-Koro's mine ladders). The island's own
steep ground and its rocks are climbed as they are, and its rocks, logs and stumps are vaulted or jumped over as
they are, by rules every fighter applies to whatever is before him. The survey below only *finds and checks* places
where those rules give a way up; it makes nothing climbable.

Playable fighters: **Toaku, Super Tahu and Dreadnought**. Tonua is not playable.

---

## What a hand holds

The ground rules (`src/js/world/ground.js`, `CONFIG.matanui.ground`) decide what is walked:

| Rise over run | Angle | On foot | With CLIMB |
|---|---|---|---|
| up to 0.7 (`slowSlope`) | 35° | walked at full speed | - |
| 0.7 to 1.0 (`maxClimb`) | 35-45° | walked up more and more slowly | - |
| 1.0 to 1.2 (`slideSlope`) | 45-50° | not walked up | **climbed** |
| over 1.2 | over 50° | slid down (`slide.enter` 1.2, out at 0.8) | **climbed** |

A **natural surface** (`src/js/traversal/surface.js`) is the open ground along the line a fighter faces - the
height field and the rocks, logs and stumps over it (their height grids, `propsData.js moundGrid`). It is
climbable where:

- it rises at least `climb.surface.min` (1.0) over run for at least `rise` (1 m) - steeper than ground walked up;
- its foot is within his reach (his radius plus `climb.reach`);
- **a hand holds it**: it is not a rock flagged unclimbable (the ice blocks, `props.mound.noClimb`) and not a ground
  material of `climb.surface.noClimb`: **lava crust (9), paving (16), wet sand (17)**.

Every other steep ground is held: rock of every region, cliffs, snow, ice fields, sand, dunes, mud, scree, moss,
grass. Decks (platforms, floors, caves) and the walls of structures are never surfaces.

**The cue is the look.** The terrain shader draws ground steeper than walkable as **its region's rock**
(`CONFIG.matanui.terrain.look`: `steep` 0.7-1.05 blends the rock in, `rockOf` names the rock per material):
basalt in Ta-Wahi, sandstone in Po-Wahi, alpine rock in Ko-Wahi, and so on. The three grounds no hand holds are the
only ones drawn as themselves when steep - glassy lava crust, cut paving, wet sand - so what looks like rock is
climbed and what does not look like rock is not. `tests/unit/traversal/surface.test.mjs` holds the two lists
together: a material drawn as rock that no hand holds fails it, and so does an unclimbable material drawn as rock.

**On the surface** (`climbing.js`): the climber is placed by the surface at his middle, leaning into a sloping face
(up to `lean`, 0.9 rad), turns to stay square to it, moves across it while it goes on that way and a hand holds it
there, steps off at its foot, and lets go with JUMP. At its **lip** he is pulled up (the mantle) where its top can be
stood on: standable ground past the brink for his radius plus `topDepth` (1 m), rising no more steeply than
`slowSlope` or falling no more steeply than `maxClimb`, with headroom (`topClear` 0.85 x his height). A **ledge too
shallow to stand on** under more of the face is climbed on past. A top at his catch height over a plumb face is
reached with **Jump To Hang**; a top between a vault's height and the hang's is **pulled up onto** from the ground.
At a lip, facing out over a plumb drop deeper than his hang, CLIMB **lowers him over it** to climb down.

## What is vaulted

VAULT reads the real obstacle before him (`src/js/traversal/probes.js vaultProbe`) - a rock, log, stump or bank,
never a registered box - and judges it by **his own height H**:

| | Over a step | Vaulted up to | Jumped over (a leap) up to | Deepest vaulted / jumped |
|---|---|---|---|---|
| Toaku (H 3.6 m) | 0.65 m | 0.58 H = 2.09 m | 0.3 H = 1.08 m | 2.2 m / 3.2 m |
| Super Tahu (H 3.0 m) | 0.65 m | 0.55 H = 1.65 m | 0.3 H = 0.90 m | 1.8 m / 2.6 m |
| Dreadnought (H 5.2 m) | 0.65 m | 0.50 H = 2.60 m | 0.3 H = 1.56 m | 2.8 m / 3.6 m |

Lower than a step (`stepUp` + 0.05 m, or 0.12 H if more) it is stepped onto. Taller than his vault it is climbed
(pulled up onto, or its face climbed) where it can be, else walked round. It needs clear air over it and standable
ground to land on beyond it. So one fallen trunk is vaulted by Toaku and stepped or jumped over by Dreadnought.

## The survey (`tools/matanui/traversecheck.mjs` -> `assets/world/matanui/traverse.json`)

The survey asks, for each place the island needs a way up (an overlook, a view over the water, a plateau, a
mountain ascent, a shortcut; the seeds are the old network's places), whether the rules above give one near it,
and checks natural obstacles in every region. It runs the game's own traversal controller on the island's own
ground and props, for every fighter:

- **A climb** is the nearest natural face of 3.5 m or more within 40 m of its place that every fighter climbs:
  stood at its foot facing it, CLIMB lit, CLIMB with the stick up until he is pulled over its lip, the stick then let
  go, standing on its top 0.3 s later. Each entry records where he stood (`x`, `z`, `facing`), the height climbed
  (`h`), what it is (`material`: a rock prop or the ground's own material), where he topped out (`top`), its place
  (`seed`) and every fighter's result (`validation`: how, time, metres gained, stage reached).
- **A place without a climb** (`unclimbed`) says why: *walked* (no ground near it is too steep to walk up, and no
  rock there is a face every fighter climbs), *unclimbable by design* (all its steep ground is lava crust, paving or
  wet sand) or *no face* (its steep ground is held but makes no face of 3.5 m that every fighter tops out on).
- **An obstacle** is a rock, log or stump prop whose top stands between a step and every fighter's vault over the
  ground round it, on a travel path, each fighter vaulting or jumping it from the side the survey stood him.

`traverse.json` is used by the developer's tools only. Nothing in the game reads it to decide what is climbable.

## Developer tools

- **F6** (the traversal debug view) shows what the controller sees round the fighter: the VAULT probe's last answer
  (its ray, the obstacle's sides, the landing; green when it may vault, red when refused), the ground's normal (red
  where it is slid down), the ladders, his path coloured by mode, and a panel with the slope under him and what CLIMB
  and VAULT would do. The panel also lists the three surveyed climbs or obstacles nearest him (id, distance, height,
  validation).
  **PageDown / PageUp** tours the survey: each press teleports to the next or previous climb's foot or obstacle.
- `__game.trav.teleport('<id>')` stands him at a climb's foot or before an obstacle, facing it.
  `__game.trav.routeList()` lists every climb and obstacle with region, purpose, place, height and status.
- The map's developer layer marks them too.
- **The developer test area.** The old trial courses (the Po-Wahi and Le-Wahi walls and boxes, the Ko-Wahi ice wall)
  are registered only when `CONFIG.traversal.network.testCourses` is `true`. It is off by default; the location
  regression checks turn it on for themselves.

## Regeneration

Whenever the ground, the props or the traversal rules change:

```sh
node tools/matanui/traversecheck.mjs --write   # re-survey; writes traverse.json and this page's registry (~5 s)
npm test                                       # tests/unit/traversal/network.test.mjs must pass
```

`network.test.mjs` re-checks every recorded climb and obstacle on the island as it is. A climb that no longer
passes, or a place that gains or loses one, means the island or the rules changed under it: re-run the survey and
look at what moved. `--seeds=<file>` takes the places from another survey or the old `routes.json`; `--only=<ids>`
re-checks a few; `--novaults` keeps the recorded obstacles.

## Cost

Nothing is drawn for climbing or vaulting any more. The old network's 50 chunks of displaced boxes (242,962
triangles in full, up to 50 draw calls) are gone from normal play. The climbing and vault probes read the height
field and the mound grids the ground already holds; they run only while a fighter is in the open world.

## Limitations

- **Lateral climbing on a face uses the shimmy animation.** The retargeted pack has no climbing-sideways clip.
- **Small rocks' tops are small.** On a rock a few metres across, a fighter who keeps pushing forward after the pull-up
  walks off its far side - and on a steep one, slides. The survey lets go of the stick after the pull-up, as a
  player stops on a summit.
- **Some places have no natural climb** (the registry's *Places without a natural climb*, with each reason). The
  *walked* ones (two in Le-Wahi, one in Ga-Wahi) are reached on foot; the *no face* ones have only short or broken
  steep ground.
- **Exact placement matters at the edges.** A few millimetres decide whether CLIMB lights at the foot of a rock for a
  big body standing back from it by his radius, so the survey checks each climb exactly where it records it.

## Registry

<!-- registry:begin - written by tools/matanui/traversecheck.mjs --write from traverse.json; do not edit by hand -->

Generated from `assets/world/matanui/traverse.json`: **55 natural climbs, 36 natural obstacles, 6 places without a climb**.

Tried per fighter by `tools/matanui/traversecheck.mjs`: Toaku 55/55 climbs and 36/36 obstacles; Super Tahu 55/55 climbs and 36/36 obstacles; Dreadnought 55/55 climbs and 36/36 obstacles.

### Per region

| Region | Climbs | Tallest | Obstacles | Places without a climb | Steep ground a hand holds | Steep ground not climbable (samples) |
|---|---|---|---|---|---|---|
| Ta-Wahi | 8 | 14.9 m | 6 | 0 | 73.6% of 4398 | lava_crust 1162 |
| Ga-Wahi | 3 | 10.7 m | 6 | 3 | 100.0% of 240 | none |
| Po-Wahi | 13 | 19.8 m | 6 | 0 | 100.0% of 1868 | none |
| Le-Wahi | 6 | 17.8 m | 6 | 3 | 100.0% of 2229 | none |
| Ko-Wahi | 18 | 19.0 m | 6 | 0 | 100.0% of 14779 | none |
| Onu-Wahi | 4 | 18.2 m | 6 | 0 | 100.0% of 1548 | none |
| Kini-Nui | 3 | 8.6 m | 0 | 0 | - | - |

### Climbs

Each cell: how he got up (`face`: up the rock; `hangJump`: a Jump To Hang to its lip) and the time from its foot to
standing on top. Teleport: `__game.trav.teleport('<id>')` (at its foot, facing it).

| id | Region | Purpose | Height | Material | At (x, z) | Toaku | Super Tahu | Dreadnought |
|---|---|---|---|---|---|---|---|---|
| `ta_c01` | Ta-Wahi | plateau (north march) | 14.9 m | basalt | 180, 113 | pass: face, 14.7 s | pass: face, 18.3 s | pass: face, 16.4 s |
| `ta_c02` | Ta-Wahi | plateau (lake pala) | 9.9 m | rock | 505, 651 | pass: face, 9.5 s | pass: face, 8.8 s | pass: face, 8 s |
| `ta_c03` | Ta-Wahi | overlook (north march) | 10.6 m | basalt | 194, 162 | pass: face, 9.5 s | pass: face, 11.6 s | pass: face, 8.8 s |
| `ta_c04` | Ta-Wahi | waterview (tren krom break) | 6.9 m | rock | 349, 496 | pass: face, 5.8 s | pass: face, 7 s | pass: face, 5.3 s |
| `ta_c05` | Ta-Wahi | plateau (ta beach) | 3.5 m | rock | 957, -58 | pass: face, 2.9 s | pass: face, 3.9 s | pass: face, 2.5 s |
| `ta_c06` | Ta-Wahi | plateau (ta beach) | 4.8 m | basalt | 841, -42 | pass: face, 7 s | pass: face, 8.5 s | pass: face, 6.4 s |
| `ta_c07` | Ta-Wahi | waterview (lake pala) | 9.8 m | basalt | 318, 644 | pass: face, 14.5 s | pass: face, 18.1 s | pass: face, 14 s |
| `ta_c08` | Ta-Wahi | plateau (ta kini) | 4.0 m | rock | 231, 119 | pass: face, 2.7 s | pass: face, 3.4 s | pass: mantle>ground, 1.5 s |
| `ga_c01` | Ga-Wahi | waterview (naho bay) | 7.2 m | cliff_tan | 138, -876 | pass: face, 7.4 s | pass: face, 9 s | pass: face, 6.8 s |
| `ga_c02` | Ga-Wahi | waterview (naho falls) | 10.7 m | cliff_tan | 188, -618 | pass: face, 10.8 s | pass: face, 13.2 s | pass: face, 10.3 s |
| `ga_c03` | Ga-Wahi | plateau (naho falls) | 3.9 m | rock | -11, -653 | pass: face, 3 s | pass: face, 3.6 s | pass: face, 2.6 s |
| `po_c01` | Po-Wahi | waterview (naho bay) | 16.0 m | canyon_strata | 174, -960 | pass: face, 12.3 s | pass: face, 15.2 s | pass: face, 12.2 s |
| `po_c02` | Po-Wahi | waterview (tiro canyon) | 16.0 m | canyon_strata | 84, -916 | pass: face, 12.7 s | pass: face, 15.7 s | pass: face, 10.9 s |
| `po_c03` | Po-Wahi | waterview (tiro canyon) | 8.4 m | rock | -26, -791 | pass: face, 7.3 s | pass: face, 8.7 s | pass: face, 6.8 s |
| `po_c04` | Po-Wahi | overlook (po junction) | 18.7 m | canyon_strata | 297, -1312 | pass: face, 18.9 s | pass: face, 23.3 s | pass: face, 18.3 s |
| `po_c05` | Po-Wahi | waterview (tiro canyon) | 19.8 m | canyon_strata | 120, -972 | pass: face, 15.3 s | pass: face, 18.9 s | pass: face, 14.7 s |
| `po_c06` | Po-Wahi | overlook (po junction) | 7.8 m | sandstone | 291, -1339 | pass: face, 13.8 s | pass: face, 16.9 s | pass: face, 13.2 s |
| `po_c07` | Po-Wahi | canyon (tiro canyon) | 12.8 m | canyon_strata | -111, -1058 | pass: face, 8.4 s | pass: face, 10.3 s | pass: face, 7.9 s |
| `po_c08` | Po-Wahi | overlook (tiro canyon) | 18.8 m | canyon_strata | -425, -960 | pass: face, 15.9 s | pass: face, 19.6 s | pass: face, 14.5 s |
| `po_c09` | Po-Wahi | plateau (quarry) | 16.3 m | canyon_strata | 306, -1286 | pass: face, 16.1 s | pass: face, 19.9 s | pass: face, 15.5 s |
| `po_c10` | Po-Wahi | overlook (tiro canyon) | 19.4 m | canyon_strata | -371, -871 | pass: face, 16.6 s | pass: face, 22.4 s | pass: face, 15.7 s |
| `po_c11` | Po-Wahi | waterview (tiro canyon) | 18.8 m | canyon_strata | 38, -1048 | pass: face, 15.4 s | pass: face, 19.1 s | pass: face, 14.8 s |
| `po_c12` | Po-Wahi | overlook (tiro canyon) | 18.9 m | canyon_strata | -207, -951 | pass: face, 17.4 s | pass: face, 21.4 s | pass: face, 17 s |
| `po_c13` | Po-Wahi | waterview (tiro canyon) | 16.6 m | desert_gravel | 38, -933 | pass: face, 15.5 s | pass: face, 19 s | pass: face, 15 s |
| `le_c01` | Le-Wahi | overlook (tren krom break) | 14.9 m | basalt | 158, 642 | pass: face, 19.3 s | pass: face, 19.5 s | pass: face, 18.4 s |
| `le_c02` | Le-Wahi | overlook (le kini) | 12.8 m | rock_brown | 11, 729 | pass: face, 14.9 s | pass: face, 18.4 s | pass: face, 14.4 s |
| `le_c04` | Le-Wahi | waterview (le koro) | 13.2 m | rock_brown | -279, 885 | pass: face, 13.7 s | pass: face, 16.8 s | pass: face, 13 s |
| `le_c05` | Le-Wahi | overlook (le kini) | 14.4 m | rock_brown | -85, 710 | pass: face, 29.6 s | pass: face, 36.4 s | pass: face, 29.2 s |
| `le_c07` | Le-Wahi | plateau (le kini) | 9.3 m | rock_brown | -54, 641 | pass: face, 7.4 s | pass: face, 9.1 s | pass: face, 6.8 s |
| `le_c08` | Le-Wahi | overlook (tren krom break) | 17.8 m | basalt | 157, 642 | pass: face, 19.5 s | pass: face, 19.8 s | pass: face, 18.6 s |
| `ko_c01` | Ko-Wahi | overlook (north march) | 17.8 m | basalt | 30, 138 | pass: face, 14.6 s | pass: face, 18 s | pass: face, 14 s |
| `ko_c02` | Ko-Wahi | overlook (north march) | 15.4 m | basalt | -39, 162 | pass: face, 12.3 s | pass: face, 15.2 s | pass: face, 11.7 s |
| `ko_c03` | Ko-Wahi | ascent (hura mafa) | 17.3 m | snow | -8, -387 | pass: face, 14.5 s | pass: face, 17.9 s | pass: face, 13.9 s |
| `ko_c04` | Ko-Wahi | overlook (mount ihu) | 19.0 m | snow | -379, -78 | pass: face, 14.8 s | pass: face, 18.3 s | pass: face, 14 s |
| `ko_c05` | Ko-Wahi | overlook (drifts) | 15.9 m | snow_rock | -599, -333 | pass: face, 14.4 s | pass: face, 17.8 s | pass: face, 13.5 s |
| `ko_c06` | Ko-Wahi | overlook (ko kini) | 15.0 m | snow_rock | -283, -259 | pass: face, 14.3 s | pass: face, 17.6 s | pass: face, 12.4 s |
| `ko_c07` | Ko-Wahi | overlook (north march) | 18.8 m | basalt | -91, 78 | pass: face, 17.3 s | pass: face, 26.3 s | pass: face, 21.5 s |
| `ko_c08` | Ko-Wahi | overlook (drifts) | 14.3 m | snow_rock | -616, -246 | pass: face, 17.5 s | pass: face, 21.5 s | pass: face, 17.1 s |
| `ko_c09` | Ko-Wahi | overlook (drifts) | 11.7 m | snow | -420, -111 | pass: face, 7.6 s | pass: face, 9.4 s | pass: face, 7 s |
| `ko_c10` | Ko-Wahi | overlook (ko kini) | 12.9 m | snow_rock | -150, -137 | pass: face, 9.6 s | pass: face, 12.1 s | pass: face, 8.8 s |
| `ko_c11` | Ko-Wahi | ascent (north march) | 9.1 m | basalt | 79, 122 | pass: face, 8.5 s | pass: face, 10.6 s | pass: face, 7.9 s |
| `ko_c12` | Ko-Wahi | overlook (ko kini) | 8.9 m | snow_rock | -414, -303 | pass: face, 22.4 s | pass: face, 27.9 s | pass: face, 22.5 s |
| `ko_c13` | Ko-Wahi | ascent (drifts) | 7.9 m | snow_rock | -463, 86 | pass: face, 11.2 s | pass: face, 13.8 s | pass: face, 10.6 s |
| `ko_c14` | Ko-Wahi | ascent (drifts) | 9.7 m | snow_rock | -485, -369 | pass: face, 9.9 s | pass: face, 12.2 s | pass: face, 9.2 s |
| `ko_c15` | Ko-Wahi | overlook (drifts) | 7.7 m | rock | -522, 131 | pass: face, 5.7 s | pass: face, 6.9 s | pass: face, 5.1 s |
| `ko_c16` | Ko-Wahi | ascent (mount ihu) | 13.8 m | basalt | -233, 15 | pass: face, 13.4 s | pass: face, 16.6 s | pass: face, 12.7 s |
| `ko_c17` | Ko-Wahi | overlook (drifts) | 4.7 m | snow_rock | -496, 25 | pass: face, 9.9 s | pass: face, 12.2 s | pass: face, 9.3 s |
| `ko_c18` | Ko-Wahi | overlook (north march) | 13.3 m | basalt | -45, 157 | pass: face, 13.8 s | pass: face, 17.1 s | pass: face, 13.1 s |
| `onu_c01` | Onu-Wahi | shortcut (onu beach) | 18.2 m | gravel | -483, -861 | pass: face, 13.9 s | pass: face, 17.2 s | pass: face, 13.2 s |
| `onu_c02` | Onu-Wahi | overlook (tiro canyon) | 15.9 m | gravel | -407, -813 | pass: face, 14.3 s | pass: face, 17.9 s | pass: face, 13.6 s |
| `onu_c03` | Onu-Wahi | waterview (onu beach) | 14.0 m | cave_rock | -761, -1200 | pass: face, 12.7 s | pass: face, 15.7 s | pass: face, 12.1 s |
| `onu_c04` | Onu-Wahi | overlook (onu beach) | 16.2 m | cave_rock | -474, -951 | pass: face, 17.9 s | pass: face, 22 s | pass: face, 17.4 s |
| `kini_c01` | Kini-Nui | kini (kini nui) | 8.6 m | mossy_outcrop | -240, 300 | pass: face, 14.5 s | pass: face, 17.9 s | pass: face, 13.9 s |
| `kini_c02` | Kini-Nui | kini (kini nui) | 4.9 m | mossy_outcrop | -218, 393 | pass: face, 9.1 s | pass: face, 10.8 s | pass: face, 15.7 s |
| `kini_c03` | Kini-Nui | kini (mount ihu) | 5.9 m | rock | -353, 122 | pass: face, 7.7 s | pass: face, 9.4 s | pass: face, 8.1 s |

### Places without a natural climb

The places the old cliff modules served where no natural face is climbed by every fighter, and why.

| id | Region | Purpose | At (x, z) | Steepest ground (rise a metre) | Why |
|---|---|---|---|---|---|
| `le_c03` | Le-Wahi | overlook (le kini) | -33, 715 | 1.15 | no face: its holdable steep ground (32 of 32 samples) makes no face of 3.5 m or more that every fighter climbs over its lip onto open ground |
| `le_c06` | Le-Wahi | waterview (kanae bay) | 432, 1023 | 0.71 | walked: no ground within 40 m is too steep to walk up (the steepest rises 0.71 m a metre), and no rock there is a face of 3.5 m or more that every fighter climbs |
| `le_c09` | Le-Wahi | plateau (lake kanae) | 58, 844 | 0.79 | walked: no ground within 40 m is too steep to walk up (the steepest rises 0.79 m a metre), and no rock there is a face of 3.5 m or more that every fighter climbs |
| `ga_c04` | Ga-Wahi | waterview (naho falls) | 322, -525 | 1.51 | no face: its holdable steep ground (58 of 58 samples) makes no face of 3.5 m or more that every fighter climbs over its lip onto open ground |
| `ga_c05` | Ga-Wahi | waterview (naho bay) | 211, -857 | 1.37 | no face: its holdable steep ground (31 of 31 samples) makes no face of 3.5 m or more that every fighter climbs over its lip onto open ground |
| `ga_c06` | Ga-Wahi | overlook (hura mafa) | 372, -441 | 0.92 | walked: no ground within 40 m is too steep to walk up (the steepest rises 0.92 m a metre), and no rock there is a face of 3.5 m or more that every fighter climbs |

### Obstacles

Each cell: what VAULT did walking at it (`vault`, or `leap`: jumped over by a body big enough). Teleport: before it, facing it.

| id | Region | Kind | Model | Height | Depth | At (x, z) | Toaku | Super Tahu | Dreadnought |
|---|---|---|---|---|---|---|---|---|---|
| `ta_v01` | Ta-Wahi | stump | charred_stump | 1.56 m | 0.98 m | 559, 233 | pass: vault | pass: vault | pass: leap |
| `ta_v02` | Ta-Wahi | rock | boulder_namaqua_c | 1.30 m | 1.63 m | 574, -49 | pass: vault | pass: vault | pass: leap |
| `ta_v03` | Ta-Wahi | rock | boulder_namaqua_c | 1.16 m | 1.70 m | 609, 248 | pass: vault | pass: vault | pass: leap |
| `ta_v04` | Ta-Wahi | rock | basalt_moon_a | 1.20 m | 1.68 m | 733, -60 | pass: vault | pass: vault | pass: leap |
| `ta_v05` | Ta-Wahi | rock | basalt_moon_b | 1.13 m | 1.18 m | 650, 138 | pass: vault | pass: vault | pass: leap |
| `ta_v06` | Ta-Wahi | rock | boulder_namaqua_b | 0.85 m | 1.52 m | 676, -49 | pass: leap | pass: leap | pass: leap |
| `ga_v01` | Ga-Wahi | rock | boulder_namaqua_b | 0.90 m | 1.60 m | 822, -361 | pass: leap | pass: leap | pass: leap |
| `ga_v02` | Ga-Wahi | rock | boulder_namaqua_c | 1.46 m | 1.30 m | 553, -160 | pass: vault | pass: vault | pass: leap |
| `ga_v03` | Ga-Wahi | rock | ice_a | 1.41 m | 1.13 m | 279, -89 | pass: vault | pass: vault | pass: leap |
| `ga_v04` | Ga-Wahi | rock | boulder_namaqua_c | 1.19 m | 1.68 m | 388, -402 | pass: vault | pass: vault | pass: leap |
| `ga_v05` | Ga-Wahi | rock | boulder_namaqua_c | 1.38 m | 1.47 m | 525, -356 | pass: vault | pass: vault | pass: leap |
| `ga_v06` | Ga-Wahi | rock | boulder_namaqua_d | 0.99 m | 1.48 m | 607, -806 | pass: leap | pass: vault | pass: leap |
| `po_v01` | Po-Wahi | rock | boulder_namaqua_c | 1.08 m | 1.57 m | -256, -905 | pass: vault | pass: vault | pass: leap |
| `po_v02` | Po-Wahi | rock | boulder_namaqua_b | 1.11 m | 1.47 m | 153, -1493 | pass: vault | pass: vault | pass: leap |
| `po_v03` | Po-Wahi | rock | boulder_namaqua_c | 1.13 m | 1.28 m | -281, -1002 | pass: vault | pass: vault | pass: leap |
| `po_v04` | Po-Wahi | rock | boulder_namaqua_d | 1.31 m | 1.49 m | -311, -1065 | pass: vault | pass: vault | pass: leap |
| `po_v05` | Po-Wahi | rock | boulder_namaqua_b | 0.98 m | 1.59 m | -419, -927 | pass: leap | pass: vault | pass: leap |
| `po_v06` | Po-Wahi | rock | boulder_namaqua_c | 0.97 m | 1.67 m | 466, -1024 | pass: leap | pass: vault | pass: leap |
| `le_v01` | Le-Wahi | rock | moss_rock_g | 1.55 m | 1.69 m | -420, 1239 | pass: vault | pass: vault | pass: leap |
| `le_v02` | Le-Wahi | rock | moss_rock_l | 1.04 m | 0.98 m | -284, 1561 | pass: leap | pass: vault | pass: leap |
| `le_v03` | Le-Wahi | rock | moss_rock_e | 1.31 m | 1.80 m | -290, 1696 | pass: vault | pass: vault | pass: leap |
| `le_v04` | Le-Wahi | rock | moss_rock_g | 0.91 m | 1.30 m | 20, 2203 | pass: leap | pass: vault | pass: leap |
| `le_v05` | Le-Wahi | rock | moss_rock_j | 1.16 m | 1.51 m | 302, 1058 | pass: vault | pass: vault | pass: leap |
| `le_v06` | Le-Wahi | rock | moss_rock_h | 1.06 m | 1.52 m | -1140, 276 | pass: leap | pass: vault | pass: leap |
| `ko_v01` | Ko-Wahi | rock | ice_a | 1.36 m | 0.79 m | -873, 202 | pass: vault | pass: vault | pass: leap |
| `ko_v02` | Ko-Wahi | rock | ice_a | 1.25 m | 1.37 m | 17, -26 | pass: vault | pass: vault | pass: leap |
| `ko_v03` | Ko-Wahi | rock | boulder_namaqua_b | 1.33 m | 1.74 m | -885, 154 | pass: vault | pass: vault | pass: leap |
| `ko_v04` | Ko-Wahi | rock | boulder_namaqua_c | 1.24 m | 1.78 m | -222, -674 | pass: vault | pass: vault | pass: leap |
| `ko_v05` | Ko-Wahi | rock | ice_a | 1.39 m | 1.59 m | -683, -295 | pass: vault | pass: vault | pass: leap |
| `ko_v06` | Ko-Wahi | rock | ice_a | 1.60 m | 1.51 m | -695, 71 | pass: vault | pass: vault | pass: vault |
| `onu_v01` | Onu-Wahi | rock | boulder_namaqua_c | 0.92 m | 1.73 m | -862, -821 | pass: leap | pass: vault | pass: leap |
| `onu_v02` | Onu-Wahi | rock | boulder_namaqua_b | 0.87 m | 1.63 m | -548, -1223 | pass: leap | pass: leap | pass: leap |
| `onu_v03` | Onu-Wahi | rock | boulder_namaqua_c | 1.31 m | 1.76 m | -334, -672 | pass: vault | pass: vault | pass: leap |
| `onu_v04` | Onu-Wahi | rock | boulder_namaqua_c | 0.90 m | 1.34 m | -789, -865 | pass: leap | pass: vault | pass: leap |
| `onu_v05` | Onu-Wahi | rock | boulder_namaqua_c | 1.26 m | 1.71 m | -701, -688 | pass: vault | pass: vault | pass: leap |
| `onu_v06` | Onu-Wahi | rock | boulder_namaqua_c | 0.84 m | 1.04 m | -591, -690 | pass: leap | pass: leap | pass: leap |

<!-- registry:end -->
