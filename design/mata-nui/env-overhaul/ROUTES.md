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
- its foot is within his reach (his radius plus `climb.reach`) - or under his feet: on steep scree at a face's foot,
  where the ground already rises a step within the near end of his reach (0.3 of his radius), the face starts there;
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
`slowSlope` or falling no more steeply than `maxClimb`, with headroom (`topClear` 0.85 x his height). Where he would
stand, nothing may push him back out over the brink, counted from the lip's height and, on a natural top, from the
ground under the lip that the pull-up sets his feet on; and that ground may not be steep enough to slide him
(`slide.enter`). A **ledge too shallow to stand on** under more of the face is climbed on past. A top at his catch
height over a plumb face is reached with **Jump To Hang**; a top between a vault's height and the hang's is **pulled
up onto** from the ground. At a lip, facing out over a plumb drop deeper than his hang, CLIMB **lowers him over it**
to climb down.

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
  stood at its foot facing it, walked at it as a player does (the stick up a quarter second, and on until CLIMB
  lights), CLIMB with the stick up until he is pulled over its lip, the stick then let go, standing on its top 0.3 s
  later. A face whose CLIMB goes out at his first step at it is not one. Each entry records where he stood (`x`, `z`, `facing`), the height climbed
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
- **Pushing on past a summit.** The survey lets go of the stick once he is pulled up, as a player stops on a summit;
  since 0.27.0 the in-game check (`tests/integration/traversal/locations.spec.cjs`) does the same. A player who keeps
  pushing walks on from the top: down the hill beyond it, off a small rock's far side, or sliding down a steep far
  side. Climbed with the stick held up through the pull-up and for 3 s past it, from each surveyed spot and beside it
  (`tools/matanui/climbholdon.mjs`, 1,155 tries), 791 stay on the top, 276 go on down its far side and 72 are not
  pulled up (held partway, or CLIMB not lit). **16 slide back over the brink they came up**, at six climbs
  (`kini_c02` 5, `ko_c03` 4, `kini_c03` 3, `ko_c10` 2, `le_c08` 1, `onu_c04` 1). There the pull-up leaves him on or
  beside a small rock right behind the brink. Within a step or two the ground reads steeper than the slide threshold:
  the rock's rim, the seam where its top meets the ground, or steep ground he steps down onto from it. The slide then
  runs down the fall line, back over the brink. Two changes were tried, measured and not kept: testing the slope
  round where the pull-up leaves him (11 still slid back, and 53 more starts were held partway) and barring steps up
  onto ground steeper than he walks up (12 still slid back, two of them new). The record is in
  `production/qa/evidence/corrective/traversal/climbholdon.txt`.
- **Held partway up an irregular face.** Under a lip whose top he cannot stand on (too narrow, too steep, or a rock's
  shoulder pushing him back over), a fighter pushing straight up is held; he stays there until he climbs across the
  face or lets go with JUMP. Started beside each surveyed spot as well as on it (0.25, 0.5 and 1 m to either side,
  every fighter: `tools/matanui/climbstarts.mjs`), 1,078 of 1,155 tries top out, 48 are held partway up (14 of them
  at `kini_c03`) and 29 never light CLIMB; every surveyed spot tops out
  (`production/qa/evidence/corrective/traversal/climbstarts.txt`).
- **Some places have no natural climb** (the registry's *Places without a natural climb*, with each reason). The
  *walked* ones (two in Le-Wahi, one in Ga-Wahi) are reached on foot; the *no face* ones have only short or broken
  steep ground. Ta-Wahi's plateau (`ta_c05`) lost its cliff to the corrective pass's rock placing
  (`cliff_coast_f` at (958, -54) no longer meets the cliff rules there;
  `production/env-overhaul/corrective/rocks.md`); since the steep-scree fix below it is climbed by a 5 m rock face
  at (966, -54).
- **Steep scree at a face's foot** (fixed in 0.27.0). Dreadnought's reach starts 0.4 m before his centre (0.3 of his
  radius). Where scree rises more than a step within that, the face was read as starting behind him: CLIMB lit where
  he was put and went out at his first step at it, so the in-game check never saw it lit at `po_c10`. The face now
  starts at the near end of his reach (`surface.js readSurface`;
  `tests/unit/traversal/surface.test.mjs`, *on the scree at a face's foot*), and the survey walks at every face
  before it presses CLIMB. The re-run moved seven climbs to other faces (`ga_c03`, `kini_c03`, `ko_c11`, `po_c03`,
  `po_c05`, `ta_c07`, `ta_c08`) and found `ta_c05`'s. `ta_c07`'s old foot, on basalt steeper than the slide
  threshold, slid every fighter away from the face at his first step.
- **A pull-up that put him back over the brink** (fixed in 0.27.0). On a natural top the pull-up sets his feet on
  the ground under the lip, which can lie a little lower than it. The top's test counted the walls round him from the
  lip's height only. From the ground under it, a rock's shoulder a step over the lip pushed Tahu back out over
  Kini-Nui's `kini_c03` in game, and he dropped to its foot; offline it showed only 0.1 m beside the surveyed spot,
  where the game happened to put him. Refusing such tops moved Toaku's pull-up at `kini_c02` onto a small rock whose
  top slopes too steeply to stand on: he slid off it, down the slab he had climbed and back over its brink. A top is
  now refused where the walls round his set-down feet push him outward, or where that ground would slide him
  (`climbing.js topOk`; `tests/unit/traversal/surface.test.mjs`, *pulled up over a brink with a hollow behind it* and
  *pulled up over a slab's brink*). The survey had recorded `kini_c02` as passing on the old code: it measured only
  how high he ended, and he ended on the slab under the lip, 1.1 m lower than the top (Toaku) and 2.8 m (Tahu). Both
  now end on the top, 11.3 m over their start. Started beside the surveyed spots, no start of any climb does worse
  than before and six do better (`production/qa/evidence/corrective/traversal/climbstarts.txt`).
- **Ground steeper than the slide threshold before a face.** Walked onto it, a fighter slides (it is too steep to
  stand on) and CLIMB goes out. At `ta_c07`'s old foot, walked at from 3 m back, CLIMB lit and a press climbed the
  face, for each fighter; from 2 m back each slid before it lit. The survey records only faces where walking at them
  keeps CLIMB lit.

## Registry

<!-- registry:begin - written by tools/matanui/traversecheck.mjs --write from traverse.json; do not edit by hand -->

Generated from `assets/world/matanui/traverse.json`: **48 natural climbs, 35 natural obstacles, 13 places without a climb**.

Tried per fighter by `tools/matanui/traversecheck.mjs`: Toaku 48/48 climbs and 35/35 obstacles; Super Tahu 48/48 climbs and 35/35 obstacles; Dreadnought 48/48 climbs and 35/35 obstacles.

### Per region

| Region | Climbs | Tallest | Obstacles | Places without a climb | Steep ground a hand holds | Steep ground not climbable (samples) |
|---|---|---|---|---|---|---|
| Ta-Wahi | 5 | 13.9 m | 6 | 3 | 87.5% of 3034 | lava_crust 380 |
| Ga-Wahi | 3 | 10.7 m | 6 | 3 | 100.0% of 294 | none |
| Po-Wahi | 12 | 50.7 m | 6 | 1 | 100.0% of 1098 | none |
| Le-Wahi | 5 | 20.3 m | 6 | 4 | 100.0% of 1560 | none |
| Ko-Wahi | 17 | 49.3 m | 5 | 1 | 100.0% of 21403 | none |
| Onu-Wahi | 3 | 19.9 m | 6 | 1 | 100.0% of 476 | none |
| Kini-Nui | 3 | 11.7 m | 0 | 0 | - | - |

### Climbs

Each cell: how he got up (`face`: up the rock; `hangJump`: a Jump To Hang to its lip) and the time from its foot to
standing on top. Teleport: `__game.trav.teleport('<id>')` (at its foot, facing it).

| id | Region | Purpose | Height | Material | At (x, z) | Toaku | Super Tahu | Dreadnought |
|---|---|---|---|---|---|---|---|---|
| `ta_c02` | Ta-Wahi | plateau (lake pala) | 13.3 m | rock | 499, 599 | pass: face, 9.9 s | pass: face, 12.3 s | pass: face, 15.6 s |
| `ta_c03` | Ta-Wahi | overlook (north march) | 13.9 m | basalt | 201, 180 | pass: face, 16.4 s | pass: face, 20.4 s | pass: face, 15.8 s |
| `ta_c05` | Ta-Wahi | plateau (ta beach) | 5.2 m | basalt | 948, -69 | pass: face, 6.4 s | pass: face, 9.1 s | pass: face, 8.5 s |
| `ta_c06` | Ta-Wahi | plateau (ta beach) | 5.0 m | lava_crust | 818, -57 | pass: face, 3.5 s | pass: face, 4.4 s | pass: face, 2.9 s |
| `ta_c07` | Ta-Wahi | waterview (lake pala) | 5.3 m | ash | 267, 594 | pass: face, 9.4 s | pass: face, 11.6 s | pass: face, 9 s |
| `ga_c01` | Ga-Wahi | waterview (naho bay) | 7.5 m | rock | 143, -875 | pass: face, 5 s | pass: face, 6.3 s | pass: hangJump, 2.5 s |
| `ga_c02` | Ga-Wahi | waterview (naho falls) | 10.7 m | rock | 180, -620 | pass: face, 8.2 s | pass: face, 10 s | pass: face, 7.7 s |
| `po_c01` | Po-Wahi | waterview (naho bay) | 16.8 m | rock | 179, -952 | pass: face, 31.9 s | pass: face, 39.6 s | pass: face, 31.3 s |
| `po_c02` | Po-Wahi | waterview (tiro canyon) | 14.4 m | rock | 77, -932 | pass: face, 32.8 s | pass: face, 40.8 s | pass: face, 37 s |
| `po_c04` | Po-Wahi | overlook (po junction) | 17.7 m | canyon_strata | 297, -1310 | pass: face, 19 s | pass: face, 23.4 s | pass: face, 18.6 s |
| `po_c05` | Po-Wahi | waterview (tiro canyon) | 50.7 m | rock | 121, -973 | pass: face, 40.5 s | pass: face, 50.2 s | pass: face, 38.2 s |
| `po_c06` | Po-Wahi | overlook (po junction) | 10.0 m | canyon_strata | 277, -1353 | pass: face, 10.5 s | pass: face, 13.1 s | pass: face, 9.9 s |
| `po_c07` | Po-Wahi | canyon (tiro canyon) | 13.6 m | rock | -143, -1064 | pass: face, 9.9 s | pass: face, 14.8 s | pass: face, 9.3 s |
| `po_c08` | Po-Wahi | overlook (tiro canyon) | 13.6 m | rock | -431, -961 | pass: face, 32.6 s | pass: face, 40.5 s | pass: face, 32.2 s |
| `po_c09` | Po-Wahi | plateau (quarry) | 14.6 m | rock | 315, -1252 | pass: face, 10.9 s | pass: face, 13.5 s | pass: face, 10.3 s |
| `po_c10` | Po-Wahi | overlook (tiro canyon) | 17.5 m | rock | -366, -872 | pass: face, 13.4 s | pass: face, 16.6 s | pass: face, 13.1 s |
| `po_c11` | Po-Wahi | waterview (tiro canyon) | 20.8 m | rock | 38, -1033 | pass: face, 40.7 s | pass: face, 50.3 s | pass: face, 39.9 s |
| `po_c12` | Po-Wahi | overlook (tiro canyon) | 19.2 m | rock | -208, -969 | pass: face, 19.5 s | pass: face, 7.1 s | pass: face, 17.6 s |
| `po_c13` | Po-Wahi | waterview (tiro canyon) | 17.9 m | rock | 43, -948 | pass: face, 33.5 s | pass: face, 41.3 s | pass: face, 33 s |
| `le_c01` | Le-Wahi | overlook (tren krom break) | 9.2 m | ash | 183, 696 | pass: face, 12.9 s | pass: face, 15.9 s | pass: face, 12.5 s |
| `le_c05` | Le-Wahi | overlook (le kini) | 20.3 m | basalt | -100, 767 | pass: face, 29.6 s | pass: face, 36.6 s | pass: face, 29.3 s |
| `le_c07` | Le-Wahi | plateau (le kini) | 10.1 m | basalt | -46, 647 | pass: face, 10.2 s | pass: face, 12.6 s | pass: face, 9.7 s |
| `le_c08` | Le-Wahi | overlook (tren krom break) | 4.3 m | ash | 159, 660 | pass: face, 7 s | pass: face, 8.6 s | pass: face, 6.5 s |
| `ko_c01` | Ko-Wahi | overlook (north march) | 17.3 m | snow | 40, 138 | pass: face, 22.5 s | pass: face, 27.9 s | pass: face, 22 s |
| `ko_c02` | Ko-Wahi | overlook (north march) | 14.8 m | snow | -40, 159 | pass: face, 36.1 s | pass: face, 44.8 s | pass: face, 35.4 s |
| `ko_c04` | Ko-Wahi | overlook (mount ihu) | 5.4 m | snow | -369, -42 | pass: face, 25.3 s | pass: face, 31.3 s | pass: face, 24.7 s |
| `ko_c06` | Ko-Wahi | overlook (ko kini) | 49.3 m | snow | -299, -248 | pass: face, 41.5 s | pass: face, 51.5 s | pass: face, 40.4 s |
| `ko_c07` | Ko-Wahi | overlook (north march) | 4.7 m | rock_alpine | -80, 71 | pass: face, 68.7 s | pass: face, 85.3 s | pass: face, 68 s |
| `ko_c08` | Ko-Wahi | overlook (drifts) | 8.3 m | rock_alpine | -616, -283 | pass: face, 6.5 s | pass: face, 8 s | pass: face, 6.1 s |
| `ko_c09` | Ko-Wahi | overlook (drifts) | 8.7 m | snow | -411, -157 | pass: face, 43 s | pass: face, 53.3 s | pass: face, 42.3 s |
| `ko_c10` | Ko-Wahi | overlook (ko kini) | 9.0 m | snow | -159, -117 | pass: face, 2.8 s | pass: face, 3.5 s | pass: face, 2.4 s |
| `ko_c11` | Ko-Wahi | ascent (north march) | 13.4 m | snow | 78, 121 | pass: face, 16.2 s | pass: face, 20 s | pass: face, 15.7 s |
| `ko_c12` | Ko-Wahi | overlook (ko kini) | 7.6 m | snow | -369, -306 | pass: face, 43.6 s | pass: face, 54 s | pass: face, 43 s |
| `ko_c13` | Ko-Wahi | ascent (drifts) | 4.6 m | snow | -472, 79 | pass: face, 3.7 s | pass: face, 4.6 s | pass: face, 3.2 s |
| `ko_c14` | Ko-Wahi | ascent (drifts) | 17.8 m | snow | -519, -389 | pass: face, 15.7 s | pass: face, 19.5 s | pass: face, 15.1 s |
| `ko_c15` | Ko-Wahi | overlook (drifts) | 4.9 m | snow | -549, 141 | pass: face, 113.4 s | pass: face, 140.2 s | pass: face, 112.9 s |
| `ko_c16` | Ko-Wahi | ascent (mount ihu) | 12.8 m | snow | -241, 42 | pass: face, 131.9 s | pass: face, 163.2 s | pass: face, 131.6 s |
| `ko_c17` | Ko-Wahi | overlook (drifts) | 5.4 m | snow | -507, 13 | pass: face, 11.6 s | pass: face, 14.5 s | pass: face, 7 s |
| `ko_c18` | Ko-Wahi | overlook (north march) | 13.8 m | snow | -60, 159 | pass: face, 28 s | pass: face, 34.7 s | pass: face, 28.2 s |
| `onu_c01` | Onu-Wahi | shortcut (onu beach) | 19.9 m | sand_dune | -478, -853 | pass: face, 17.5 s | pass: face, 21.9 s | pass: face, 16.2 s |
| `onu_c02` | Onu-Wahi | overlook (tiro canyon) | 14.2 m | rock | -405, -812 | pass: face, 11 s | pass: face, 13.5 s | pass: face, 10.5 s |
| `onu_c04` | Onu-Wahi | overlook (onu beach) | 18.4 m | rock | -435, -957 | pass: face, 29.9 s | pass: face, 37 s | pass: face, 29.5 s |
| `kini_c01` | Kini-Nui | kini (kini nui) | 8.3 m | snow | -254, 321 | pass: face, 22.9 s | pass: face, 28.3 s | pass: face, 22.4 s |
| `kini_c02` | Kini-Nui | kini (kini nui) | 7.2 m | rock_brown | -237, 396 | pass: face, 5.6 s | pass: face, 7.1 s | pass: hangJump, 2.5 s |
| `kini_c03` | Kini-Nui | kini (mount ihu) | 11.7 m | snow | -338, 139 | pass: face, 10.4 s | pass: face, 12.5 s | pass: face, 78 s |
| `ga_c04` | Ga-Wahi | waterview (naho falls) | 7.3 m | mossy_outcrop | 323, -563 | pass: face, 5.2 s | pass: face, 6.5 s | pass: face, 4.5 s |
| `le_c09` | Le-Wahi | plateau (lake kanae) | 18.1 m | rock | 46, 854 | pass: face, 32.4 s | pass: face, 40.1 s | pass: face, 31.7 s |
| `ko_c03` | Ko-Wahi | ascent (hura mafa) | 6.9 m | rock_alpine | -10, -429 | pass: face, 135.1 s | pass: face, 167.2 s | pass: face, 136.8 s |

### Places without a natural climb

The places the old cliff modules served where no natural face is climbed by every fighter, and why.

| id | Region | Purpose | At (x, z) | Steepest ground (rise a metre) | Why |
|---|---|---|---|---|---|
| `ta_c04` | Ta-Wahi | waterview (tren krom break) | 340, 511 | 2.63 | no face: its holdable steep ground (252 of 252 samples) makes no face of 3.5 m or more that every fighter climbs over its lip onto open ground |
| `ta_c01` | Ta-Wahi | plateau (north march) | 197, 86 | 0.84 | walked: no ground within 40 m is too steep to walk up (the steepest rises 0.84 m a metre), and no rock there is a face of 3.5 m or more that every fighter climbs |
| `ga_c03` | Ga-Wahi | plateau (naho falls) | 9, -677 | 0.58 | walked: no ground within 40 m is too steep to walk up (the steepest rises 0.58 m a metre), and no rock there is a face of 3.5 m or more that every fighter climbs |
| `po_c03` | Po-Wahi | waterview (tiro canyon) | -15, -806 | 0.78 | walked: no ground within 40 m is too steep to walk up (the steepest rises 0.78 m a metre), and no rock there is a face of 3.5 m or more that every fighter climbs |
| `le_c02` | Le-Wahi | overlook (le kini) | 16, 743 | 1.05 | no face: its holdable steep ground (15 of 15 samples) makes no face of 3.5 m or more that every fighter climbs over its lip onto open ground |
| `le_c04` | Le-Wahi | waterview (le koro) | -261, 887 | 0.54 | walked: no ground within 40 m is too steep to walk up (the steepest rises 0.54 m a metre), and no rock there is a face of 3.5 m or more that every fighter climbs |
| `ko_c05` | Ko-Wahi | overlook (drifts) | -619, -352 | 4.95 | no face: its holdable steep ground (1235 of 1235 samples) makes no face of 3.5 m or more that every fighter climbs over its lip onto open ground |
| `onu_c03` | Onu-Wahi | waterview (onu beach) | -755, -1190 | 0.27 | walked: no ground within 40 m is too steep to walk up (the steepest rises 0.27 m a metre), and no rock there is a face of 3.5 m or more that every fighter climbs |
| `ga_c05` | Ga-Wahi | waterview (naho bay) | 211, -857 | 0.83 | walked: no ground within 40 m is too steep to walk up (the steepest rises 0.83 m a metre), and no rock there is a face of 3.5 m or more that every fighter climbs |
| `ta_c08` | Ta-Wahi | plateau (ta kini) | 237, 109 | 0.86 | walked: no ground within 40 m is too steep to walk up (the steepest rises 0.86 m a metre), and no rock there is a face of 3.5 m or more that every fighter climbs |
| `le_c03` | Le-Wahi | overlook (le kini) | -33, 715 | 0.94 | walked: no ground within 40 m is too steep to walk up (the steepest rises 0.94 m a metre), and no rock there is a face of 3.5 m or more that every fighter climbs |
| `le_c06` | Le-Wahi | waterview (kanae bay) | 432, 1023 | 0.73 | walked: no ground within 40 m is too steep to walk up (the steepest rises 0.73 m a metre), and no rock there is a face of 3.5 m or more that every fighter climbs |
| `ga_c06` | Ga-Wahi | overlook (hura mafa) | 372, -441 | 1.01 | no face: its holdable steep ground (1 of 1 samples) makes no face of 3.5 m or more that every fighter climbs over its lip onto open ground |

### Obstacles

Each cell: what VAULT did walking at it (`vault`, or `leap`: jumped over by a body big enough). Teleport: before it, facing it.

| id | Region | Kind | Model | Height | Depth | At (x, z) | Toaku | Super Tahu | Dreadnought |
|---|---|---|---|---|---|---|---|---|---|
| `ta_v01` | Ta-Wahi | rock | basalt_moon_b | 1.01 m | 1.30 m | 986, 264 | pass: leap | pass: vault | pass: leap |
| `ta_v02` | Ta-Wahi | rock | basalt_moon_a | 1.19 m | 1.15 m | 621, 472 | pass: vault | pass: vault | pass: leap |
| `ta_v03` | Ta-Wahi | rock | basalt_moon_b | 1.40 m | 1.44 m | 343, -41 | pass: vault | pass: vault | pass: leap |
| `ta_v04` | Ta-Wahi | rock | basalt_moon_a | 1.26 m | 1.52 m | 542, 274 | pass: vault | pass: vault | pass: leap |
| `ta_v05` | Ta-Wahi | rock | basalt_moon_a | 1.58 m | 1.33 m | 682, -8 | pass: vault | pass: vault | pass: leap |
| `ta_v06` | Ta-Wahi | rock | basalt_moon_a | 1.55 m | 1.76 m | 733, -60 | pass: vault | pass: vault | pass: vault |
| `ga_v01` | Ga-Wahi | rock | basalt_moon_b | 1.59 m | 1.48 m | 531, -102 | pass: vault | pass: vault | pass: vault |
| `ga_v02` | Ga-Wahi | rock | basalt_moon_a | 1.61 m | 1.42 m | 637, -125 | pass: vault | pass: vault | pass: vault |
| `ga_v03` | Ga-Wahi | rock | boulder_coast_c | 0.78 m | 1.63 m | 534, -843 | pass: leap | pass: leap | pass: leap |
| `ga_v04` | Ga-Wahi | rock | boulder_namaqua_d | 1.02 m | 1.71 m | 110, -754 | pass: leap | pass: vault | pass: leap |
| `ga_v05` | Ga-Wahi | rock | basalt_moon_b | 1.26 m | 1.22 m | 455, -110 | pass: vault | pass: vault | pass: leap |
| `ga_v06` | Ga-Wahi | rock | boulder_namaqua_d | 1.18 m | 1.66 m | 842, -381 | pass: vault | pass: vault | pass: leap |
| `po_v01` | Po-Wahi | rock | moss_rock_c | 1.11 m | 1.13 m | -237, -1580 | pass: vault | pass: vault | pass: leap |
| `po_v02` | Po-Wahi | rock | boulder_namaqua_c | 1.28 m | 0.68 m | -442, -1259 | pass: vault | pass: vault | pass: leap |
| `po_v03` | Po-Wahi | rock | boulder_namaqua_d | 0.83 m | 1.00 m | 510, -2065 | pass: leap | pass: leap | pass: leap |
| `po_v04` | Po-Wahi | rock | boulder_coast_c | 0.81 m | 1.67 m | 689, -1971 | pass: leap | pass: leap | pass: leap |
| `po_v05` | Po-Wahi | rock | boulder_coast_c | 0.80 m | 1.62 m | 741, -1437 | pass: leap | pass: leap | pass: leap |
| `po_v06` | Po-Wahi | rock | moss_rock_c | 1.15 m | 1.21 m | 609, -1281 | pass: vault | pass: vault | pass: leap |
| `le_v01` | Le-Wahi | rock | boulder_coast_c | 0.79 m | 1.57 m | -199, 1814 | pass: leap | pass: leap | pass: leap |
| `le_v02` | Le-Wahi | rock | boulder_namaqua_d | 0.85 m | 2.05 m | 825, 806 | pass: leap | pass: leap | pass: leap |
| `le_v03` | Le-Wahi | rock | moss_rock_d | 0.97 m | 1.38 m | -607, 632 | pass: leap | pass: vault | pass: leap |
| `le_v04` | Le-Wahi | rock | moss_rock_c | 1.33 m | 1.42 m | -591, 300 | pass: vault | pass: vault | pass: leap |
| `le_v05` | Le-Wahi | rock | boulder_namaqua_b | 0.85 m | 1.61 m | -974, 402 | pass: leap | pass: leap | pass: leap |
| `le_v06` | Le-Wahi | rock | boulder_namaqua_d | 1.09 m | 1.56 m | 885, 572 | pass: vault | pass: vault | pass: leap |
| `ko_v01` | Ko-Wahi | rock | ice_a | 1.26 m | 1.14 m | -841, -157 | pass: vault | pass: vault | pass: leap |
| `ko_v02` | Ko-Wahi | rock | boulder_namaqua_c | 1.42 m | 1.32 m | -33, -591 | pass: vault | pass: vault | pass: leap |
| `ko_v03` | Ko-Wahi | rock | ice_a | 1.30 m | 0.73 m | -829, -365 | pass: vault | pass: vault | pass: leap |
| `ko_v04` | Ko-Wahi | rock | moss_rock_c | 1.34 m | 1.28 m | 28, -546 | pass: vault | pass: vault | pass: leap |
| `ko_v05` | Ko-Wahi | rock | moss_rock_c | 1.49 m | 1.60 m | -1054, 63 | pass: vault | pass: vault | pass: leap |
| `onu_v01` | Onu-Wahi | rock | boulder_coast_c | 0.76 m | 1.33 m | -759, -1121 | pass: leap | pass: leap | pass: leap |
| `onu_v02` | Onu-Wahi | rock | boulder_namaqua_c | 1.40 m | 1.24 m | -466, -624 | pass: vault | pass: vault | pass: leap |
| `onu_v03` | Onu-Wahi | rock | boulder_coast_c | 0.79 m | 1.34 m | -742, -1075 | pass: leap | pass: leap | pass: leap |
| `onu_v04` | Onu-Wahi | rock | boulder_coast_c | 0.90 m | 1.81 m | -789, -1078 | pass: leap | pass: leap | pass: leap |
| `onu_v05` | Onu-Wahi | rock | boulder_namaqua_c | 1.37 m | 1.50 m | -382, -800 | pass: vault | pass: vault | pass: leap |
| `onu_v06` | Onu-Wahi | rock | boulder_namaqua_c | 1.21 m | 0.75 m | -487, -705 | pass: vault | pass: vault | pass: leap |

<!-- registry:end -->
